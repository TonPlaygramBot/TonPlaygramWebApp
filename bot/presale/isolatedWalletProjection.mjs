import { TPG_PRESALE_PILOT_TERMS as terms } from './presalePilotTerms.mjs';

const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const fixtureAccount = v => typeof v === 'string' && /^fixture:[a-zA-Z0-9_-]{1,80}$/.test(v);
const onLoopback = v => v === '127.0.0.1' || v === 'localhost' || v === '::1';
const purpose = 'isolated-presale-user-schema-rehearsal';

/** Rehearse the existing WebApp Wallet document, using a different disposable DB.
 * Not an HTTP handler. Do not pass production clients, identities, or chain events.
 */
export function createIsolatedWalletProjection({ User, ledgerDb, scope } = {}) {
  const connection = User?.db;
  const source = ledgerDb?.databaseName;
  const walletName = connection?.name;
  const validSource = typeof source === 'string' && /^tpg_presale_isolated_pilot_[a-z0-9_]+$/.test(source);
  const validTarget = validSource && walletName === source.replace('tpg_presale_isolated_pilot_', 'tpg_presale_wallet_fixture_');
  if (scope !== purpose || !validTarget || !onLoopback(connection.host) ||
      ledgerDb.client !== connection.getClient()) throw new Error('disposable loopback Wallet fixture required');
  return async function project(orderId, accountId) {
    if (!digest(orderId) || !fixtureAccount(accountId)) throw new Error('invalid fixture order or account');
    const [order, proof, outbox, meta] = await Promise.all([
      ledgerDb.collection('presale_orders').findOne({_id:orderId}),
      ledgerDb.collection('presale_fixture_wallet_history').findOne({_id:orderId}),
      ledgerDb.collection('presale_outbox').findOne({_id:orderId}),
      ledgerDb.collection('presale_meta').findOne({_id:'scope'}),
    ]);
    if (meta?.purpose !== 'isolated-presale-preparation' || meta.pilotMode !== true ||
        order?.status !== 'fixture_payment_matched_delivery_blocked' || order.buyerId !== accountId ||
        order.offerVersion !== terms.offerVersion || order.paymentUnits !== terms.paymentUnits ||
        order.tokenUnits !== terms.tokenUnits || !digest(order.fixtureEvidenceKey) ||
        outbox?.status !== 'blocked' || proof?.kind !== 'fixture_webapp_tpg_credit' ||
        proof.orderId !== orderId || proof.buyerId !== accountId || proof.evidenceKey !== order.fixtureEvidenceKey ||
        proof.units !== terms.tokenUnits) throw new Error('isolated matched pilot credit required');
    const transactionId = 'presale-fixture:' + orderId, amount = Number(terms.tokenUnits);
    const entry = {transactionId, amount, type:'presale', token:'TPG', status:'delivered',
      date:new Date(), detail:'Isolated presale fixture; no real payment'};
    const result = await User.updateOne({accountId, balance:{$type:'number',$gte:0,$lte:Number.MAX_SAFE_INTEGER-amount},
      'transactions.transactionId':{$ne:transactionId}}, {$inc:{balance:amount},$push:{transactions:entry}});
    if (result.modifiedCount !== 1) {
      const existing = await User.findOne({accountId,'transactions.transactionId':transactionId},
        {transactions:{$elemMatch:{transactionId}}}).lean();
      const tx = existing?.transactions?.[0];
      if (tx?.amount !== amount || tx.type !== 'presale' || tx.token !== 'TPG' || tx.status !== 'delivered') {
        throw new Error('fixture Wallet not eligible or conflicting receipt');
      }
      return {applied:false, transactionId};
    }
    return {applied:true, transactionId};
  };
}
