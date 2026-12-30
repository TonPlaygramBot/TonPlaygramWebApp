// Normalize provider data upstream. This module does not verify a blockchain
// proof, authorize a payment, or release tokens. All comparisons are exact.
const id = v => typeof v === 'string' && /^[a-zA-Z0-9:_-]{1,120}$/.test(v);
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const units = v => typeof v === 'string' && /^[1-9][0-9]{0,35}$/.test(v) && BigInt(v) < 2n**120n;
const epoch = v=>Number.isSafeInteger(v)&&v>0;
const verdict = reason => Object.freeze({matched:reason==='match',reason});
export function matchPresaleEvidence(order,policy,evidence) {
  if (!order || !policy || !evidence) return verdict('missing_input');
  if (!digest(order._id) || !id(order.paymentPolicyId) ||
      !units(order.paymentUnits) || !id(order.recipientBindingId) || !id(order.offerVersion)) return verdict('invalid_order');
  if (policy.purpose!=='isolated-presale-evidence' || order.paymentPolicyId!==policy.id ||
      order.offerVersion!==policy.offerVersion || !id(policy.provider) ||
      !id(policy.network) || !id(policy.assetId) || !id(policy.collectorId) || !id(policy.payerBindingId) ||
      !epoch(policy.opensAt) || !epoch(policy.closesAt) || policy.opensAt>=policy.closesAt) return verdict('invalid_policy');
  if (!digest(evidence.receiptHash) || !digest(evidence.orderReference) ||
      !epoch(evidence.blockTime) || !units(evidence.paidUnits)) return verdict('invalid_evidence');
  if (evidence.provider!==policy.provider || evidence.network!==policy.network ||
      evidence.assetId!==policy.assetId || evidence.collectorId!==policy.collectorId ||
      evidence.payerBindingId!==policy.payerBindingId ||
      evidence.recipientBindingId!==order.recipientBindingId ||
      evidence.orderReference!==order._id || evidence.paidUnits!==order.paymentUnits) return verdict('wrong_payment');
  if (evidence.blockTime<policy.opensAt || evidence.blockTime>=policy.closesAt) return verdict('outside_offer_window');
  if (evidence.confirmation!=='finalized' || evidence.execution!=='succeeded') return verdict('not_final_success');
  return verdict('match');
}
