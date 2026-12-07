import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { isAbsolute } from 'node:path';
import { claimWelcomeBonus, readWelcomeBonusStatus } from '../bot/services/welcomeBonus.js';

test('the last 5,000 TPG can pay the base milestone, and concurrent claims never exceed the cap',
  { timeout: 120_000 }, async () => {
    const binary = process.env.TPG_WELCOME_TEST_MONGOD;
    const packages = process.env.TPG_WELCOME_TEST_MONGO_MEMORY;
    assert.ok(binary && isAbsolute(binary) && packages && isAbsolute(packages),
      'set explicit local MongoDB paths');
    process.env.MONGOMS_RUNTIME_DOWNLOAD = 'false';
    process.env.MONGOMS_SYSTEM_BINARY = binary;
    process.env.MONGOMS_VERSION = '7.0.14';
    const require = createRequire(packages);
    const { MongoMemoryReplSet } = require('mongodb-memory-server');
    const { MongoClient } = require('mongodb');
    const repl = await MongoMemoryReplSet.create({
      binary: { version:'7.0.14', systemBinary:binary },
      instanceOpts: [{ args:['--nounixsocket'] }],
      replSet: { count:1, ip:'127.0.0.1', storageEngine:'wiredTiger' }
    });
    let client;
    try {
      const uri = repl.getUri();
      assert.equal(new URL(uri).hostname,'127.0.0.1');
      client = await MongoClient.connect(uri);
      const version = await client.db('admin').command({buildInfo:1});
      assert.equal(version.version,'7.0.14');
      const db = client.db('welcome_bonus_final_pack_fixture');
      const users = db.collection('users');
      const campaigns = db.collection('welcome_bonus_campaigns');
      const proofs = db.collection('welcome_bonus_eligibility');
      const receipts = db.collection('welcome_bonus_receipts');
      const now = new Date();
      const at = offset => new Date(now.getTime() + offset);
      const makeCampaign = id => ({_id:id,state:'open',termsApproved:true,
        startsAt:at(-20_000),endsAt:at(20_000),claimEndsAt:at(30_000),
        includeExisting:true,cap:10_000,credited:5_000,joinAmount:5_000,inviteAmount:5_000});
      const proof = (campaignId, accountId, joinedAt, extra={}) => ({
        _id:createHash('sha256').update(JSON.stringify([campaignId,accountId])).digest('hex'),
        campaignId,accountId,signedJoin:true,joinedAt,ledgerResolved:true,
        joinPreviouslyCredited:false,invitePreviouslyCredited:false,...extra
      });
      const grant = (campaignId,telegramId) => claimWelcomeBonus({
        client,db,campaignId,selector:{telegramId},now
      });
      const user = (accountId,telegramId) => ({accountId,telegramId,balance:0,transactions:[]});
      await users.insertMany([user('one',1),user('friend',2),user('two',3),user('three',4)]);
      await campaigns.insertMany([makeCampaign('base-first'),makeCampaign('concurrent')]);
      await proofs.insertMany([
        proof('base-first','one',at(-21_000),{qualifyingFriendAccountId:'friend'}),
        proof('base-first','friend',at(-10_000),{verifiedAttribution:true,attributedInviterAccountId:'one'}),
        proof('concurrent','two',at(-9_000)),
        proof('concurrent','three',at(-8_000))
      ]);
      assert.equal((await readWelcomeBonusStatus({db,campaignId:'base-first',now})).state,'open');
      assert.deepEqual(await grant('base-first',1),{status:'claimed',credited:5_000});
      assert.equal((await readWelcomeBonusStatus({db,campaignId:'base-first',now})).state,'closed');
      await assert.rejects(grant('base-first',1), { code:'welcome_bonus_not_available' });
      assert.equal((await users.findOne({telegramId:1})).balance,5_000);
      assert.equal((await users.findOne({telegramId:2})).balance,0);
      assert.deepEqual((await receipts.find({campaignId:'base-first'}).toArray()).map(r=>[r.kind,r.amount]),
        [['join',5_000]]);
      const race = await Promise.allSettled(Array.from({length:8},(_,i)=>grant('concurrent',3+i%2)));
      assert.equal(race.filter(r=>r.status==='fulfilled').reduce((n,r)=>n+r.value.credited,0),5_000);
      assert.ok(race.filter(r=>r.status==='rejected').every(r=>r.reason.code==='welcome_bonus_not_available'));
      assert.equal((await campaigns.findOne({_id:'concurrent'})).credited,10_000);
      assert.equal(await receipts.countDocuments({campaignId:'concurrent'}),1);
      const competitors = await users.find({telegramId:{$in:[3,4]}}).toArray();
      assert.equal(competitors.reduce((n,u)=>n+u.balance,0),5_000);
      assert.equal(competitors.reduce((n,u)=>n+u.transactions.length,0),1);
    } finally {
      await client?.close();
      await repl.stop();
    }
  });
