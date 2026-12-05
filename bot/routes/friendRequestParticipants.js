const isTelegramParticipant = value =>
  /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value));

export function friendRequestParticipantFilter(requests) {
  const participants = requests.flatMap(request => [request.from,request.to]);
  const accountIds = [...new Set(participants.filter(id =>
    (typeof id === 'string' && id.trim().length) || (typeof id === 'number' && Number.isSafeInteger(id))
  ).map(String))];
  // Mongoose casts all members of a Number-field $in even if the accountId
  // alternative would match. Opaque account strings must not enter it.
  const telegramIds = accountIds.filter(isTelegramParticipant).map(Number);
  return { $or:[{telegramId:{$in:telegramIds}},{accountId:{$in:accountIds}}] };
}

export function resolveRequestParticipants(users) {
  const telegram = new Map(), accounts = new Map();
  for (const user of users) {
    if (user.telegramId != null) telegram.set(String(user.telegramId),user);
    if (user.accountId) accounts.set(String(user.accountId),user);
  }
  return identity => {
    const key = String(identity);
    if (typeof identity === 'number') return telegram.get(key) ?? accounts.get(key);
    return accounts.get(key) ?? (isTelegramParticipant(key) ? telegram.get(key) : undefined);
  };
}
