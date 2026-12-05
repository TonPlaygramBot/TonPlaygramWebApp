import { randomBytes } from 'node:crypto';

export const TIRANA_ROYALE_MAX_SEATS = 30;
const DEFAULTS = Object.freeze({
  maxRooms: 128,
  waitingIdleMs: 10 * 60_000,
  roundLifetimeMs: 25 * 60_000,
  reconnectMs: 30_000,
});
const ok = (value = {}) => ({ ok: true, ...value });
const fail = (error) => ({ ok: false, error });
const isAccount = (id) => typeof id === 'string' && id.length >= 1 && id.length <= 128 && id.trim() === id;

/**
 * Internal room lifecycle only. The caller MUST derive accountId from a
 * verified session; a client-supplied account ID is not a trust boundary.
 * Leases are process-local and belong to the transport, never the wire.
 * No sockets, round physics, scoring, persistence, rating or wallet access.
 */
export function createTiranaRoyaleRoomRegistry({
  now = Date.now,
  newRoomCode = () => randomBytes(12).toString('hex'),
  maxRooms = DEFAULTS.maxRooms,
  waitingIdleMs = DEFAULTS.waitingIdleMs,
  roundLifetimeMs = DEFAULTS.roundLifetimeMs,
  reconnectMs = DEFAULTS.reconnectMs,
} = {}) {
  for (const [value, limit] of [[maxRooms,1024],[waitingIdleMs,60*60_000],
      [roundLifetimeMs,60*60_000],[reconnectMs,5*60_000]]) {
    if (!Number.isSafeInteger(value) || value < 1 || value > limit) {
      throw new RangeError('Invalid Tirana Royale room limits');
    }
  }
  const rooms = new Map();
  const accounts = new Map();
  const leases = new WeakMap();
  const touch = (room, time) => { room.lastActivity = time; };
  const snapshot = (room) => ({
    code: room.code,
    phase: room.phase,
    hostSeatId: room.hostSeatId,
    maxSeats: TIRANA_ROYALE_MAX_SEATS,
    startedAt: room.startedAt,
    seats: Array.from(room.seats.values(), ({ id, ready, lease }) => ({
      id, ready, connected: lease !== null,
    })),
  });

  function release(room, seat) {
    if (seat.lease) leases.delete(seat.lease);
    room.seats.delete(seat.accountId);
    if (accounts.get(seat.accountId) === room.code) accounts.delete(seat.accountId);
  }

  function close(room) {
    for (const seat of room.seats.values()) release(room, seat);
    rooms.delete(room.code);
  }

  function updateWaitingHost(room) {
    if (room.phase !== 'waiting') return;
    const connected = [...room.seats.values()].filter((seat) => seat.lease !== null);
    if (!connected.some((seat) => seat.id === room.hostSeatId)) {
      room.hostSeatId = connected[0]?.id ?? null;
    }
  }

  function prune(room, time) {
    if (!room) return null;
    const expiresAt = room.phase === 'waiting'
      ? room.lastActivity + waitingIdleMs
      : room.startedAt + roundLifetimeMs;
    if (time >= expiresAt) {
      close(room);
      return null;
    }
    if (room.phase === 'waiting') {
      for (const seat of room.seats.values()) {
        if (seat.lease === null && time >= seat.reconnectUntil) release(room, seat);
      }
      updateWaitingHost(room);
      if (room.seats.size === 0) {
        close(room);
        return null;
      }
    } else if ([...room.seats.values()].every(
      (seat) => seat.lease === null && time >= seat.reconnectUntil,
    )) {
      close(room);
      return null;
    }
    // After round start, preserve the frozen roster until close; an
    // expired disconnected player cannot rejoin or be replaced mid-round.
    return room;
  }

  function sweep() {
    const time = now(), expiredRooms = [];
    for (const room of rooms.values()) {
      if (!prune(room, time)) expiredRooms.push(room.code);
    }
    return expiredRooms;
  }

  function bind(room, seat, time) {
    if (seat.lease) leases.delete(seat.lease);
    seat.lease = Object.freeze({});
    seat.reconnectUntil = null;
    leases.set(seat.lease, { room, seat });
    updateWaitingHost(room);
    if (room.phase === 'waiting') touch(room, time);
    return ok({ lease: seat.lease, seatId: seat.id, room: snapshot(room) });
  }

  function admit(room, accountId, time) {
    const seat = { accountId, id: String(room.nextSeat++), lease: null, ready: false, reconnectUntil: null };
    room.seats.set(accountId, seat);
    accounts.set(accountId, room.code);
    return bind(room, seat, time);
  }

  function attachLease(lease, time) {
    if (!lease || typeof lease !== 'object') return null;
    const context = leases.get(lease);
    return context && prune(context.room, time) ? context : null;
  }

  function createRoom(accountId) {
    if (!isAccount(accountId)) return fail('invalid_account');
    const time = now();
    sweep();
    if (accounts.has(accountId)) return fail('already_seated');
    if (rooms.size >= maxRooms) return fail('room_limit');
    let code;
    for (let i = 0; i < 4; i++) {
      const candidate = newRoomCode();
      if (typeof candidate === 'string' && /^[a-f0-9]{24}$/.test(candidate) && !rooms.has(candidate)) {
        code = candidate;
        break;
      }
    }
    if (!code) return fail('room_code_unavailable');
    const room = { code, phase: 'waiting', seats: new Map(), hostSeatId: null,
      nextSeat: 1, lastActivity: time, startedAt: null };
    rooms.set(code, room);
    return admit(room, accountId, time);
  }

  function joinRoom(code, accountId) {
    if (!isAccount(accountId)) return fail('invalid_account');
    const time = now();
    const room = prune(rooms.get(code), time);
    if (!room) return fail('room_unavailable');
    const otherRoom = accounts.get(accountId);
    if (otherRoom && otherRoom !== code) prune(rooms.get(otherRoom), time);
    const seated = accounts.get(accountId);
    if (seated && seated !== code) return fail('already_seated');
    const previous = room.seats.get(accountId);
    if (previous) {
      if (previous.lease === null && time >= previous.reconnectUntil) return fail('reconnect_expired');
      return bind(room, previous, time);
    }
    if (room.phase !== 'waiting') return fail('round_in_progress');
    if (room.seats.size >= TIRANA_ROYALE_MAX_SEATS) return fail('room_full');
    return admit(room, accountId, time);
  }

  function setReady(lease, ready) {
    if (typeof ready !== 'boolean') return fail('invalid_ready');
    const time = now();
    const context = attachLease(lease, time);
    if (!context) return fail('invalid_lease');
    const { room, seat } = context;
    if (room.phase !== 'waiting') return fail('round_in_progress');
    if (seat.ready !== ready) {
      seat.ready = ready;
      touch(room, time);
    }
    return ok({ room: snapshot(room) });
  }

  function startRound(lease) {
    const time = now();
    const context = attachLease(lease, time);
    if (!context) return fail('invalid_lease');
    const { room, seat } = context;
    if (room.phase !== 'waiting') return fail('round_in_progress');
    if (seat.id !== room.hostSeatId) return fail('not_host');
    if (room.seats.size < 2) return fail('not_enough_players');
    if (![...room.seats.values()].every((member) => member.lease !== null && member.ready)) {
      return fail('not_all_ready');
    }
    room.phase = 'round';
    room.startedAt = time;
    return ok({ room: snapshot(room) });
  }

  function disconnect(lease) {
    const time = now();
    const context = attachLease(lease, time);
    if (!context) return fail('invalid_lease');
    const { room, seat } = context;
    leases.delete(lease);
    seat.lease = null;
    seat.reconnectUntil = time + reconnectMs;
    if (room.phase === 'waiting') {
      seat.ready = false;
      updateWaitingHost(room);
      touch(room, time);
    }
    return ok({ room: snapshot(room) });
  }

  function readRoom(lease) {
    const context = attachLease(lease, now());
    return context ? ok({ room: snapshot(context.room) }) : fail('invalid_lease');
  }

  return Object.freeze({ createRoom, joinRoom, readRoom, setReady, startRound, disconnect, sweep });
}
