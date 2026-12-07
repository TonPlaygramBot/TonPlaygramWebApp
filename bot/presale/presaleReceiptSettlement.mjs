import { createTonCenterPresaleObserver } from './tonCenterStagingObserver.mjs';
import { createPresaleWalletCredit } from './presaleWalletCredit.mjs';
import { TPG_PRESALE_PILOT_TERMS as terms } from './presalePilotTerms.mjs';

const hash = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value);
const address = value => typeof value === 'string' && /^0:[a-f0-9]{64}$/.test(value);
const positive = value => Number.isSafeInteger(value) && value > 0;
const account = value => typeof value === 'string' && /^[a-fA-F0-9]{8}-(?:[a-fA-F0-9]{4}-){3}[a-fA-F0-9]{12}$/.test(value);
const closed = Object.freeze({status:'closed'});

// Internal settlement worker only. Mounting a checkout requires a separate
// trusted signed-buyer order service and explicit launch configuration.
export function createPresaleReceiptSettlement({User, activation, collectorAddress, Cell, beginCell, apiKey, fetchImpl} = {}) {
  if (activation !== 'authorized-standalone-ton-presale') return async () => closed;
  const db = User?.db?.db;
  if (!db || !address(collectorAddress)) throw new Error('presale settlement requires a configured receiver and Wallet');
  const orders = db.collection('tpg_presale_checkout_orders');
  const observe = createTonCenterPresaleObserver({enabled:true, collectorAddress, Cell, beginCell, apiKey, fetchImpl});
  const credit = createPresaleWalletCredit({User, activation, collectorAddress});

  return async function settle({orderId,transactionHash:requestedHash} = {}) {
    if (!hash(orderId) || (requestedHash !== undefined && !hash(requestedHash)) ||
        (requestedHash === undefined && typeof beginCell !== 'function')) return {status:'invalid_lookup'};
    const row = await orders.findOne({_id:orderId});
    if (!row || !['awaiting_payment','payment_finalized'].includes(row.status) ||
        row.offerVersion !== terms.offerVersion || !account(row.buyerAccountId) ||
        row.collectorAddress !== collectorAddress || !address(row.verifiedPayerAddress) ||
        row.paymentUnits !== terms.paymentUnits || row.tokenUnits !== terms.tokenUnits ||
        !positive(row.opensAt) || !positive(row.closesAt) || row.opensAt >= row.closesAt) {
      return {status:'order_unavailable'};
    }
    if (row.status === 'payment_finalized') {
      if (requestedHash !== undefined && row.finalizedReceipt?.transactionHash !== requestedHash) return {status:'payment_conflict'};
      return credit(orderId);
    }
    const observed = await observe({transactionHash:requestedHash,expected:{payerAddress:row.verifiedPayerAddress,
      collectorAddress,orderReference:orderId,paymentUnits:row.paymentUnits,
      opensAt:row.opensAt,closesAt:row.closesAt,
    }});
    if (observed.status !== 'provider_matched') return {status:observed.status};
    const transactionHash = observed.receiptHash;
    if (observed.provider !== 'toncenter-v3' || observed.trust !== 'toncenter-indexer-not-trustless-proof' ||
        observed.network !== 'mainnet' || !hash(transactionHash) || (requestedHash !== undefined && requestedHash !== transactionHash) ||
        observed.orderReference !== orderId || observed.paidUnits !== row.paymentUnits ||
        !positive(observed.masterchainSeqno) || !positive(observed.blockTime) ||
        observed.blockTime < row.opensAt || observed.blockTime >= row.closesAt) return {status:'payment_not_matched'};

    // Persist exact receiver evidence before crediting. A retry after process
    // failure can credit from this record without trusting buyer-provided data.
    const finalizedReceipt = {network:'ton-mainnet',asset:'native-ton',source:'toncenter-v3-indexer',
      transactionHash,orderReference:orderId,payerAddress:row.verifiedPayerAddress,collectorAddress,
      paymentUnits:row.paymentUnits,masterchainSeqno:observed.masterchainSeqno,
      receivedAt:observed.blockTime,finalized:true,success:true,bounced:false};
    const write = await orders.updateOne({_id:orderId,status:'awaiting_payment',offerVersion:row.offerVersion,
      buyerAccountId:row.buyerAccountId,verifiedPayerAddress:row.verifiedPayerAddress,collectorAddress,
      paymentUnits:row.paymentUnits,tokenUnits:row.tokenUnits,opensAt:row.opensAt,closesAt:row.closesAt},
    {$set:{status:'payment_finalized',finalizedReceipt}},{writeConcern:{w:'majority'}});
    if (write.modifiedCount !== 1) {
      const existing = await orders.findOne({_id:orderId});
      if (existing?.status !== 'payment_finalized' || existing.finalizedReceipt?.transactionHash !== transactionHash ||
          existing.buyerAccountId !== row.buyerAccountId) return {status:'payment_conflict'};
    }
    return credit(orderId);
  };
}
