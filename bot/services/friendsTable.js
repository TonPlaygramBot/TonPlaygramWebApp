import { randomBytes } from 'node:crypto';

const token = () => randomBytes(16).toString('hex');
const ttl = 2 * 60 * 60 * 1000;
const choices = size => size === 2 ? ['airhockey', 'poolroyale', 'ludobattleroyal']
  : size === 3 || size === 4 ? ['ludobattleroyal'] : [];

// A group only reserves a private table name. Only the normal game lobby
// can request a seat, and each user still has to confirm their own settings.
export function createFriendsTables({ tables, now = Date.now, capacity = 5000 }) {
  const rooms = new Map(), membership = new Map(), rounds = new Map();
  const metrics = { groups: 0, joins: 0, firstMatches: 0, secondMatches: 0, convertedJoins: 0 };

  function clearRound(room) {
    rounds.delete(room.tableId);
    room.tableId = room.game = null;
  }
  function sweep() {
    for (const [id, room] of rooms) {
      if (room.until > now()) continue;
      for (const account of room.members) membership.delete(account);
      clearRound(room);
      rooms.delete(id);
    }
  }
  function act(account, request = {}) {
    const { action, code, game } = request || {};
    if (!account) return { error: 'sign_in' };
    if (!['read','create','join','leave','next','choose'].includes(action)) return { error: 'unavailable' };
    const me = String(account);
    let room = membership.get(me);
    if (room?.until <= now()) { sweep(); room = undefined; }
    if (action === 'create' && !room) {
      if (rooms.size >= capacity) return { error: 'busy' };
      room = { code: token(), members: new Set([me]), until: now() + ttl, matches: 0, pending: new Set() };
      rooms.set(room.code, room);
      membership.set(me, room);
      metrics.groups++;
    } else if (action === 'join' && room?.code !== code) {
      if (room) return { error: 'leave_first' };
      room = rooms.get(code);
      if (!room || room.until <= now()) return { error: 'expired' };
      if (room.members.size >= 4) return { error: 'full' };
      if (tables.get(room.tableId)?.players.length) return { error: 'in_play' };
      clearRound(room);
      room.members.add(me);
      membership.set(me, room);
      room.pending.add(me);
      metrics.joins++;
    }
    if (!room) return { group: null };
    if (action === 'leave') {
      const active = tables.get(room.tableId);
      if (active?.players.length && !active.started) return { error: 'in_play' };
      membership.delete(me);
      room.pending.delete(me);
      room.members.delete(me);
      if (!room.members.size) rooms.delete(room.code);
      if (!tables.get(room.tableId)?.started || !room.members.size) clearRound(room);
      return { group: null };
    }
    const host = room.members.values().next().value === me;
    const games = choices(room.members.size);
    // Retire the invitation only. The game, live seats and balances remain
    // under the game engine, even if the host sets up the next invitation.
    if (action === 'next') {
      if (!host || request.tableId !== room.tableId || room.lastMatch !== room.tableId)
        return { error: 'unavailable' };
      clearRound(room);
    }
    if (action === 'choose') {
      if (!host || !games.includes(game)) return { error: 'unavailable' };
      if (tables.get(room.tableId)?.players.length) return { error: 'in_play' };
      clearRound(room);
      room.tableId = game + '-' + room.members.size + '-host-crew-' + token();
      room.game = game;
      rounds.set(room.tableId, room);
    }
    if (['create', 'join', 'next', 'choose'].includes(action)) room.until = now() + ttl;
    const table = tables.get(room.tableId);
    if (!table && room.tableId && room.lastMatch === room.tableId) clearRound(room);
    const seated = table?.players.some(p => String(p.id) === me);
    return { group: {
      code: room.code, host, games, count: room.members.size, matches: room.matches,
      game: room.game, tableId: room.tableId, occupied: Boolean(table?.players.length),
      account: seated && table.started ? me : undefined,
      started: Boolean(table?.started), resume: Boolean(seated && table?.started)
    }};
  }
  function maySeat(id, account, game, size) {
    const room = rounds.get(id);
    return Boolean(room && room.until > now() && room.lastMatch !== id && room.game === game &&
      room.members.size === size && room.members.has(String(account)));
  }
  function restore(id, account, game, size, stake) {
    const room = rounds.get(id);
    const table = tables.get(id);
    if (!room || room.until <= now() || room.lastMatch !== id ||
        !room.members.has(String(account)) || !table?.started || !table.gameStartPayload ||
        table.gameType !== game || table.maxPlayers !== size || Number(table.stake) !== Number(stake) ||
        !table.players.some(player => String(player.id) === String(account))) return null;
    return table;
  }
  function started(table, rematch = false) {
    const room = rounds.get(table.id);
    if (!room || (!rematch && room.lastMatch === table.id) || !table.started ||
        table.players.length !== room.members.size ||
        !table.players.every(p => room.members.has(String(p.id)))) return;
    room.lastMatch = table.id;
    room.matches++;
    room.until = now() + ttl;
    if (room.matches === 1) metrics.firstMatches++;
    if (room.matches === 2) metrics.secondMatches++;
    metrics.convertedJoins += room.pending.size;
    room.pending.clear();
  }
  return { act, sweep, maySeat, restore, started, totals: () => ({ ...metrics }) };
}
