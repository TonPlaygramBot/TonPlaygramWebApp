// Recognise only the opaque identifiers issued by the private group service.
// A link can select a lobby. It cannot set an amount or confirm a seat.
export function friendsTable(search, gameType) {
  const tableId = new URLSearchParams(search).get('tableId') || '';
  const match = /^(airhockey|ludobattleroyal)-([234])-host-crew-[a-f0-9]{32}$/.exec(tableId);
  if (!match || match[1] !== gameType || (gameType === 'airhockey' && match[2] !== '2')) return null;
  return { tableId, capacity: Number(match[2]) };
}

// Retain only the successful navigation, never a Telegram proof, avatar or
// invitation. Reopening the match directly avoids a second stake request.
const key = 'tpg.friends.lastSeat';
const fields = ['mode','tableId','accountId','seat','target','amount','token','variant',
  'tableSize','tableModel','ballSet','type','starter','capacity','table'];
export function rememberFriendSeat(params) {
  if (!params.get('tableId')?.includes('-host-crew-') || params.get('mode') !== 'online') return;
  const safe = new URLSearchParams();
  for (const field of fields) if (params.has(field)) safe.set(field,params.get(field));
  try { window.sessionStorage.setItem(key, safe.toString()); } catch { /* Storage is optional. */ }
}

export function resumeFriendSeat(group) {
  if (!group?.resume || !group.account || !['poolroyale','airhockey','ludobattleroyal'].includes(group.game)) return '';
  try {
    const stored = new URLSearchParams(window.sessionStorage.getItem(key) || '');
    if (stored.get('tableId') !== group.tableId || stored.get('accountId') !== group.account) return '';
    const safe = new URLSearchParams();
    for (const field of fields) if (stored.has(field)) safe.set(field,stored.get(field));
    return '/games/' + group.game + '?' + safe;
  } catch { return ''; }
}
