import { TPG_PRESALE_PILOT_TERMS as pilot } from './presalePilotTerms.mjs';
import { createHash } from 'node:crypto';
import { matchPresaleEvidence } from './presaleEvidenceBinding.mjs';

const key = v => typeof v === 'string' && /^[a-zA-Z0-9:_-]{1,120}$/.test(v);
const scalarId = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const observationStates = ['awaiting_verified_payment', 'payment_observed_unverified','fixture_payment_matched_delivery_blocked'];
const payerWallet = v => typeof v === 'string' && /^0:[a-f0-9]{64}$/.test(v);
const amount = v => typeof v === 'string' && /^[1-9][0-9]{0,35}$/.test(v) && BigInt(v) < 2n ** 120n;
const digest = v => createHash('sha256').update(JSON.stringify(v)).digest('hex');
const options = { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' }, readPreference: 'primary' };
/** Isolated durable preparation ONLY. No signer, dispatcher or authoritative payment verifier.
 * Caller owns connection; never pass a production client/database. All outbox rows blocked.
 */
export async function openIsolatedPresaleOrders({ client, databaseName, purpose, pilotMode = false }) {
  if (purpose !== 'isolated-presale-preparation' || (typeof databaseName !== 'string' || !/^tpg_presale_isolated_[a-z0-9_]+$/.test(databaseName))) throw Error('isolated database required');
  if (typeof pilotMode !== 'boolean' ||
      (pilotMode !== /^tpg_presale_isolated_pilot_[a-z0-9_]+$/.test(databaseName))) {
    throw Error('pilot mode is explicit and requires a dedicated pilot database');
  }
  const hello = await client.db('admin').command({ hello: 1 });
  if (!hello.setName || !hello.logicalSessionTimeoutMinutes) throw Error('replica set with transactions required');
  const db = client.db(databaseName);
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map(x => x.name);
  const allowed = ['presale_meta','presale_orders','presale_outbox','presale_receipts','presale_fixture_wallets','presale_fixture_wallet_history','presale_fixture_pilot_reservations'];
  if (names.some(n => !allowed.includes(n))) throw Error('unrelated database refused');
  const meta = db.collection('presale_meta');
  const existing = await meta.findOne({ _id: 'scope' });
  if (names.length && (!existing || existing.purpose !== purpose || existing.version !== 1)) throw Error('unknown database scope');
  try {
    await meta.updateOne({ _id: 'scope' }, { $setOnInsert: { purpose, version: 1, pilotMode } },
      { upsert: true, writeConcern: { w: 'majority' } });
  } catch (error) { if (error.code !== 11000) throw error; }
  const scope = await meta.findOne({ _id: 'scope' });
  if (scope?.purpose !== purpose || scope.version !== 1 || (scope.pilotMode ?? false) !== pilotMode) {
    throw Error('pilot isolation scope mismatch');
  }
  const reservations = db.collection('presale_fixture_pilot_reservations');
  if (pilotMode) {
    try {
      await meta.updateOne({ _id: 'pilot_capacity' }, { $setOnInsert: { offerVersion: pilot.offerVersion, reserved: 0 } },
        { upsert: true, writeConcern: { w: 'majority' } });
    } catch (error) { if (error.code !== 11000) throw error; }
    await reservations.createIndex({ orderId: 1 }, { unique: true });
  }
  const orders=db.collection('presale_orders'), outbox=db.collection('presale_outbox'), receipts=db.collection('presale_receipts');
  const fixtureWallets = db.collection('presale_fixture_wallets');
  const fixtureHistory = db.collection('presale_fixture_wallet_history');
  await fixtureWallets.createIndex({ buyerId: 1 }, { unique: true });
  await fixtureHistory.createIndex({ orderId: 1 }, { unique: true });
  await orders.createIndex({ buyerId: 1, idempotencyKey: 1 }, { unique: true });
  await outbox.createIndex({ orderId: 1 }, { unique: true });
  await receipts.createIndex({ network: 1, receiptHash: 1 }, { unique: true });
  // Store the first unverified observation only. Existing duplicate data must
  // be reconciled manually; opening the sandbox must never discard receipts.
  await receipts.createIndex({ orderId: 1 }, { unique: true });
  async function transaction(fn) {
    const session=client.startSession();
    try { return await session.withTransaction(()=>fn(session), options); }
    finally { await session.endSession(); }
  }
  return {
    async create(input) {
      const fields=['buyerId','idempotencyKey','offerVersion','recipientBindingId','paymentPolicyId','deliveryPolicyId'];
      if(!input || typeof input !== 'object' || Array.isArray(input) || fields.some(k=>!key(input[k])) || !amount(input.paymentUnits) || !amount(input.tokenUnits)) throw Error('server-owned exact order required');
      const data=Object.fromEntries([...fields,'paymentUnits','tokenUnits'].map(k=>[k,input[k]]));
      if (pilotMode && (data.offerVersion !== pilot.offerVersion || data.paymentUnits !== pilot.paymentUnits ||
          data.tokenUnits !== pilot.tokenUnits)) throw Error('exact pilot pack terms required');
      if (Object.hasOwn(input, 'fixturePayerAddress')) {
        if (!pilotMode || !payerWallet(input.fixturePayerAddress) || !data.buyerId.startsWith('fixture:')) {
          throw Error('invalid fixture payer binding');
        }
        data.fixturePayerAddress = input.fixturePayerAddress;
      }
      const fingerprint=digest(data), id=digest([data.buyerId,data.idempotencyKey]);
      const create=()=>transaction(async session=>{
        const prior=await orders.findOne({_id:id},{session});
        if(prior){if(prior.fingerprint!==fingerprint)throw Error('idempotency conflict');return prior;}
        if (pilotMode) {
          if (await reservations.findOne({ _id: data.buyerId }, { session })) throw Error('pilot account already reserved');
          const cap = await meta.findOne({ _id: 'pilot_capacity', offerVersion: pilot.offerVersion }, { session });
          if (!cap || !Number.isSafeInteger(cap.reserved) || cap.reserved < 0) throw Error('pilot capacity state invalid');
          if (cap.reserved >= pilot.maximumPacks) throw Error('pilot sold out');
          const bumped = await meta.updateOne({ _id: cap._id, offerVersion: pilot.offerVersion, reserved: cap.reserved },
            { $inc: { reserved: 1 } }, { session });
          if (bumped.modifiedCount !== 1) throw Error('pilot capacity changed');
          await reservations.insertOne({ _id: data.buyerId, orderId: id, offerVersion: pilot.offerVersion }, { session });
        }
        const row={_id:id,...data,fingerprint,status:'awaiting_verified_payment',revision:0,createdAt:new Date()};
        await orders.insertOne(row,{session});
        await outbox.insertOne({_id:id,orderId:id,status:'blocked',reason:'payment-verifier-and-delivery-policy-not-enabled',createdAt:row.createdAt},{session});
        return row;
      });
      try{return await create();}catch(error){
        if(error.code!==11000)throw error;
        const prior=await orders.findOne({_id:id});
        if(!prior || prior.fingerprint!==fingerprint)throw Error('idempotency conflict');return prior;
      }
    },
    async recordObservation(orderId, observation) {
      // Store observation only. Even an injected finalized=true can never activate delivery.
      if(!scalarId(orderId) || observation?.network!=='mainnet' || !scalarId(observation.receiptHash) || !key(observation.provider))throw Error('invalid observation');
      return transaction(async session=>{
        const row=await orders.findOne({_id:orderId},{session});if(!row)throw Error('unknown order');
        if(!observationStates.includes(row.status) || !Number.isSafeInteger(row.revision) || row.revision < 0 || row.revision === Number.MAX_SAFE_INTEGER) throw Error('order state refuses observation');
        const blocked = await outbox.findOne({_id:orderId},{session});
        if(!blocked || blocked.orderId !== orderId || blocked.status !== 'blocked') throw Error('blocked outbox required');
        const receipt={network:'mainnet',receiptHash:observation.receiptHash};
        const prior=await receipts.findOne(receipt,{session});
        if(prior){if(prior.orderId!==orderId)throw Error('receipt assigned to another order');return row;}
        if (await receipts.findOne({orderId},{session})) throw Error('second observation requires review');
        await receipts.insertOne({...receipt,orderId,provider:observation.provider,trust:'unverified-observation-only',createdAt:new Date()},{session});
        const changed=await orders.findOneAndUpdate({_id:orderId,revision:row.revision,status:row.status},{$set:{status:'payment_observed_unverified'},$inc:{revision:1}},{session,returnDocument:'after',includeResultMetadata:true});
        if(!changed?.value) throw Error('order revision conflict');
        return changed.value;
      });
    },
    // A provider fixture can be matched here; it is still not an authoritative
    // observer. Preserve that distinction in the order and keep dispatch blocked.
    async reconcileFixtureEvidence(orderId,policy,evidence) {
      if (!scalarId(orderId) || !scalarId(evidence?.receiptHash)) throw Error('invalid fixture evidence');
      return transaction(async session=>{
        const order=await orders.findOne({_id:orderId},{session});
        const result=matchPresaleEvidence(order,policy,evidence);
        if(!result.matched)throw Error('payment evidence held: '+result.reason);
        const observed=await receipts.findOne({orderId,network:evidence.network,receiptHash:evidence.receiptHash,provider:evidence.provider},{session});
        if(!observed || observed.trust!=='unverified-observation-only')throw Error('matching recorded observation required');
        const blocked=await outbox.findOne({_id:orderId,orderId,status:'blocked'},{session});
        if(!blocked)throw Error('blocked outbox required');
        const evidenceKey=digest([evidence.provider,evidence.network,evidence.assetId,evidence.collectorId,
          evidence.payerBindingId,evidence.recipientBindingId,evidence.orderReference,evidence.receiptHash,
          evidence.paidUnits,evidence.confirmation,evidence.execution,evidence.blockTime,policy.id,policy.opensAt,policy.closesAt]);
        if(order.status==='fixture_payment_matched_delivery_blocked'){
          if(order.fixtureEvidenceKey!==evidenceKey)throw Error('fixture evidence conflict');
          return order;
        }
        if(order.status!=='payment_observed_unverified' || !Number.isSafeInteger(order.revision) ||
          order.revision<0 || order.revision===Number.MAX_SAFE_INTEGER)throw Error('order state refuses reconciliation');
        const change=await orders.findOneAndUpdate({_id:orderId,revision:order.revision,status:order.status},
          {$set:{status:'fixture_payment_matched_delivery_blocked',fixtureEvidenceKey:evidenceKey},$inc:{revision:1}},
          {session,returnDocument:'after',includeResultMetadata:true});
        if(!change?.value)throw Error('order revision conflict');
        return change.value;
      });
    },
    async get(id){if(!scalarId(id))throw Error('invalid order id');return orders.findOne({_id:id});},
    async findBoundPilotOrder(buyerId) {
      if (!pilotMode || typeof buyerId !== 'string' || !/^fixture:[a-z0-9-]{1,48}$/.test(buyerId)) return null;
      const reservation = await reservations.findOne({ _id: buyerId });
      if (!scalarId(reservation?.orderId)) return null;
      return orders.findOne({ _id: reservation.orderId, buyerId, fixturePayerAddress: /^0:[a-f0-9]{64}$/ });
    },
    async getOutbox(id){if(!scalarId(id))throw Error('invalid order id');return outbox.findOne({_id:id});},
    // This deliberately does not call the WebApp wallet writer. All balances
    // and receipts are synthetic and remain in the disposable database.
    async rehearseWebAppCredit(orderId, policy) {
      if (!scalarId(orderId) || policy?.purpose !== 'isolated-webapp-tpg-credit-rehearsal' ||
          !key(policy.id)) throw Error('fixture wallet rehearsal policy required');
      const attempt = () => transaction(async session => {
        const order = await orders.findOne({ _id: orderId }, { session });
        if (!order || order.status !== 'fixture_payment_matched_delivery_blocked' ||
            !scalarId(order.fixtureEvidenceKey) || !key(order.buyerId) || !amount(order.tokenUnits) ||
            order.deliveryPolicyId !== policy.id) throw Error('matched fixture order and policy required');
        const blocked = await outbox.findOne({ _id: orderId, orderId, status: 'blocked' }, { session });
        if (!blocked) throw Error('production delivery may not be enabled');
        const prior = await fixtureHistory.findOne({ orderId }, { session });
        if (prior) {
          if (prior.buyerId !== order.buyerId || prior.units !== order.tokenUnits ||
              prior.evidenceKey !== order.fixtureEvidenceKey) throw Error('fixture receipt conflict');
          return prior;
        }
        const wallet = await fixtureWallets.findOne({ _id: order.buyerId }, { session });
        if (wallet && (wallet.buyerId !== order.buyerId || !amount(wallet.balanceUnits))) {
          throw Error('invalid fixture wallet balance');
        }
        const balanceUnits = (BigInt(wallet?.balanceUnits ?? '0') + BigInt(order.tokenUnits)).toString();
        if (!amount(balanceUnits)) throw Error('fixture wallet limit exceeded');
        if (wallet) {
          const write = await fixtureWallets.updateOne({ _id: order.buyerId, balanceUnits: wallet.balanceUnits },
            { $set: { balanceUnits } }, { session });
          if (write.modifiedCount !== 1) throw Error('fixture wallet changed');
        } else {
          await fixtureWallets.insertOne({ _id: order.buyerId, buyerId: order.buyerId, balanceUnits }, { session });
        }
        const entry = { _id: orderId, orderId, buyerId: order.buyerId, kind: 'fixture_webapp_tpg_credit',
          units: order.tokenUnits, balanceUnits, evidenceKey: order.fixtureEvidenceKey };
        await fixtureHistory.insertOne(entry, { session });
        return entry;
      });
      // A racing first credit can collide with the wallet's unique key.
      try { return await attempt(); }
      catch (error) { if (error.code !== 11000) throw error; return attempt(); }
    },
    async claimForDelivery(){throw Error('delivery-disabled-no-approved-token-or-verifier');}
  };
}
