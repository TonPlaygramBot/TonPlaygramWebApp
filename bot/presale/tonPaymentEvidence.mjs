// Presale draft only. Inputs are canonical internal values, not HTTP requests or
// raw provider payloads. No network, credentials, settlement, or outbox writes.
const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const address = value => typeof value === 'string' && /^0:[0-9a-f]{64}$/.test(value);
const uint = (value, maxDigits) => typeof value === 'string' &&
  new RegExp(`^[1-9][0-9]{0,${maxDigits - 1}}$`).test(value);
const clock = value => Number.isSafeInteger(value) && value > 0;
const provider = value => typeof value === 'string' && /^[a-z0-9-]{1,50}$/.test(value);
const identity = ['transactionHash','inboundMessageHash','receiverLt','observedAt'];

function deny(reason) { return { status: 'blocked', reason }; }

export function evaluateTonPaymentEvidence({ order, expectedReaders, observations } = {}) {
  // Must be sourced server-side from an authenticated, frozen order with a
  // payer-wallet ownership proof. This module does not establish that proof.
  if (!order || order.network !== 'ton-mainnet' || order.asset !== 'ton-native' ||
      !address(order.payer) || !address(order.receiver) || order.payer === order.receiver ||
      !hash(order.reference) || !uint(order.amountNano, 28) ||
      !clock(order.opensAt) || !clock(order.expiresAt) || order.expiresAt <= order.opensAt) {
    return deny('invalid-frozen-order');
  }
  // Distinct names are necessary, not proof of infrastructure independence.
  if (!Array.isArray(expectedReaders) || expectedReaders.length !== 2 ||
      !expectedReaders.every(provider) || new Set(expectedReaders).size !== 2 ||
      !Array.isArray(observations) || observations.length !== 2 ||
      new Set(observations.map(value => value?.reader)).size !== 2 ||
      !observations.every(value => expectedReaders.includes(value?.reader))) {
    return deny('two-configured-readers-required');
  }
  for (const evidence of observations) {
    if (evidence.network !== order.network || evidence.asset !== order.asset ||
        evidence.kind !== 'receiver-internal-transfer' || evidence.payer !== order.payer ||
        evidence.receiver !== order.receiver || evidence.reference !== order.reference ||
        evidence.amountNano !== order.amountNano ||
        !hash(evidence.transactionHash) || !hash(evidence.inboundMessageHash) ||
        !uint(evidence.receiverLt, 20) || !clock(evidence.observedAt)) {
      return deny('receipt-does-not-match-order');
    }
    if (evidence.observedAt < order.opensAt || evidence.observedAt >= order.expiresAt) {
      return deny('outside-order-window');
    }
    if (evidence.executed !== true || evidence.bounced !== false ||
        evidence.aborted !== false || evidence.masterchainFinal !== true) {
      return deny('success-and-finality-not-established');
    }
  }
  const [first, second] = observations;
  if (identity.some(key => first[key] !== second[key])) return deny('readers-disagree');
  // Keep this separate from the repository's blocked delivery state. Verify
  // provider provenance and atomically claim this receipt before settlement.
  return { status: 'matched-for-review', receipt: {
    network: order.network, receiver: order.receiver, transactionHash: first.transactionHash,
    inboundMessageHash: first.inboundMessageHash, receiverLt: first.receiverLt,
  } };
}
