import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { constants } from 'node:fs';
import { access, mkdtemp, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { openIsolatedPresaleOrders as open } from '../bot/presale/isolatedMongoOrders.mjs';

test('concurrent creation and graceful real mongod restart preserve one unverified receipt and blocked outbox', { timeout: 180_000 }, async () => {
  // Explicitly opt in to a supported disposable local environment. No external
  // URI, network downloads, verifier, signer, credentials, or payment service.
  const executable = process.env.TPG_MONGOD_RESTART_TEST_BIN;
  assert.ok(executable && isAbsolute(executable), 'Set TPG_MONGOD_RESTART_TEST_BIN to an absolute path for official local mongod 7.0.14');
  assert.notEqual(process.platform, 'win32', 'This test requires Unix child-process exit semantics');
  const binary = await realpath(executable);
  await access(binary, constants.X_OK);
  process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
  process.env.MONGOMS_SYSTEM_BINARY = binary;
  process.env.MONGOMS_SYSTEM_BINARY_VERSION_CHECK = 'true';
  process.env.MONGOMS_VERSION = '7.0.14';
  const { MongoMemoryReplSet } = await import('mongodb-memory-server');
  const { MongoClient } = await import('mongodb');
  const suffix = randomBytes(8).toString('hex');
  const databaseName = 'tpg_presale_isolated_restart_' + suffix;
  const setName = 'tpg_fixture_' + suffix;
  const dir = await mkdtemp(join(await realpath(tmpdir()), 'tpg-presale-restart-'));
  const repl = new MongoMemoryReplSet({
    binary: { version: '7.0.14', systemBinary: binary },
    instanceOpts: [{ dbPath: dir, args: ['--nounixsocket'] }],
    replSet: { count: 1, name: setName, ip: '127.0.0.1', storageEngine: 'wiredTiger' }
  });
  let client;
  const params = () => ({ client, databaseName, purpose: 'isolated-presale-preparation' });
  async function connectToChild() {
    const uri = repl.getUri();
    const address = new URL(uri);
    assert.equal(address.hostname, '127.0.0.1');
    assert.equal(address.searchParams.get('replicaSet'), setName);
    client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 10_000 });
    const admin = client.db('admin');
    const opts = (await admin.command({ getCmdLineOpts: 1 })).parsed;
    assert.equal(opts.storage.dbPath, dir);
    const status = await admin.command({ serverStatus: 1 });
    const child = repl.servers[0].instanceInfo.instance.mongodProcess;
    assert.equal(Number(status.pid), child.pid);
    assert.equal(status.version, '7.0.14');
    assert.equal(status.storageEngine.name, 'wiredTiger');
    return child;
  }

  const input = {
    buyerId: 'fixture:buyer', idempotencyKey: 'fixture:one', offerVersion: 'fixture:offer',
    recipientBindingId: 'fixture:unverified', paymentPolicyId: 'fixture:disabled',
    deliveryPolicyId: 'fixture:disabled', paymentUnits: '100', tokenUnits: '250'
  };
  const observation = { network: 'mainnet', receiptHash: 'f'.repeat(64), provider: 'fixture:synthetic' };
  try {
    await repl.start();
    const oldChild = await connectToChild();
    const repo = await open(params());
    const rows = await Promise.all(Array.from({ length: 8 }, () => repo.create(input)));
    const [one] = rows;
    assert.equal(new Set(rows.map((row) => row._id)).size, 1);
    assert.equal(await client.db(databaseName).collection('presale_outbox').countDocuments(), 1);
    const two = await repo.create({ ...input, idempotencyKey: 'fixture:two' });
    const parallel = await open(params());
    const distinct = { ...observation, receiptHash: 'e'.repeat(64) };
    const results = await Promise.allSettled([
      repo.recordObservation(one._id, { ...observation, finalized: true, verified: true, delivered: true }),
      parallel.recordObservation(one._id, distinct)
    ]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    assert.match(results.find(x=>x.status==='rejected').reason.message,/second observation requires review/);
    const winner = results[0].status==='fulfilled' ? observation : distinct;
    const loser = winner===observation ? distinct : observation;
    const observed = results.find(x=>x.status==='fulfilled').value;
    assert.equal(observed.revision, 1);
    assert.equal(observed.status, 'payment_observed_unverified');
    const blocked = await repo.getOutbox(one._id);
    assert.equal(blocked.status, 'blocked');

    await client.close();
    client = undefined;
    assert.equal(await repl.stop({ doCleanup: false }), true);
    assert.equal(oldChild.exitCode, 0, 'previous mongod must have exited cleanly');
    assert.equal(oldChild.signalCode, null, 'a killed mongod is not a verified graceful stop');
    await access(join(dir, 'WiredTiger.wt'));

    await repl.start();
    const newChild = await connectToChild();
    assert.notEqual(newChild.pid, oldChild.pid, 'a client reconnect is not a process restart');
    const reopened = await open(params());
    assert.deepEqual(await reopened.get(one._id), observed);
    assert.deepEqual(await reopened.getOutbox(one._id), blocked);
    const db = client.db(databaseName);
    const receiptsCollection = db.collection('presale_receipts');
    const persistedReceipt = await receiptsCollection.findOne({
      network: winner.network,
      receiptHash: winner.receiptHash
    });
    assert.equal(persistedReceipt?.orderId, one._id, 'original receipt must exist before replay');
    assert.equal(persistedReceipt?.trust, 'unverified-observation-only');
    assert.equal(await receiptsCollection.countDocuments(), 1);
    assert.deepEqual(await reopened.create(input), observed);
    assert.deepEqual(await reopened.recordObservation(one._id, winner), observed);
    await assert.rejects(reopened.create({ ...input, tokenUnits: '251' }), /idempotency conflict/);
    await assert.rejects(reopened.recordObservation(two._id, winner), /receipt assigned to another order/);
    await assert.rejects(reopened.recordObservation(one._id, loser), /second observation requires review/);
    assert.equal((await reopened.get(two._id)).revision, 0);
    const receipts = await receiptsCollection.find().toArray();
    assert.equal(receipts.length, 1);
    assert.deepEqual(receipts[0], persistedReceipt, 'replay must retain the original receipt row');
    assert.equal(receipts[0].trust, 'unverified-observation-only');
    assert.equal(receipts[0].finalized, undefined);
    assert.equal(await db.collection('presale_orders').countDocuments(), 2);
    assert.equal(await db.collection('presale_outbox').countDocuments(), 2);
    assert.equal(await db.collection('presale_outbox').countDocuments({ status: 'blocked' }), 2);
    assert.deepEqual(await reopened.getOutbox(one._id), blocked);
    const policy={id:input.paymentPolicyId,purpose:'isolated-presale-evidence', offerVersion:input.offerVersion, provider:winner.provider,
      network:winner.network, assetId:'asset',collectorId:'collector',payerBindingId:'payer',opensAt:100,closesAt:200};
    const proof={...winner,orderReference:one._id,recipientBindingId:input.recipientBindingId,assetId:'asset',collectorId:'collector',
      payerBindingId:'payer',paidUnits:input.paymentUnits,confirmation:'finalized',execution:'succeeded',blockTime:125};
    await assert.rejects(reopened.reconcileFixtureEvidence(one._id,policy,{...proof,paidUnits:'99'}),/wrong_payment/);
    await assert.rejects(reopened.reconcileFixtureEvidence(one._id,policy,{...proof,receiptHash:'c'.repeat(64)}),/recorded observation required/);
    const reconciled=await Promise.all([reopened.reconcileFixtureEvidence(one._id,policy,proof),reopened.reconcileFixtureEvidence(one._id,policy,proof)]);
    assert.deepEqual(reconciled[0],reconciled[1]);
    assert.equal(reconciled[0].status,'fixture_payment_matched_delivery_blocked');
    assert.equal(reconciled[0].revision,2);
    assert.deepEqual(await reopened.recordObservation(one._id,winner),reconciled[0]);
    assert.deepEqual(await reopened.getOutbox(one._id),blocked);
    await assert.rejects(reopened.reconcileFixtureEvidence(one._id,policy,{...proof,blockTime:126}),/fixture evidence conflict/);
    const deliveryPolicy = { purpose: 'isolated-webapp-tpg-credit-rehearsal', id: input.deliveryPolicyId };
    await assert.rejects(reopened.rehearseWebAppCredit(two._id, deliveryPolicy), /matched fixture order/);
    await assert.rejects(reopened.rehearseWebAppCredit(one._id, {...deliveryPolicy, id:'unbound'}), /matched fixture order/);
    const payouts = await Promise.all(Array.from({ length: 8 }, () => reopened.rehearseWebAppCredit(one._id, deliveryPolicy)));
    assert.ok(payouts.every(entry => entry._id === one._id && entry.units === '250' && entry.balanceUnits === '250'));
    assert.equal(await db.collection('presale_fixture_wallet_history').countDocuments(), 1);
    assert.equal((await db.collection('presale_fixture_wallets').findOne({ _id: input.buyerId })).balanceUnits, '250');
    assert.equal((await reopened.getOutbox(one._id)).status, 'blocked');
    await assert.rejects(reopened.claimForDelivery(), /delivery-disabled/);
  } finally {
    try {
      await client?.close();
    } finally {
      await repl.stop({ doCleanup: false });
      await rm(dir, { recursive: true, force: true });
    }
  }
});

