import { randomInt, randomUUID } from 'node:crypto';
import {
  createGame,
  activeSeat,
  applyAction,
  chooseAction
} from '../../webapp/src/games/oligarchs/rules.mjs';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = () => Array.from({ length: 6 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
const bot = (seat) => ({ name: ['Era', 'Blendi', 'Drita', 'Arben'][seat], bot: true });
const connected = (p) => Boolean(p?.socket);

// Free rooms have no stake or account mutations. Only this process advances
// the rules, including the economy, dice, auctions and inactive seats.
export function createOligarchs({
  random = () => randomInt(2 ** 32) / 2 ** 32,
  graceMs = 60_000,
  quickMs = 25_000,
  idleMs = 30 * 60_000,
  turnMs = 40_000,
  botMs = 1300,
  rollMs = 2300,
  routeMs = 1300,
  onInactive = () => {}
} = {}) {
  const rooms = new Map();
  const waiting = new Set();
  const seats = new Map();

  function publish(room) {
    room.revision++;
    const { code, status, game, host, deadline, revision, reason } = room;
    const players = room.players.map(
      (p) => p && { name: p.name, bot: !!p.bot, connected: connected(p) }
    );
    // Direct delivery. Resume secrets and account IDs are never broadcast.
    room.players.forEach((p, seat) =>
      p?.socket?.emit('oligarchs:state', {
        code,
        seat,
        host,
        players,
        status,
        game,
        revision,
        deadline,
        winner: game.winner,
        reason
      })
    );
  }

  function end(room, reason) {
    clearTimeout(room.timer);
    waiting.delete(room);
    rooms.delete(room.code);
    for (const p of room.players) {
      if (!p) continue;
      clearTimeout(p.grace);
      seats.delete(p.socket);
    }
    room.status = room.game.phase === 'finished' ? 'finished' : 'closed';
    room.reason = reason;
    room.deadline = null;
    publish(room);
    onInactive(room.code);
  }

  function advance(room, action, timeout) {
    const seat = activeSeat(room.game);
    room.game = applyAction(room.game, seat, action, random);
    room.players[seat].idle = timeout;
    if (room.game.phase === 'finished') return end(room, 'finished');
    // Allow for movement before starting the next player's decision clock.
    const animationMs = action.type === 'roll' ? rollMs : action.type === 'route' ? routeMs : 0;
    room.readyAt = Date.now() + animationMs;
    const next = room.players[activeSeat(room.game)];
    room.humanDeadline = room.readyAt + (next.idle ? Math.min(turnMs, 12_000) : turnMs);
    schedule(room);
  }

  function schedule(room) {
    clearTimeout(room.timer);
    room.timer = null;
    room.deadline = null;
    if (room.players.some(connected)) {
      const now = Date.now();
      // A disconnect must not restart the player's deadline. An empty room
      // pauses only until someone resumes or the last reservation expires.
      room.deadline = connected(room.players[activeSeat(room.game)])
        ? room.humanDeadline
        : Math.max(now, room.readyAt) + botMs;
      room.timer = setTimeout(
        () => {
          try {
            advance(room, chooseAction(room.game), true);
          } catch {
            end(room, 'unavailable');
          }
        },
        Math.max(0, room.deadline - now)
      ).unref();
    }
    publish(room);
  }

  function start(room) {
    waiting.delete(room);
    room.status = 'playing';
    room.players = room.players.map((p, i) => p ?? bot(i));
    room.readyAt = Date.now();
    room.humanDeadline = room.readyAt + turnMs;
    schedule(room);
  }

  function lobby(quick) {
    let code = newCode();
    while (rooms.has(code)) code = newCode();
    const delay = quick ? quickMs : idleMs;
    const room = {
      code,
      quick,
      status: 'waiting',
      players: Array(4).fill(null),
      game: createGame(),
      revision: 0,
      host: quick ? null : 0,
      deadline: Date.now() + delay
    };
    room.timer = setTimeout(() => (quick ? start(room) : end(room, 'inactive')), delay).unref();
    rooms.set(code, room);
    if (quick) waiting.add(room);
    return room;
  }

  function changed(room, seat) {
    if (room.status === 'waiting') {
      if (!room.quick && !connected(room.players[room.host])) {
        room.host = room.players.findIndex(connected);
      }
      if (room.players.every(connected)) return start(room);
    } else if (activeSeat(room.game) === seat || !room.timer || !room.players.some(connected)) {
      return schedule(room);
    }
    publish(room);
  }

  function bind(room, seat, socket, reply) {
    const player = room.players[seat];
    clearTimeout(player.grace);
    player.socket = socket;
    player.resumeToken = randomUUID();
    seats.set(socket, { room, seat });
    reply({ success: true, code: room.code, resumeToken: player.resumeToken });
    changed(room, seat);
  }

  function enter(socket, { mode, code, name, resumeToken }, reply) {
    if (seats.has(socket)) return reply({ error: 'Je tashmë në një tavolinë.' });
    const accountId = String(socket.data.playerId || '');
    let room = rooms.get(typeof code === 'string' ? code.trim().toUpperCase() : '');
    if (resumeToken) {
      const seat = room?.players.findIndex((p) => p?.resumeToken === resumeToken);
      const p = room?.players[seat];
      if (!p || p.socket || p.accountId !== accountId) {
        return reply({ error: 'Vendi yt nuk është më i lirë.' });
      }
      return bind(room, seat, socket, reply);
    }
    const eligible = (r) =>
      r.players.includes(null) && (!accountId || !r.players.some((p) => p?.accountId === accountId));
    if (mode === 'join') {
      if (!room || room.quick || room.status !== 'waiting' || !eligible(room)) {
        return reply({ error: 'Tavolina nuk është e lirë. Kontrollo kodin.' });
      }
    } else if (mode === 'quick') {
      room = null;
      for (const pending of waiting) {
        if (pending.players.some(connected) && eligible(pending)) {
          room = pending;
          break;
        }
      }
      room ??= lobby(true);
    } else if (mode === 'host') {
      room = lobby(false);
    } else return reply({ error: 'Mënyrë e panjohur.' });

    const seat = room.players.indexOf(null);
    const safe =
      typeof name === 'string'
        ? name
            .replace(/[\p{Cc}\p{Cf}]/gu, '')
            .trim()
            .slice(0, 32)
        : '';
    room.players[seat] = { accountId, name: safe || 'Lojtari ' + (seat + 1) };
    bind(room, seat, socket, reply);
  }

  function release(room, seat) {
    room.players[seat] = room.status === 'waiting' ? null : bot(seat);
    if (!room.players.some((p) => p && !p.bot)) return end(room, 'left');
    changed(room, seat);
  }

  function detach(socket, reserve) {
    const binding = seats.get(socket);
    if (!binding) return;
    seats.delete(socket);
    const { room, seat } = binding;
    const p = room.players[seat];
    p.socket = null;
    if (reserve) {
      p.grace = setTimeout(() => release(room, seat), graceMs).unref();
      changed(room, seat);
    } else release(room, seat);
    if (rooms.has(room.code)) onInactive(room.code);
  }

  function attach(socket) {
    socket.on('oligarchs:enter', (data, reply) => {
      if (typeof reply === 'function') enter(socket, data || {}, reply);
    });

    function command(data, reply, begin) {
      if (typeof reply !== 'function') return;
      const binding = seats.get(socket);
      if (!binding || binding.room.code !== data?.code)
        return reply({ error: 'Duhet një vend në tavolinë.' });
      const { room, seat } = binding;
      if (room.revision !== data.revision)
        return reply({ error: 'Tavolina ka ndryshuar. Provo sërish.' });
      if (begin) {
        if (room.status !== 'waiting' || room.host !== seat) {
          return reply({ error: 'Vetëm krijuesi mund të nisë lojën.' });
        }
        start(room);
      } else {
        if (room.status !== 'playing' || seat !== activeSeat(room.game)) {
          return reply({ error: 'Prit radhën tënde.' });
        }
        try {
          advance(room, data.action, false);
        } catch {
          return reply({ error: 'Veprim i palejuar.' });
        }
      }
      reply({ success: true });
    }
    socket.on('oligarchs:start', (data, reply) => command(data, reply, true));
    socket.on('oligarchs:action', (data, reply) => command(data, reply, false));
    socket.on('oligarchs:leave', (data) => {
      if (seats.get(socket)?.room.code === data?.code) detach(socket, false);
    });
    socket.on('disconnect', () => detach(socket, true));
  }

  function liveAccount(socket, code, now = Date.now()) {
    const binding = seats.get(socket);
    if (
      !socket?.connected ||
      !binding ||
      binding.room.code !== code ||
      binding.room.status !== 'playing'
    ) {
      return null;
    }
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
