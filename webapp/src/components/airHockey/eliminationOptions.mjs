export const seatCounts = [2, 3, 4, 5, 6];
export const goalLimits = [1, 3, 5];
export const roomCodePattern = /^[A-Z0-9]{6}$/;
const allowed = (keys, raw, fallback) => (keys.includes(Number(raw)) ? Number(raw) : fallback);

export function eliminationOptions(params) {
  const code = (params.get('room') || '').trim().toUpperCase();
  return {
    count: allowed(seatCounts, params.get('count'), 4),
    lives: allowed(goalLimits, params.get('lives'), 3),
    friends: params.get('mode') === 'friends',
    code
  };
}

// Deliberately separate from the ranked 1v1 query and its stake parameters.
export function eliminationPath(count, lives, mode, room = '') {
  if (!['ai', 'create', 'join'].includes(mode)) return null;
  const params = new URLSearchParams({ type: 'elimination', mode: mode === 'ai' ? 'ai' : 'friends' });
  if (mode === 'join') {
    const code = room.trim().toUpperCase();
    if (!roomCodePattern.test(code)) return null;
    params.set('room', code);
  } else {
    if (!seatCounts.includes(count) || !goalLimits.includes(lives)) return null;
    params.set('count', String(count));
    params.set('lives', String(lives));
  }
  return '/games/airhockey?' + params;
}
