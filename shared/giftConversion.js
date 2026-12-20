// Use the price recorded when this particular gift was received. A change
// of catalog price must never reprice an existing account collectible.
export function giftConversionQuote(gifts) {
  if (!Array.isArray(gifts) || !gifts.length) return null;
  const seen = new Set();
  let gross = 0;
  let fee = 0;
  for (const item of gifts) {
    const { _id, gift, price, deviceOnly } = item || {};
    if (deviceOnly || typeof _id !== 'string' || !_id.trim() || seen.has(_id) ||
        typeof gift !== 'string' || !gift.trim() ||
        !Number.isSafeInteger(price) || price <= 0) return null;
    seen.add(_id);
    gross += price;
    // Round once per item so combining gifts cannot change the payout.
    fee += Math.round(price / 10);
    if (!Number.isSafeInteger(gross)) return null;
  }
  return { gross, fee, net: gross - fee, count: gifts.length };
}
