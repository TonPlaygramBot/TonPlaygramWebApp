import { createTiranaRoyaleRoomRegistry } from './tiranaRoyaleRoomRegistry.js';

export const TIRANA_ROYALE_PREVIEW_NAMESPACE = '/tirana27-royale-preview';
const boundServers = new WeakSet();
const fail = (error) => ({ ok:false, error });
const roomCode = (code) => typeof code === 'string' && /^[a-f0-9]{24}$/.test(code);

// Deliberately unmounted from server.js. Only an isolated test host may call this
// adapter; callers must pass the signed social identity resolver, not socket claims.
export function mountTiranaRoyalePreview(io, {
  env = process.env, resolveUser, registry = createTiranaRoyaleRoomRegistry(),
  now = Date.now,
} = {}) {
  if (env.NODE_ENV !== 'test' || env.TIRANA_ROYALE_SIGNED_PREVIEW !== '1') return null;
  if (typeof resolveUser !== 'function') throw new TypeError('Signed identity resolver required');
  if (boundServers.has(io)) throw new Error('Tirana Royale preview already mounted');
  boundServers.add(io);
  const channel = io.of(TIRANA_ROYALE_PREVIEW_NAMESPACE);
  const members = new Map();
  const identities = new WeakMap();
  let stopped = false;

  const current = (seat) => seat.room && members.get(seat.room)?.get(seat.seatId) === seat;
  function sendRoom(room) {
    const roster = members.get(room.code);
    if (!roster) return;
    for (const seat of roster.values()) {
      if (seat.expiresAt > now()) seat.socket.emit('royale:room', { room, seatId:seat.seatId });
    }
  }
  function clear(seat, leaseStillActive = true) {
    const { room, seatId, lease } = seat;
    if (!lease) return;
    const roster = members.get(room);
    if (roster?.get(seatId) === seat) roster.delete(seatId);
    if (roster?.size === 0) members.delete(room);
    seat.room = seat.seatId = seat.lease = null;
    if (leaseStillActive) {
      const result = registry.disconnect(lease);
      if (result.ok) sendRoom(result.room);
    }
  }
  function bind(seat, result) {
    if (!result.ok) return result;
    const code = result.room.code;
    let roster = members.get(code);
    if (!roster) members.set(code, roster = new Map());
    const previous = roster.get(result.seatId);
    seat.room = code;
    seat.seatId = result.seatId;
    seat.lease = result.lease;
    roster.set(seat.seatId, seat);
    if (previous && previous !== seat) {
      clear(previous, false); // the registry already replaced its private lease
      previous.socket.disconnect(false);
    }
    sendRoom(result.room);
    return { ok:true, room:result.room, seatId:seat.seatId };
  }

  channel.use(async (socket, next) => {
    try {
      const credentials = socket.handshake.auth;
      const initData = credentials?.initData ?? '', googleIdToken = credentials?.googleIdToken ?? '';
      if (stopped || (!initData && !googleIdToken) ||
          typeof initData !== 'string' || initData.length > 16384 ||
          typeof googleIdToken !== 'string' || googleIdToken.length > 16384) throw new Error();
      const verified = await resolveUser({ initData, googleIdToken });
      const { accountId, socialVerified } = verified?.auth ?? {};
      const expiresAt = verified?.expiresAt;
      if (stopped || !socialVerified || typeof accountId !== 'string' || !accountId ||
          accountId.length > 128 || accountId.trim() !== accountId ||
          !Number.isFinite(expiresAt) || expiresAt <= now()) throw new Error();
      identities.set(socket, { accountId, expiresAt });
      next();
    } catch { next(new Error('reauthentication_required')); }
  });

  channel.on('connection', (socket) => {
    const identity = identities.get(socket);
    if (stopped || !identity || identity.expiresAt <= now()) { socket.disconnect(false); return; }
    const seat = { ...identity, socket, room:null, lease:null, seatId:null };
    let windowStart = now(), remaining = 12;
    const expiry = setTimeout(() => socket.disconnect(false), Math.min(2_147_483_647, identity.expiresAt - now()));
    expiry.unref?.();
    socket.once('disconnect', () => { clearTimeout(expiry); clear(seat); });
    function on(name, action) {
      socket.on(name, (input, ack) => {
        if (typeof ack !== 'function') return;
        if (stopped || now() >= seat.expiresAt) {
          ack(fail('reauthentication_required'));
          socket.disconnect(false);
          return;
        }
        const time = now();
        if (time - windowStart >= 1000) { windowStart = time; remaining = 12; }
        if (remaining <= 0) { ack(fail('rate_limited')); return; }
        remaining--;
        ack(action(input));
      });
    }
    const read = () => {
      if (!current(seat)) return fail('not_seated');
      const result = registry.readRoom(seat.lease);
      if (!result.ok) clear(seat, false);
      return result;
    };
    on('royale:create', () => {
      if (read().ok) return fail('already_seated');
      return bind(seat, registry.createRoom(seat.accountId));
    });
    on('royale:join', (input) => {
      if (!roomCode(input?.code)) return fail('invalid_room');
      const prior = read();
      if (prior.ok) {
        if (seat.room !== input.code) return fail('already_seated');
        return { ...prior, seatId:seat.seatId };
      }
      return bind(seat, registry.joinRoom(input.code, seat.accountId));
    });
    on('royale:read', read);
    on('royale:ready', (input) => {
      const prior = read();
      if (!prior.ok) return prior;
      const result = registry.setReady(seat.lease, input?.ready);
      if (result.ok) sendRoom(result.room);
      return result;
    });
    on('royale:start', () => {
      const prior = read();
      if (!prior.ok) return prior;
      const result = registry.startRound(seat.lease);
      if (result.ok) sendRoom(result.room);
      return result;
    });
  });

  const sweeper = setInterval(() => {
    registry.sweep();
    for (const roster of members.values()) {
      for (const seat of roster.values()) {
        if (!registry.readRoom(seat.lease).ok) {
          clear(seat, false);
          seat.socket.emit('royale:closed', { error:'room_unavailable' });
        }
      }
    }
  }, 5_000);
  sweeper.unref?.();
  return Object.freeze({
    close() {
      if (stopped) return;
      stopped = true;
      clearInterval(sweeper);
      channel.disconnectSockets();
    },
  });
}
