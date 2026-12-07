// Staging-only quote boundary. Do not mount as an HTTP endpoint.
const id = value => typeof value === 'string' && /^[a-zA-Z0-9:_-]{1,120}$/.test(value);
const amount = value => typeof value === 'string' &&
  /^[1-9][0-9]{0,35}$/.test(value) && BigInt(value) < 2n ** 120n;
const time = value => Number.isSafeInteger(value) && value > 0;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);

/** Config and identity must come from trusted test code, never the request. */
export function createIsolatedPresaleCheckout({ ledger, fixtureConfig, now = Date.now } = {}) {
  if (!ledger || typeof ledger.create !== 'function' || typeof now !== 'function') {
    throw new Error('checkout adapter requires isolated ledger and clock');
  }
  const config = object(fixtureConfig) ? Object.freeze({ ...fixtureConfig }) : null;
  const configured = config?.purpose === 'isolated-presale-checkout' &&
    config.enabled === true && ['offerVersion', 'paymentPolicyId', 'deliveryPolicyId'].every(k => id(config[k])) &&
    amount(config.paymentUnits) && amount(config.tokenUnits) &&
    time(config.opensAt) && time(config.closesAt) && config.opensAt < config.closesAt;
  return async ({ signedFixtureIdentity, request } = {}) => {
    const at = now();
    if (!configured || !time(at) || at < config.opensAt || at >= config.closesAt) {
      return { status: 'closed', canPay: false, canDeliver: false };
    }
    if (signedFixtureIdentity?.purpose !== 'verified-isolated-presale-buyer' ||
        !id(signedFixtureIdentity.buyerId) || !id(signedFixtureIdentity.recipientBindingId)) {
      return { status: 'fixture_identity_required', canPay: false, canDeliver: false };
    }
    if (!object(request) || Reflect.ownKeys(request).length !== 1 ||
        !Object.hasOwn(request, 'idempotencyKey') || !id(request.idempotencyKey)) {
      return { status: 'invalid_request', canPay: false, canDeliver: false };
    }
    const row = await ledger.create({
      buyerId: signedFixtureIdentity.buyerId,
      recipientBindingId: signedFixtureIdentity.recipientBindingId,
      idempotencyKey: request.idempotencyKey,
      offerVersion: config.offerVersion,
      paymentPolicyId: config.paymentPolicyId,
      deliveryPolicyId: config.deliveryPolicyId,
      paymentUnits: config.paymentUnits,
      tokenUnits: config.tokenUnits,
    });
    return { status: 'fixture_order_created', orderId: row._id, canPay: false, canDeliver: false };
  };
}
