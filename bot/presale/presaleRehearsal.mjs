import { matchPresaleEvidence } from './presaleEvidenceBinding.mjs';

const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const tag = value => typeof value === 'string' && /^[a-zA-Z0-9:_-]{1,120}$/.test(value);
const address = value => typeof value === 'string' && /^0:[a-f0-9]{64}$/.test(value);
const receipt = status => ({ status, canPay: false, canDeliver: false });

/** Staging composition only. resolveBinding is server-owned and scoped to authenticated fixture orders.
 * Accepts a lookup hash, never a client assertion that a payment succeeded. No real wallet writer.
 */
export function createPresaleRehearsal({ enabled = false, ledger, observe, resolveBinding } = {}) {
  if (enabled !== true) return async () => receipt('closed');
  if (!['get','recordObservation','reconcileFixtureEvidence','rehearseWebAppCredit'].every(key =>
    typeof ledger?.[key] === 'function') || typeof observe !== 'function' || typeof resolveBinding !== 'function') {
    throw new Error('isolated settlement dependencies required');
  }
  return async function rehearse(identity, input) {
    if (identity?.kind !== 'authenticated-presale-fixture' || !tag(identity.buyerId) ||
        !input || Object.keys(input).sort().join(',') !== 'orderId,transactionHash' ||
        !hash(input.orderId) || !hash(input.transactionHash)) return receipt('invalid_request');
    const buyerId = identity.buyerId, { orderId, transactionHash } = input;
    const order = await ledger.get(orderId);
    if (!order || order.buyerId !== buyerId || order._id !== orderId) return receipt('order_unavailable');
    const binding = await resolveBinding({ orderId, buyerId });
    const { policy, payerAddress, recipientBindingId } = binding ?? {};
    if (!address(payerAddress) || (order.fixturePayerAddress != null && order.fixturePayerAddress !== payerAddress) ||
        recipientBindingId !== order.recipientBindingId ||
        policy?.purpose !== 'isolated-presale-evidence' || policy.id !== order.paymentPolicyId ||
        policy.offerVersion !== order.offerVersion || policy.provider !== 'toncenter-v3' ||
        policy.network !== 'mainnet' || policy.assetId !== 'native-ton' || !address(policy.collectorId) ||
        !tag(policy.payerBindingId) || !tag(policy.collectorId) ||
        !Number.isSafeInteger(policy.opensAt) || policy.opensAt <= 0 ||
        !Number.isSafeInteger(policy.closesAt) || policy.closesAt <= policy.opensAt) return receipt('binding_unavailable');
    const frozenPolicy = Object.freeze({ ...policy });
    const observed = await observe({ transactionHash, expected: {
      payerAddress, collectorAddress: frozenPolicy.collectorId, orderReference: orderId, paymentUnits: order.paymentUnits,
      opensAt: frozenPolicy.opensAt, closesAt: frozenPolicy.closesAt,
    } });
    if (observed?.status !== 'provider_matched' ||
        observed.trust !== 'toncenter-indexer-not-trustless-proof' || observed.receiptHash !== transactionHash ||
        !Number.isSafeInteger(observed.masterchainSeqno) || observed.masterchainSeqno <= 0) return receipt('payment_unverified');
    const evidence = { provider: observed.provider, network: observed.network, assetId: 'native-ton',
      collectorId: frozenPolicy.collectorId, payerBindingId: frozenPolicy.payerBindingId, recipientBindingId,
      orderReference: observed.orderReference, receiptHash: observed.receiptHash,
      paidUnits: observed.paidUnits, blockTime: observed.blockTime, confirmation: 'finalized', execution: 'succeeded' };
    if (!matchPresaleEvidence(order, frozenPolicy, evidence).matched) return receipt('payment_unverified');
    await ledger.recordObservation(orderId, evidence);
    await ledger.reconcileFixtureEvidence(orderId, frozenPolicy, evidence);
    const entry = await ledger.rehearseWebAppCredit(orderId, { purpose: 'isolated-webapp-tpg-credit-rehearsal',
      id: order.deliveryPolicyId });
    return { ...receipt('fixture_credited'), units: entry.units };
  };
}
