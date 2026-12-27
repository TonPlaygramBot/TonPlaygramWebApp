import { randomInt, randomUUID } from 'node:crypto';
import { createGame, move, roll } from '../../webapp/src/games/backgammon/rules.mjs';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');

function player(socket, name) {
  const clean =
    typeof name === 'string'
      ? name
          .replace(/[\p{Cc}\p{Cf}]/gu, '')
          .trim()
          .slice(0, 32)
      : '';
  return {
    socket,
    accountId: String(socket.data.playerId || ''),
    profile: { id: randomUUID(), name: clean || 'Player' },
    resumeToken: randomUUID(),
    grace: null
  };
}

// Free matches live outside the stake lobby. A private code can claim only the
// empty second seat. Reconnecting requires the original seat's private token.
export function createBackgammon({
  graceMs = 60_000,
  idleMs = 30 * 60_000,
  rollDie = () => randomInt(1, 7),
  onInactive = () => {}
} = {}) {
  const rooms = new Map();
  const waiting = new Set();
  const seats = new Map();

  function publish(room) {
    room.revision++;
    const { code, status, game, winner, reason, revision, players } = room;
    const profiles = players.map((p) => p?.profile ?? null);
    players.forEach((p, seat) => {
      // Never send room state or resume tokens through caller-joinable rooms.
      p?.socket?.emit('backgammon:state', {
        code,
        seat,
        status,
        game,
        players: profiles,
        winner,
        reason,
        revision
      });
    });
    clearTimeout(room.idle);
    if (status === 'playing' || status === 'waiting') {
      room.idle = setTimeout(() => end(room, null, 'inactive'), idleMs);
      room.idle.unref();
    } else {
      onInactive(code);
    }
  }

  function end(room, winner, reason) {
    room.status = winner === null ? 'closed' : 'finished';
    room.winner = winner;
    room.reason = reason;
    waiting.delete(room);
    rooms.delete(room.code);
    for (const p of room.players) {
      if (!p) continue;
      clearTimeout(p.grace);
      seats.delete(p.socket);
    }
    publish(room);
  }

  function bind(room, seat, socket, reply) {
    const p = room.players[seat];
    clearTimeout(p.grace);
    p.socket = socket;
    seats.set(socket, { room, seat });
    if (!room.players[1]) {
      room.status = 'waiting';
      if (room.quick) waiting.add(room);
    } else {
      waiting.delete(room);
      room.status = room.players.every((other) => other.socket) ? 'playing' : 'paused';
    }
    reply({ success: true, code: room.code, resumeToken: p.resumeToken });
    publish(room);
  }

  function enter(socket, data, reply) {
    if (seats.has(socket)) return reply({ error: 'Already seated.' });
    const { mode, code, name, resumeToken } = data;
    if (resumeToken) {
      const room = rooms.get(code);
      const seat = room?.players.findIndex((p) => p && p.resumeToken === resumeToken);
      const p = room?.players[seat];
      if (!p || p.socket || p.accountId !== String(socket.data.playerId || '')) {
        return reply({ error: 'This seat is no longer available.' });
      }
      return bind(room, seat, socket, reply);
    }

    const entrant = player(socket, name);
    const canPair = (room) => !entrant.accountId || entrant.accountId !== room.players[0].accountId;
    let room;
    if (mode === 'join') {
      room = rooms.get(typeof code === 'string' ? code.trim().toUpperCase() : '');
      if (!room || room.quick || room.status !== 'waiting' || !canPair(room)) {
        return reply({ error: 'Room unavailable. Check the code or ask for a new one.' });
      }
    } else if (mode === 'quick') {
      for (const pending of waiting) {
        if (canPair(pending)) {
          room = pending;
          break;
        }
      }
    } else if (mode !== 'host') {
      return reply({ error: 'Invalid match type.' });
    }

    if (room) {
      room.players[1] = entrant;
      return bind(room, 1, socket, reply);
    }
    let id = newCode();
    while (rooms.has(id)) id = newCode();
    room = {
      code: id,
      quick: mode === 'quick',
      players: [entrant, null],
      game: createGame(),
      revision: 0,
      winner: null,
      reason: null
    };
    rooms.set(id, room);
    bind(room, 0, socket, reply);
  }

  function attach(socket) {
    socket.on('backgammon:enter', (data, reply) => {
      if (typeof reply === 'function') enter(socket, data || {}, reply);
    });

    socket.on('backgammon:action', (data, reply) => {
      if (typeof reply !== 'function') return;
      const binding = seats.get(socket);
      if (!binding || binding.room.code !== data?.code) return reply({ error: 'Seat required.' });
      const { room, seat } = binding;
      if (room.status !== 'playing') return reply({ error: 'Wait for your opponent.' });
      if (room.revision !== data.revision) return reply({ error: 'The board has changed.' });
      if (room.game.turn !== seat) return reply({ error: 'Wait for your turn.' });
      try {
        if (data.type === 'roll') {
          const a = rollDie();
          let b = rollDie();
          while (room.game.phase === 'opening' && b === a) b = rollDie();
          room.game = roll(room.game, a, b);
        } else if (data.type === 'move') {
          room.game = move(room.game, data.from, data.to, data.die);
        } else {
          return reply({ error: 'Unknown action.' });
        }
      } catch {
        return reply({ error: 'That action is not legal on this board.' });
      }
      if (room.game.phase === 'won') end(room, room.game.winner, 'won');
      else publish(room);
      reply({ success: true });
    });

    socket.on('backgammon:leave', (data) => {
      const binding = seats.get(socket);
      if (!binding || binding.room.code !== data?.code) return;
      const { room, seat } = binding;
      end(room, room.players[1] ? 1 - seat : null, 'left');
    });

    socket.on('disconnect', () => {
      const binding = seats.get(socket);
      if (!binding) return;
      const { room, seat } = binding;
      seats.delete(socket);
      waiting.delete(room);
      const p = room.players[seat];
      p.socket = null;
      room.status = 'paused';
      p.grace = setTimeout(() => {
        end(room, room.players[1 - seat]?.socket ? 1 - seat : null, 'timeout');
      }, graceMs);
      p.grace.unref();
      publish(room);
    });
  }

  // Verify the exact socket and the account bound when this seat was taken.
  // Neither an account ID supplied in a join packet nor a room code suffices.
  function liveAccount(socket, code, now = Date.now()) {
    const binding = seats.get(socket);
    if (
      !socket?.connected ||
      !binding ||
      binding.room.code !== code ||
      binding.room.status !== 'playing'
    )
      return null;
    const auth = socket.data.socialAuth;
    const id = binding.room.players[binding.seat].accountId;
    return id &&
      auth?.expiresAt > now &&
      id === String(auth.auth?.accountId) &&
      id === String(socket.data.playerId)
      ? id
      : null;
  }

  return { attach, liveAccount };
}
