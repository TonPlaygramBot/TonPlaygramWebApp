import { TPG_PRESALE_PILOT_TERMS as terms } from './presalePilotTerms.mjs';

const hash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const account = value => typeof value === 'string' && /^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$/.test(value);
const tonAddress = value => typeof value === 'string' && /^0:[a-f0-9]{64}$/.test(value);
const txnOptions = { readConcern: {level:'snapshot'}, writeConcern: {w:'majority'}, readPreference:'primary' };
const amount = Number(terms.tokenUnits);
const closed = Object.freeze({status:'closed'});

// Not a route. The future authorized service must populate the finalized orders
// from server-verified receiver transactions. Never allow a browser to write them.
export function createPresaleWalletCredit({User, activation, collectorAddress} = {}) {
  if (activation !== 'authorized-standalone-ton-presale') return async () => closed;
  const db = User?.db;
  if (!db?.db || typeof db.startSession !== 'function' || !tonAddress(collectorAddress) ||
      typeof User.updateOne !== 'function') throw new Error('presale Wallet dependencies unavailable');
  const orders = db.db.collection('tpg_presale_checkout_orders');
  const locks = db.db.collection('tpg_presale_wallet_credit_keys');
  return async function creditOrder(orderId) {
    if (!hash(orderId)) throw new Error('invalid presale order');
    const apply = async () => {
      const session = await db.startSession();
      try {
        let outcome;
        await session.withTransaction(async () => {
          outcome = undefined;
          const order = await orders.findOne({_id:orderId},{session});
          if (!order || order.status !== 'payment_finalized' || order.offerVersion !== terms.offerVersion ||
              !account(order.buyerAccountId) || !tonAddress(order.verifiedPayerAddress) ||
              order.collectorAddress !== collectorAddress || order.paymentUnits !== terms.paymentUnits ||
              order.tokenUnits !== terms.tokenUnits ||
              !Number.isSafeInteger(order.opensAt) || !Number.isSafeInteger(order.closesAt) ||
              order.opensAt < 1 || order.opensAt >= order.closesAt) return (outcome = {status:'payment_pending'});
          const receipt = order.finalizedReceipt;
          if (receipt?.network !== 'ton-mainnet' || receipt.asset !== 'native-ton' ||
              receipt.finalized !== true || receipt.success !== true || receipt.bounced !== false ||
              !Number.isSafeInteger(receipt.masterchainSeqno) || receipt.masterchainSeqno < 1 ||
              !Number.isSafeInteger(receipt.receivedAt) || receipt.receivedAt < order.opensAt ||
              receipt.receivedAt >= order.closesAt || receipt.payerAddress !== order.verifiedPayerAddress ||
              receipt.collectorAddress !== order.collectorAddress || receipt.paymentUnits !== order.paymentUnits ||
              receipt.orderReference !== orderId || !hash(receipt.transactionHash)) return (outcome = {status:'payment_pending'});
          const keys = ['order:'+orderId, 'ton-mainnet:'+receipt.transactionHash];
          const claims = await locks.find({_id:{$in:keys}},{session}).toArray();
          const transactionId = 'presale:'+orderId;
          if (claims.length) {
            const same = claims.length===2 && claims.every(x=>x.orderId===orderId &&
              x.accountId===order.buyerAccountId && x.transactionId===transactionId &&
              x.transactionHash===receipt.transactionHash && x.amount===amount);
            if (!same) throw new Error('presale receipt already assigned');
            const posted = await User.findOne({accountId:order.buyerAccountId, 'transactions.transactionId':transactionId},
              {transactions:{$elemMatch:{transactionId}}},{session}).lean();
            const entry = posted?.transactions?.[0];
            if (entry?.type !== 'presale' || entry.token !== 'TPG' || entry.status !== 'delivered' ||
                entry.amount !== amount || entry.txHash !== receipt.transactionHash) {
              throw new Error('presale Wallet receipt requires reconciliation');
            }
            return (outcome = {status:'credited', transactionId, applied:false});
          }
          const creditedAt = new Date();
          await locks.insertMany(keys.map(_id=>({_id,orderId,accountId:order.buyerAccountId,transactionId,
            transactionHash:receipt.transactionHash,amount,creditedAt})),{session});
          const changed = await User.updateOne({accountId:order.buyerAccountId,
            balance:{$type:'number',$gte:0,$lte:Number.MAX_SAFE_INTEGER-amount},
            'transactions.transactionId':{$ne:transactionId}},{$inc:{balance:amount},$push:{transactions:{
              transactionId,amount,type:'presale',token:'TPG',status:'delivered',date:creditedAt,
              txHash:receipt.transactionHash,detail:'TON presale credit',
            }}},{session});
          if (changed.modifiedCount!==1) throw new Error('presale Wallet credit could not be reconciled');
          return (outcome = {status:'credited',transactionId,applied:true});
        },txnOptions);
        return outcome;
      } finally { await session.endSession(); }
    };
    // A concurrent winning attempt may own the unique receipt/order keys.
    try { return await apply(); }
    catch(error) { if (error?.code === 11000) return apply(); throw error; }
  };
}

