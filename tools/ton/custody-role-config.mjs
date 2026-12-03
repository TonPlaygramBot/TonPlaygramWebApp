import { Address } from '@ton/core';

// Private configuration review only. No chain/network access and no runtime activation.
const REVIEW_PURPOSE = 'review-only';
const TON_NETWORK = 'ton-mainnet';
const MAX_JETTON_UNITS = (1n << 120n) - 1n;
const own = (value, key) => Object.hasOwn(value, key);
const fail = (path, message) => { throw new Error(`${path}: ${message}`); };

function object(value, path, required, optional = []) {
  if (!value || (Object.getPrototypeOf(value) !== Object.prototype &&
      Object.getPrototypeOf(value) !== null)) fail(path, 'expected an object');
  const descriptors = Object.getOwnPropertyDescriptors(value);
  const allowed = new Set([...required, ...optional]);
  for (const key of Reflect.ownKeys(descriptors)) {
    if (!allowed.has(key) || !own(descriptors[key], 'value')) fail(path, 'unexpected field');
  }
  for (const key of required) if (!own(descriptors, key)) fail(path, `missing ${key}`);
  return Object.fromEntries(Object.entries(descriptors).map(([key, d]) => [key, d.value]));
}

function canonicalAddress(value, path) {
  let address;
  try {
    if (typeof value !== 'string') throw Error();
    if (/^0:[a-f0-9]{64}$/i.test(value)) {
      address = Address.parseRaw(value);
    } else if (Address.isFriendly(value)) {
      const decoded = Address.parseFriendly(value);
      if (decoded.isTestOnly) throw Error();
      address = decoded.address;
    }
  } catch {
    // Do not echo the original value, which might have been pasted accidentally.
  }
  if (!address || address.workChain !== 0 || address.hash.every(byte => byte === 0)) {
    fail(path, 'expected a nonzero TON workchain-0 address without a test-only tag');
  }
  return address.toRawString();
}

function exactUnits(value, path) {
  if (typeof value !== 'string' || !/^[1-9][0-9]{0,36}$/.test(value) ||
      BigInt(value) > MAX_JETTON_UNITS) {
    fail(path, 'expected positive integer base units within TON Jetton amount bounds');
  }
  return value;
}

function safeInteger(value, path) {
  if (!Number.isSafeInteger(value) || value <= 0) fail(path, 'expected a positive safe integer');
  return value;
}

function capLimits(value, path) {
  const checks = object(value, path, ['maxPerOperationUnits', 'maxPerWindowUnits', 'windowSeconds']);
  const maxPerOperationUnits = exactUnits(checks.maxPerOperationUnits, `${path}.maxPerOperationUnits`);
  const maxPerWindowUnits = exactUnits(checks.maxPerWindowUnits, `${path}.maxPerWindowUnits`);
  if (BigInt(maxPerOperationUnits) > BigInt(maxPerWindowUnits)) {
    fail(path, 'operation limit must not exceed window limit');
  }
  return Object.freeze({
    maxPerOperationUnits, maxPerWindowUnits,
    windowSeconds: safeInteger(checks.windowSeconds, `${path}.windowSeconds`)
  });
}

function boundedWallet(config, path) {
  const role = object(config, path, ['address', 'caps']);
  return Object.freeze({
    address: canonicalAddress(role.address, `${path}.address`),
    caps: capLimits(role.caps, `${path}.caps`)
  });
}

function rewardsWallet(config, path) {
  const role = object(config, path, ['address', 'maxFundingUnits', 'budgets']);
  const maxFundingUnits = exactUnits(role.maxFundingUnits, `${path}.maxFundingUnits`);
  const budgets = object(role.budgets, `${path}.budgets`, ['tasksEarn', 'campaignAirdrop']);
  const results = {};
  for (const [name, budget] of Object.entries(budgets)) {
    const at = `${path}.budgets.${name}`;
    const fields = object(budget, at, ['allocationUnits', 'caps']);
    const allocationUnits = exactUnits(fields.allocationUnits, `${at}.allocationUnits`);
    const caps = capLimits(fields.caps, `${at}.caps`);
    if (BigInt(caps.maxPerWindowUnits) > BigInt(allocationUnits)) {
      fail(at, 'window limit must not exceed this program allocation');
    }
    results[name] = Object.freeze({ allocationUnits, caps });
  }
  const total = BigInt(results.tasksEarn.allocationUnits) + BigInt(results.campaignAirdrop.allocationUnits);
  if (total > BigInt(maxFundingUnits)) fail(path, 'program allocations exceed wallet funding limit');
  return Object.freeze({
    address: canonicalAddress(role.address, `${path}.address`),
    maxFundingUnits, budgets: Object.freeze(results), spendingEnabled: false
  });
}

function devWallet(config, path) {
  const role = object(config, path, ['address', 'allocationUnits']);
  return Object.freeze({
    address: canonicalAddress(role.address, `${path}.address`),
    allocationUnits: exactUnits(role.allocationUnits, `${path}.allocationUnits`),
    spendingEnabled: false
  });
}

export function reviewTonCustodyRoles(input) {
  const root = object(input, 'config', [
    'schemaVersion', 'purpose', 'network', 'tokenMaster', 'treasury', 'presaleReceipt',
    'presaleFulfillment'
  ], ['gameDeposit', 'playerPayout', 'airdrop', 'dev', 'retiredAddresses']);
  if (root.schemaVersion !== 1 || root.purpose !== REVIEW_PURPOSE || root.network !== TON_NETWORK) {
    fail('config', 'requires version 1, review-only and ton-mainnet');
  }
  const master = canonicalAddress(root.tokenMaster, 'config.tokenMaster');
  const treasuryInput = object(root.treasury, 'config.treasury', ['address', 'custody', 'threshold', 'ownerCount']);
  if (treasuryInput.custody !== 'offline-multisig') fail('config.treasury.custody', 'requires offline-multisig policy');
  const threshold = safeInteger(treasuryInput.threshold, 'config.treasury.threshold');
  const ownerCount = safeInteger(treasuryInput.ownerCount, 'config.treasury.ownerCount');
  if (threshold < 2 || threshold > ownerCount) fail('config.treasury.threshold', 'requires at least two approvals and may not exceed owners');
  const receipt = object(root.presaleReceipt, 'config.presaleReceipt', ['address']);
  const gameDeposit = own(root, 'gameDeposit')
    ? object(root.gameDeposit, 'config.gameDeposit', ['address'])
    : null;
  const roles = {
    treasury: Object.freeze({
      address: canonicalAddress(treasuryInput.address, 'config.treasury.address'),
      custody: 'offline-multisig',
      threshold,
      ownerCount
    }),
    presaleReceipt: Object.freeze({ address: canonicalAddress(receipt.address, 'config.presaleReceipt.address') }),
    presaleFulfillment: boundedWallet(root.presaleFulfillment, 'config.presaleFulfillment'),
    gameDeposit: gameDeposit
      ? Object.freeze({ address: canonicalAddress(gameDeposit.address, 'config.gameDeposit.address') })
      : null,
    playerPayout: own(root, 'playerPayout') ? boundedWallet(root.playerPayout, 'config.playerPayout') : null,
    airdrop: own(root, 'airdrop') ? rewardsWallet(root.airdrop, 'config.airdrop') : null,
    dev: own(root, 'dev') ? devWallet(root.dev, 'config.dev') : null
  };

  const seen = new Map([[master, 'tokenMaster']]);
  for (const [name, role] of Object.entries(roles)) {
    if (!role) continue;
    const prior = seen.get(role.address);
    if (prior) fail(`config.${name}.address`, `duplicates ${prior}; roles must use distinct TON accounts`);
    seen.set(role.address, name);
  }
  const retired = own(root, 'retiredAddresses') ? root.retiredAddresses : [];
  if (!Array.isArray(retired) || retired.length > 100) fail('config.retiredAddresses', 'expected an array of at most 100 retired addresses');
  for (let i = 0; i < retired.length; i++) {
    const previous = canonicalAddress(retired[i], `config.retiredAddresses[${i}]`);
    if (seen.has(previous)) fail(`config.retiredAddresses[${i}]`, `matches active role ${seen.get(previous)}`);
  }

  // One read-only view and exactly one app-level token master. No address here
  // proves wallet ownership, network deployment, actual multisig or active caps.
  return Object.freeze({
    schemaVersion: 1,
    purpose: REVIEW_PURPOSE,
    network: TON_NETWORK,
    tokenMaster: master,
    roles: Object.freeze(roles),
    paymentsEnabled: false,
    deliveryEnabled: false
  });
}

/** Validate public signer selection only; does not create or inspect a wallet. */
export function reviewTreasurySigners(input) {
  const cfg = object(input, 'treasurySetup', ['schemaVersion', 'purpose', 'network', 'threshold', 'signers']);
  if (cfg.schemaVersion !== 1 || cfg.purpose !== REVIEW_PURPOSE || cfg.network !== TON_NETWORK) {
    fail('treasurySetup', 'requires version 1, review-only and ton-mainnet');
  }
  if (cfg.threshold !== 2 || !Array.isArray(cfg.signers) || cfg.signers.length !== 3) {
    fail('treasurySetup', 'requires exactly three signers and two approvals');
  }
  const slots = Object.getOwnPropertyDescriptors(cfg.signers);
  if (Reflect.ownKeys(slots).length !== 4) fail('treasurySetup.signers', 'unexpected signer field');
  const ordered = ['0','1','2'].map(i => {
    const d = slots[i];
    if (!d || !own(d, 'value')) fail('treasurySetup.signers', 'expected three plain addresses');
    return canonicalAddress(d.value, 'treasurySetup.signers[' + i + ']');
  });
  if (new Set(ordered).size !== 3) fail('treasurySetup.signers', 'duplicate TON accounts');
  return Object.freeze({
    schemaVersion: 1, purpose: REVIEW_PURPOSE, network: TON_NETWORK,
    threshold: 2, signers: Object.freeze(ordered),
    deploymentEnabled: false, mintEnabled: false, spendingEnabled: false
  });
}
