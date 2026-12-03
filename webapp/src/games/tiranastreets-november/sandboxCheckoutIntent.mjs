/**
 * Synthetic sandbox only, intentionally not imported by the live Arsenal.
 * Never grant items from browser storage. Only use the authenticated server
 * receipt and re-read authoritative entitlements after an interruption.
 */
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const goodSku = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const goodPrice = value => Number.isSafeInteger(value) && value > 0;
const doneWithoutDebit = new Set([
  'checkout_price_changed', 'item_unavailable', 'already_owned',
  'insufficient_balance', 'ownership_review_required', 'wallet_reconciliation_required'
]);
const fail = error => ({error});

/** Store and replay one exact, account-scoped purchase attempt. */
export async function submitSandboxGearIntent({
  confirmedSku, confirmedPrice, accountScope, getAccountScope, storage, locks, newKey, post, retry = false
}) {
  if (typeof accountScope !== 'string' || !accountScope || typeof locks?.request !== 'function' ||
      typeof storage?.getItem !== 'function' || typeof storage?.setItem !== 'function' ||
      typeof storage?.removeItem !== 'function' || typeof getAccountScope !== 'function' ||
      typeof newKey !== 'function' || typeof post !== 'function') return fail('checkout_unavailable');
  if (!retry && (!goodSku(confirmedSku) || !goodPrice(confirmedPrice))) return fail('invalid_checkout');
  const storageKey = 'tirana-sandbox-checkout:v1:' + accountScope;
  try {
    return await locks.request(storageKey, async () => {
      if (accountScope !== getAccountScope()) return fail('account_changed');
      const raw = storage.getItem(storageKey);
      let intent;
      if (raw !== null) {
        try { intent = JSON.parse(raw); } catch { return fail('checkout_recovery_required'); }
        if (!goodSku(intent?.sku) || !goodPrice(intent?.expectedPriceTPG) ||
            typeof intent?.requestId !== 'string' || !UUID.test(intent.requestId))
          return fail('checkout_recovery_required');
        // A different explicit purchase cannot replace an unresolved request.
        if (!retry && (intent.sku !== confirmedSku || intent.expectedPriceTPG !== confirmedPrice))
          return fail('checkout_pending');
      } else {
        if (retry) return fail('no_pending_checkout');
        intent = {sku:confirmedSku, expectedPriceTPG:confirmedPrice, requestId:newKey()};
        if (typeof intent.requestId !== 'string' || !UUID.test(intent.requestId)) return fail('checkout_unavailable');
        storage.setItem(storageKey, JSON.stringify(intent));
        if (storage.getItem(storageKey) !== JSON.stringify(intent)) return fail('checkout_recovery_required');
      }
      let response;
      try { response = await post('/api/store/tirana-streets/purchase', intent); }
      catch { return fail('checkout_retry_same_request'); }
      if (accountScope !== getAccountScope()) return fail('account_changed');
      if (response?.error && doneWithoutDebit.has(response.error)) {
        storage.removeItem(storageKey);
        return fail(response.error);
      }
      const {receipt, balance} = response ?? {};
      if (response?.error || !receipt || receipt.sku !== intent.sku || receipt.requestId !== intent.requestId ||
          receipt.priceTPG !== intent.expectedPriceTPG ||
          typeof receipt.entitlementId !== 'string' || !receipt.entitlementId ||
          typeof receipt.transactionId !== 'string' || !/^tirana-store:[a-f0-9]{64}$/.test(receipt.transactionId) ||
          typeof balance !== 'number' || !Number.isFinite(balance) || balance < 0)
        return fail('checkout_retry_same_request');
      storage.removeItem(storageKey);
      return {receipt, balance, replayed: response.replayed === true};
    });
  } catch { return fail('checkout_recovery_required'); }
}
