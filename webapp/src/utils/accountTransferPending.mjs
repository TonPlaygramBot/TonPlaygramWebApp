// Persist only an opaque hash and a request ID, not the transfer note or recipient.
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

export async function pendingAccountTransfer(storage, crypto, {fromAccount, toAccount, amount, note}) {
  const data = new TextEncoder().encode(JSON.stringify([fromAccount, toAccount, amount, note || '']));
  const digest = await crypto.subtle.digest('SHA-256', data);
  const key = 'tpg-wallet-transfer:v1:' + Array.from(new Uint8Array(digest), part => part.toString(16).padStart(2, '0')).join('');
  const reserve = () => {
    let requestId = storage.getItem(key);
    if (!UUID_V4.test(requestId || '')) {
      requestId = crypto.randomUUID();
      storage.setItem(key, requestId);
      if (storage.getItem(key) !== requestId) throw new Error('transfer_storage_unavailable');
    }
    return { key, requestId };
  };
  // Tabs sharing the same browser profile reuse the reserve when Web Locks are available.
  return globalThis.navigator?.locks ? globalThis.navigator.locks.request(key, reserve) : reserve();
}

export function clearAccountTransfer(storage, {key, requestId}) {
  if (storage.getItem(key) === requestId) storage.removeItem(key);
}
