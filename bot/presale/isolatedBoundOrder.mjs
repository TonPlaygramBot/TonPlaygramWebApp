// Staging composition only. Identity is supplied by the trusted fixture caller, never the buyer payload.
import { createHash } from 'node:crypto';
import { TPG_PRESALE_PILOT_TERMS as terms } from './presalePilotTerms.mjs';

const hex = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const verifiedBuyer = identity => identity?.kind === 'authenticated-presale-fixture' &&
  typeof identity.buyerId === 'string' && /^fixture:[a-z0-9-]{1,48}$/.test(identity.buyerId) && hex(identity.sessionId);
const address = value => typeof value === 'string' && /^0:[a-f0-9]{64}$/.test(value);
const result = (status, row) => ({
  status, ...(row ? { orderId: row._id, orderStatus: row.status } : {}), canPay: false, canDeliver: false,
});

export function createIsolatedBoundOrder({ ledger, payerProof, purpose, opensAt, closesAt, now = Date.now } = {}) {
  if (purpose !== 'isolated-presale-bound-order' || typeof ledger?.findBoundPilotOrder !== 'function' ||
      typeof ledger.create !== 'function' || typeof payerProof?.bind !== 'function' ||
      typeof now !== 'function' || !Number.isSafeInteger(opensAt) || opensAt < 1 ||
      !Number.isSafeInteger(closesAt) || closesAt <= opensAt) throw new Error('isolated bound order dependencies required');
  async function recover(identity) {
    if (!verifiedBuyer(identity)) return result('fixture_identity_required');
    const row = await ledger.findBoundPilotOrder(identity.buyerId);
    return row ? result('fixture_order_recovered', row) : result('order_unavailable');
  }
  return {
    recover,
    async reserve(identity, { account, proof } = {}) {
      if (!verifiedBuyer(identity)) return result('fixture_identity_required');
      const prior = await recover(identity);
      if (prior.orderId) return prior;
      const at = now();
      if (!Number.isSafeInteger(at) || at < opensAt || at >= closesAt) return result('closed');
      const binding = await payerProof.bind(identity, account, proof);
      if (!binding || binding.buyerId !== identity.buyerId || !address(binding.payerAddress)) {
        // A client may retry after the first request persisted its order.
        const after = await recover(identity);
        return after.orderId ? after : result('payer_proof_required');
      }
      if (now() >= closesAt) return result('closed');
      const recipientBindingId = createHash('sha256').update('fixture-wallet:' + identity.buyerId).digest('hex');
      try {
        const row = await ledger.create({
          buyerId: identity.buyerId, recipientBindingId, fixturePayerAddress: binding.payerAddress,
          idempotencyKey: 'fixture:bound-presale-pack',
          offerVersion: terms.offerVersion, paymentUnits: terms.paymentUnits, tokenUnits: terms.tokenUnits,
          paymentPolicyId: 'fixture:bound-ton', deliveryPolicyId: 'fixture:bound-webapp',
        });
        return result('fixture_order_created', row);
      } catch (error) {
        // On a concurrent distinct signed wallet proof the first order stays immutable.
        if (!["idempotency conflict", "pilot account already reserved"].includes(error?.message)) throw error;
        const after = await recover(identity);
        if (after.orderId) return after;
        throw error;
      }
    },
  };
}
