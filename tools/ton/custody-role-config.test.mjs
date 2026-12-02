import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Address } from '@ton/core';
import { reviewTonCustodyRoles as review } from './custody-role-config.mjs';

// Non-designated deterministic dummy identities. No keys or chain actions.
const raw = n => `0:${n.toString(16).padStart(2, '0').repeat(32)}`;
const friendly = (n, options) => Address.parseRaw(raw(n)).toString(options);
const caps = (maxPerOperationUnits = '100', maxPerWindowUnits = '1100', windowSeconds = 3600) =>
  ({ maxPerOperationUnits, maxPerWindowUnits, windowSeconds });
const wallet = (n, limits = caps()) => ({ address: raw(n), caps: limits });
const rewards = (n, limits = caps()) => ({
  address: raw(n), maxFundingUnits: '12000', budgets: {
    tasksEarn: { allocationUnits: '6000', caps: limits },
    campaignAirdrop: { allocationUnits: '6000', caps: caps() }
  }
});
const input = () => ({
  schemaVersion: 1, purpose: 'review-only', network: 'ton-mainnet',
  tokenMaster: raw(10), treasury: {
    address: raw(20), custody: 'offline-multisig', threshold: 2, ownerCount: 3
  }, presaleReceipt: { address: raw(30) }, presaleFulfillment: wallet(40),
  retiredAddresses: [raw(90)]
});
const invalid = (mutate, error) => {
  const fixture = input();
  mutate(fixture);
  assert.throws(() => review(fixture), error);
};

test('one immutable admin review view, one master, optional roles absent by default', () => {
  const fixture = input();
  fixture.tokenMaster = friendly(10, { bounceable: false, urlSafe: false });
  const result = review(fixture);
  assert.equal(result.tokenMaster, raw(10));
  assert.equal(result.roles.treasury.custody, 'offline-multisig');
  assert.equal(result.roles.gameDeposit, null);
  assert.equal(result.roles.playerPayout, null);
  assert.equal(result.roles.airdrop, null);
  assert.equal(result.paymentsEnabled, false);
  assert.equal(result.deliveryEnabled, false);
  assert.ok(Object.isFrozen(result) && Object.isFrozen(result.roles.treasury));
  assert.throws(() => { result.roles.presaleFulfillment.caps.maxPerWindowUnits = '1'; }, TypeError);
  fixture.presaleFulfillment.caps.maxPerWindowUnits = '1';
  assert.equal(result.roles.presaleFulfillment.caps.maxPerWindowUnits, '1100');
  assert.equal(result.retiredAddresses, undefined);
});

test('both optional roles may be distinctly bounded and share only the master declaration', () => {
  const fixture = input();
  fixture.playerPayout = wallet(50, caps('11', '500', 120));
  fixture.airdrop = rewards(60, caps('9', '5000', 180));
  const result = review(fixture);
  assert.equal(result.roles.playerPayout.caps.maxPerOperationUnits, '11');
  assert.equal(result.roles.airdrop.budgets.tasksEarn.caps.maxPerOperationUnits, '9');
  assert.equal(result.roles.presaleFulfillment.caps.maxPerOperationUnits, '100');
  assert.ok(Object.values(result.roles).filter(Boolean).every(role => !Object.hasOwn(role, 'tokenMaster')));
});

test('rejects receipt, fulfillment, treasury and master wallet reuse across encoding variants', () => {
  invalid(x => { x.presaleFulfillment.address = friendly(30, { bounceable: false }); }, /duplicates presaleReceipt/);
  invalid(x => { x.presaleReceipt.address = raw(20); }, /duplicates treasury/);
  invalid(x => { x.treasury.address = raw(10).toUpperCase(); }, /duplicates tokenMaster/);
  invalid(x => { x.playerPayout = wallet(40); }, /duplicates presaleFulfillment/);
  invalid(x => { x.playerPayout = wallet(50); x.airdrop = { ...rewards(60), address: friendly(50) }; }, /duplicates playerPayout/);
});

test('canonical legacy comparisons prevent known retired TPC reuse in any role, including master', () => {
  invalid(x => { x.airdrop = { ...rewards(50), address: friendly(90) }; }, /matches active role airdrop/);
  invalid(x => { x.retiredAddresses = [friendly(10, { bounceable: false })]; }, /matches active role tokenMaster/);
});

test('rejects tag, bad checksum, malformed hex, zero address and wrong workchain', () => {
  for (const address of [friendly(40, { testOnly: true }),
    `${friendly(40).slice(0, 47)}${friendly(40).endsWith('A') ? 'B' : 'A'}`,
    raw(0), raw(40).replace('0:', '-1:'), `0:${'a'.repeat(63)}g`, `${raw(40)}:junk`]) {
    invalid(x => { x.presaleFulfillment.address = address; }, /workchain-0 address/);
  }
});

test('requires explicit offline multisig declaration and defensible threshold fields', () => {
  invalid(x => { x.treasury.custody = 'online'; }, /offline-multisig policy/);
  for (const value of [0, 1, '2', 4, 1.5]) {
    invalid(x => { x.treasury.threshold = value; }, /threshold/);
  }
  invalid(x => { x.treasury.ownerCount = Number.MAX_SAFE_INTEGER + 1; }, /ownerCount/);
});

test('cap math is exact above 2^53, bounded to Jetton units and never accepts a numeric float', () => {
  const fixture = input();
  const largest = ((1n << 120n) - 1n).toString();
  fixture.presaleFulfillment.caps = caps('9007199254740993', largest);
  assert.equal(review(fixture).roles.presaleFulfillment.caps.maxPerWindowUnits, largest);
  for (const value of [100, '0', '0001', '1.2', '1e3', '-1', (1n << 120n).toString()]) {
    invalid(x => { x.presaleFulfillment.caps.maxPerOperationUnits = value; }, /positive integer base units/);
  }
  invalid(x => { x.presaleFulfillment.caps = caps('9007199254740993', '9007199254740992'); }, /operation limit must not exceed/);
  invalid(x => { x.presaleFulfillment.caps.windowSeconds = 0; }, /windowSeconds/);
  invalid(x => { x.airdrop = { address: raw(60) }; }, /missing maxFundingUnits/);
});

test('never accepts runtime enabling flags, per-role token masters, or credential-shaped extras', () => {
  for (const f of [
    x => { x.deliveryEnabled = true; },
    x => { x.presaleReceipt.tokenMaster = raw(80); },
    x => { x.treasury.seedPhrase = 'UNSAFE_SENTINEL'; },
    x => { x.presaleFulfillment.caps.bypass = true; }
  ]) invalid(f, /config(?:\.[a-z]+)*: unexpected field/i);
  invalid(x => { x.purpose = 'live'; }, /review-only/);
  invalid(x => { x.network = 'ton-testnet'; }, /ton-mainnet/);
  invalid(x => { x.playerPayout = null; }, /expected an object/);
});

test('actual CLI accepts only a valid file, refuses incomplete example and duplicate decoded JSON keys', async () => {
  const cli = fileURLToPath(new URL('./review-custody-roles.mjs', import.meta.url));
  const dir = await mkdtemp(join(tmpdir(), 'tpg-role-review-'));
  try {
    const file = join(dir, 'roles.json');
    const run = path => spawnSync(process.execPath, [cli, path], { encoding: 'utf8', timeout: 5000, env: {} });
    await writeFile(file, JSON.stringify(input()));
    let result = run(file);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(result.stdout), review(input()));
    result = run(fileURLToPath(new URL('./custody-role-config.example.json', import.meta.url)));
    assert.equal(result.status, 1);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /config.tokenMaster/);
    await writeFile(file, JSON.stringify(input()).replace('"tokenMaster":', '"token\\u004daster":"UNSAFE_SENTINEL","tokenMaster":'));
    result = run(file);
    assert.equal(result.status, 1, result.stderr);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /duplicate JSON fields/);
    assert.doesNotMatch(result.stderr, /UNSAFE_SENTINEL/);
    await writeFile(file, '{"secret":"UNSAFE_SENTINEL",');
    result = run(file);
    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stderr, /UNSAFE_SENTINEL/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('game deposit collection is independently optional and may not alias any custody account', () => {
  const fixture = input();
  fixture.gameDeposit = { address: friendly(70, {bounceable:false}) };
  fixture.playerPayout = wallet(50);
  fixture.airdrop = rewards(60);
  assert.equal(review(fixture).roles.gameDeposit.address, raw(70));
  for (const n of [10, 20, 30, 40, 50, 60, 90]) {
    assert.throws(() => review({ ...fixture, gameDeposit:{address:friendly(n)} }), /duplicates|matches active role/);
  }
  assert.throws(() => review({ ...fixture, gameDeposit:{address:raw(70),caps:caps()} }), /unexpected field/);
});

test('tasks and campaign share one rewards wallet but have separate exact budgets', () => {
  const x = input();
  x.airdrop = rewards(60);
  x.dev = { address: raw(71), allocationUnits: '9007199254740993' };
  const out = review(x);
  assert.equal(out.roles.dev.allocationUnits, '9007199254740993');
  assert.equal(out.roles.airdrop.budgets.campaignAirdrop.allocationUnits, '6000');
  assert.equal(out.roles.dev.spendingEnabled, false);
  assert.equal(out.roles.airdrop.spendingEnabled, false);
  assert.throws(() => { out.roles.airdrop.budgets.tasksEarn.allocationUnits = '5'; }, TypeError);
  x.airdrop.budgets.tasksEarn.allocationUnits = '6001';
  assert.throws(() => review(x), /program allocations exceed/);
  x.airdrop.budgets.tasksEarn.allocationUnits = '1000';
  assert.throws(() => review(x), /window limit must not exceed/);
});

test('Dev cannot alias the rewards, retirement, presale or treasury address or gain authority', () => {
  for (const key of [20,30,40,60,90]) {
    invalid(x => {
      x.airdrop = rewards(60);
      x.dev = { address: friendly(key, {bounceable:false}), allocationUnits:'900' };
    }, /duplicates|matches active role/);
  }
  invalid(x => { x.dev = { address: raw(71), allocationUnits:'900', spendingEnabled:true }; }, /unexpected field/);
  invalid(x => { x.dev = { address: raw(71), allocationUnits:900 }; }, /positive integer base units/);
});
