export const DIRECTORY_HANDLE = /^d_[A-Za-z0-9_-]{32}$/;

export function buildPeopleDirectoryFilter(value, auth, friends = []) {
  if (typeof value !== 'string' || value.length > 80 || !auth?.socialVerified || !auth.accountId) return null;
  const query = value.trim();
  if (query.length < 2) return null;
  const literal = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const accounts = new Set(['', String(auth.accountId)]);
  const telegramIds = new Set(auth.telegramId == null ? [] : [auth.telegramId]);
  for (const id of Array.isArray(friends) ? friends : []) {
    if (typeof id !== 'string' && typeof id !== 'number') continue;
    accounts.add(String(id));
    if (/^[1-9]\d*$/.test(String(id)) && Number.isSafeInteger(Number(id))) telegramIds.add(Number(id));
  }
  return {
    isBanned: { $ne: true },
    accountId: { $type: 'string', $nin: [...accounts] },
    ...(telegramIds.size ? { telegramId: { $nin: [...telegramIds] } } : {}),
    messengerDirectoryHandle: DIRECTORY_HANDLE,
    nickname: literal
  };
}

export function projectDirectoryPerson(user) {
  return {
    directoryHandle: DIRECTORY_HANDLE.test(user.messengerDirectoryHandle ?? '') ? user.messengerDirectoryHandle : '',
    nickname: typeof user.nickname === 'string' ? user.nickname : ''
  };
}

export function userIdentity(user) {
  return user?.telegramId ?? user?.accountId;
}

export function userIdentityFilter(identity) {
  const value = String(identity ?? '');
  const numeric = Number(value);
  return { $or: [
    { accountId: value },
    ...(Number.isFinite(numeric) ? [{ telegramId: numeric }] : [])
  ] };
}

/** Before friendship acceptance, directory requests reveal no routing alias. */
export function projectPrivateDirectoryRequest(request, peer, outgoing) {
  return {
    requestId:String(request._id), status:request.status, createdAt:request.createdAt,
    direction:outgoing ? 'outgoing' : 'incoming',
    displayName:peer?.nickname || 'Player',
    ...(DIRECTORY_HANDLE.test(peer?.messengerDirectoryHandle ?? '') ? {directoryHandle:peer.messengerDirectoryHandle} : {})
  };
}
