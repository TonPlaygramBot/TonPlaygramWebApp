import { randomInt, randomUUID } from 'node:crypto';
import {
  createElimination,
  forfeitElimination,
  settleElimination,
  stepElimination
} from '../../webapp/src/components/airHockey/elimination.mjs';
import { goalLimits, seatCounts } from '../../webapp/src/components/airHockey/eliminationOptions.mjs';

// Free, unranked friend matches. Never enter the stake, relay or reward paths.
const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const graceMs = 25_000;
const idleMs = 25 * 60_000;

function account(socket) {
  // Use the same registered socket binding as the racket games. A room code
  // admits new players, but cannot be used to take over a disconnected seat.
  const id = socket.data?.playerId;
  const bound = socket.data?.auth?.accountId;
  const verified = socket.data?.socialAuth?.auth?.accountId;
  return id && bound && String(id) === String(bound) && (!verified || String(verified) === String(id))
    ? String(id)
    : null;
}

function snapshot(room, member) {
  const { code, state, status, joined, reason } = room;
  return {
    ok: true,
    code,
    seat: member.seat,
    ready: member.ready,
    readyCount: room.readyCount,
    count: state.count,
    lives: state.lives,
    joined,
    status,
    reason,
    state
  };
}

function publish(room, volatile = false) {
  // Unrelated legacy APIs allow arbitrary socket room names. Deliver directly
  // to the participating sockets, and never include identities or resume keys.
  for (const member of room.members) {
    const peer = member?.socket;
    if (!peer) continue;
    (volatile ? peer.volatile : peer).emit('airElimState', snapshot(room, member));
  }
}

export function createAirHockeyElimination({
  now = () => performance.now(),
  schedule = setInterval,
  cancel = clearInterval
} = {}) {
  const rooms = new Map();
  const seats = new Map();
  let timer;

  function close(room, reason) {
    room.status = reason ? 'closed' : 'finished';
    room.reason = reason;
    publish(room);
    for (const member of room.members) {
      if (member?.socket) seats.delete(member.socket);
    }
    rooms.delete(room.code);
    if (!rooms.size) {
      cancel(timer);
      timer = undefined;
    }
  }

  function release(room, seat) {
    room.members[seat] = null;
    if (room.status !== 'waiting') forfeitElimination(room.state, seat, true);
  }

  // Process simultaneous timeouts together: no offline player or spectator
  // wins merely because their slot appears last in the members array.
  function updateRoster(room, time, respond) {
    if (!room.members.some((m, i) => m && room.state.seats[i].remaining)) {
      return close(room, 'disconnect');
    }
    // Readiness belongs to the reserved seat. A brief loss of transport
    // removes it from the count, but does not force another confirmation.
    room.readyCount = room.members.reduce((n, m) => n + (m?.socket && m.ready ? 1 : 0), 0);
    const waiting = room.status === 'waiting';
    if (
      waiting
        ? room.readyCount === room.state.count
        : room.members.every((m, i) => m?.socket || !room.state.seats[i].remaining)
    ) {
      if (room.status === 'waiting') room.expires = time + idleMs;
      if (room.status !== 'playing') room.last = room.next = time;
      settleElimination(room.state);
      room.status = room.state.winner === null ? 'playing' : 'finished';
    } else if (room.status !== 'waiting') {
      room.status = 'paused';
    }
    respond?.();
    if (room.status === 'finished') close(room);
    else publish(room);
  }

  function tick() {
    const time = now();
    for (const room of rooms.values()) {
      if (time >= room.expires) {
        close(room, 'expired');
        continue;
      }
      if (room.members.some((m) => m?.socket && account(m.socket) !== m.id)) {
        close(room, 'auth_required');
        continue;
      }
      if (room.status !== 'playing') {
        let changed = false;
        for (const member of room.members) {
          if (member && !member.socket && time >= member.until) {
            release(room, member.seat);
            changed = true;
          }
        }
        if (changed) updateRoster(room, time);
        continue;
      }
      // Keep the same fixed physics timeline for every client. Drop backlog on
      // stalls, and coalesce pointer updates into a single target per player.
      const elapsed = Math.min(0.1, (time - room.last) / 1000);
      room.last = time;
      const round = room.state.round;
      stepElimination(room.state, elapsed, room.targets);
      if (room.state.winner != null) close(room);
      else if (round !== room.state.round || time >= room.next) {
        publish(room, round === room.state.round);
        room.next = Math.max(room.next + 1000 / 30, time + 1000 / 60);
      }
    }
  }

  function open(count, lives) {
    let code;
    do {
      code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
    } while (rooms.has(code));
    const state = createElimination(count, lives);
    const room = {
      code,
      state,
      status: 'waiting',
      joined: 0,
      readyCount: 0,
      expires: now() + 300_000,
      members: Array(count).fill(null),
      targets: state.seats.map(({ x, z }) => ({ x, z }))
    };
    rooms.set(code, room);
    if (!timer) {
      timer = schedule(tick, 1000 / 60);
      timer?.unref?.();
    }
    return room;
  }

  function attach(socket) {
    let actions = 0,
      reset = 0,
      moves = 0,
      next = 0;
    function enter(create, payload, ack) {
      if (typeof ack !== 'function') return;
      const fail = (error) => ack({ ok: false, error });
      const time = now();
      if (time >= reset) {
        actions = 0;
        reset = time + 10_000;
      }
      if (++actions > 10) return fail('rate_limit');
      const id = account(socket);
      if (!id) return fail('auth_required');
      const { count, lives = 3, code, resumeKey } = payload ?? {};
      const current = seats.get(socket);
      if (current) {
        if (
          current.id !== id ||
          (!create && current.room.code !== code) ||
          (create && (count !== current.room.state.count || lives !== current.room.state.lives))
        )
          return fail('busy');
        return ack({ ...snapshot(current.room, current), resumeKey: current.key });
      }
      if (create && !seatCounts.includes(count)) return fail('invalid_count');
      if (create && !goalLimits.includes(lives)) return fail('invalid_lives');
      if (create && rooms.size >= 96) return fail('busy');
      const room = create
        ? open(count, lives)
        : typeof code === 'string' && code.length === 6 && rooms.get(code.toUpperCase());
      if (!room) return fail('room_not_found');
      if (time >= room.expires) {
        close(room, 'expired');
        return fail('room_not_found');
      }
      let member = room.members.find((m) => m?.id === id);
      if (member) {
        if (member.key !== resumeKey) return fail('busy');
        // A mobile WebView can reconnect before the old transport times out.
        // Give the new connection exclusive control, including leave actions.
        if (member.socket) {
          seats.delete(member.socket);
          room.joined--;
        } else if (time >= member.until) return fail('room_not_found');
        member.key = randomUUID();
      } else {
        if (resumeKey || room.status !== 'waiting') return fail('room_full');
        const seat = room.members.indexOf(null);
        if (seat < 0) return fail('room_full');
        member = room.members[seat] = { room, seat, id, ready: false, key: randomUUID() };
      }
      member.socket = socket;
      seats.set(socket, member);
      room.joined++;
      updateRoster(room, time, () => ack({ ...snapshot(room, member), resumeKey: member.key }));
    }

    function leave(disconnected) {
      const member = seats.get(socket);
      if (!member) return;
      const { room, seat } = member;
      seats.delete(socket);
      member.socket = null;
      room.joined--;
      if (member.ready) room.readyCount--;
      const time = now();
      if (time >= room.expires) return close(room, 'expired');
      if (disconnected && room.state.seats[seat].remaining) {
        member.until = time + graceMs;
        const { x, z } = room.state.seats[seat];
        room.targets[seat] = { x, z };
      } else {
        release(room, seat);
      }
      updateRoster(room, time);
    }

    socket.on('airElimCreate', (data, ack) => enter(true, data, ack));
    socket.on('airElimJoin', (data, ack) => enter(false, data, ack));
    socket.on('airElimReady', (data) => {
      const member = seats.get(socket);
      if (
        !member ||
        member.ready ||
        member.room.code !== data?.code ||
        member.room.status !== 'waiting' ||
        account(socket) !== member.id
      )
        return;
      const time = now();
      if (time >= member.room.expires) return close(member.room, 'expired');
      member.ready = true;
      updateRoster(member.room, time);
    });
    socket.on('airElimMove', (data) => {
      const member = seats.get(socket);
      if (!member || member.room.status !== 'playing' || member.room.code !== data?.code) return;
      const time = now();
      if (time >= next) {
        moves = 0;
        next = time + 1000;
      }
      if (++moves > 45 || account(socket) !== member.id) return;
      const { x, z } = data;
      if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > 2 || Math.abs(z) > 2) return;
      if (!member.room.state.seats[member.seat].remaining || time >= member.room.expires) return;
      // A long, competitive rally should never be stopped by an idle timeout.
      member.room.expires = time + idleMs;
      const target = member.room.targets[member.seat];
      target.x = x;
      target.z = z;
    });
    socket.on('airElimLeave', (data) => {
      const member = seats.get(socket);
      if (member && member.room.code === data?.code) leave(false);
    });
    socket.on('disconnect', () => leave(true));
  }
  return { attach };
}
