// Owner-approved terms for an isolated rehearsal only. An unassigned
// cosmetic description cannot authorize inventory delivery.
export const TPG_PRESALE_PILOT_TERMS = Object.freeze({
  offerVersion: 'tpg-pilot-variable-up-to-10000-v3',
  paymentUnits: '5000000000',
  tokenUnits: '10000',
  maximumPacks: 5000,
  packsPerCanonicalAccount: 1,
  cosmeticStatus: 'unassigned',
});

const nanotonPerTpg = 500_000n; // 5 TON / 10,000 whole TPG.
export const TPG_PRESALE_MAX_TPG_PER_ACCOUNT = 10_000;

export function quotePresaleQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 ||
      quantity > TPG_PRESALE_MAX_TPG_PER_ACCOUNT) return null;
  return { tokenUnits:String(quantity), paymentUnits:String(BigInt(quantity)*nanotonPerTpg) };
}

export function readPresaleOrderQuote(row) {
  if (row?.offerVersion !== TPG_PRESALE_PILOT_TERMS.offerVersion ||
      typeof row.tokenUnits !== 'string' || !/^[1-9][0-9]{0,4}$/.test(row.tokenUnits)) return null;
  const quote = quotePresaleQuantity(Number(row.tokenUnits));
  return quote && row.paymentUnits === quote.paymentUnits ? quote : null;
}

// A wallet request issued while the sale is open may arrive on the receiver
// shard later. This grace accepts existing requests, never opens new sales.
export function presaleReceiptDeadline(order) {
  const close = order.closesAt;
  const showing = order.paymentPresentedAt instanceof Date
    ? Math.floor(order.paymentPresentedAt.getTime()/1000) : NaN;
  const expiry = order.paymentRequestExpiresAt;
  if (!Number.isSafeInteger(showing) || !Number.isSafeInteger(expiry) ||
      showing < order.opensAt || showing >= close || expiry <= showing ||
      expiry > close || expiry > showing+120) return close;
  return Math.max(close, expiry+15*60);
}
