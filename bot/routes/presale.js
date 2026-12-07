import express from 'express';
import rateLimit from 'express-rate-limit';
import { createHash } from 'node:crypto';
import { Address, Cell, beginCell } from 'ton-core';
import User from '../models/User.js';
import { resolveSocialUser } from '../middleware/socialAuth.js';
import { openPresaleOrders } from '../presale/presaleOrders.mjs';
import { createPresaleReceiptSettlement } from '../presale/presaleReceiptSettlement.mjs';
import { createPresaleReconciler,startPresaleReconciliation } from '../presale/presaleReconciliation.mjs';
import { createStandaloneTonPayerVerifier, normalizeStandaloneTonWallet } from '../presale/standaloneTonPayer.mjs';
import { TPG_PRESALE_PILOT_TERMS as terms, readPresaleOrderQuote } from '../presale/presalePilotTerms.mjs';

const activation = 'authorized-standalone-ton-presale';
const hash = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v);
const keys = (body, expected) => body && typeof body === 'object' && !Array.isArray(body) &&
  Object.keys(body).length === expected.length && expected.every(k => Object.hasOwn(body, k));
const now = () => Math.floor(Date.now()/1000);

export function createPresaleRouter({ env = process.env, Users = User, authenticate = resolveSocialUser,
  limiter = rateLimit({ windowMs: 60_000, limit: 18, standardHeaders: 'draft-7', legacyHeaders: false }),
  epoch = now, providerFetch, reportError = () => {}, startWorker = false,
} = {}) {
  const router = express.Router();
  const active = env.TPG_PRESALE_CHECKOUT === activation;
  const origin = env.TPG_PRESALE_ORIGIN;
  const collector = normalizeStandaloneTonWallet(env.TPG_PRESALE_COLLECTOR);
  const opensAt = Number(env.TPG_PRESALE_OPENS_AT), closesAt = Number(env.TPG_PRESALE_CLOSES_AT);
  const apiKey = env.TPG_PRESALE_TONCENTER_KEY;
  const configReady = active && env.TPG_PRESALE_RECONCILE === 'enabled' && collector && typeof apiKey === 'string' && apiKey.length > 0 &&
    Number.isSafeInteger(opensAt) && Number.isSafeInteger(closesAt) && opensAt > 0 && closesAt > opensAt;
  const periodOpen = () => env.TPG_PRESALE_PAUSE_SALES !== 'true' && epoch() >= opensAt && epoch() < closesAt;
  const closed = res => res.status(404).json({status:'closed'});
  let servicePromise;
  function services() {
    if (!servicePromise) servicePromise = (async () => {
      const verifyPayer = createStandaloneTonPayerVerifier(origin);
      const orders = await openPresaleOrders({User:Users,activation,collectorAddress:collector,opensAt,closesAt,
        verifyPayer, normalizeWalletAddress:normalizeStandaloneTonWallet,now:()=>epoch()*1000});
      const settle = createPresaleReceiptSettlement({User:Users,activation,collectorAddress:collector,
        Cell,beginCell,apiKey,fetchImpl:providerFetch});
      const reconciler = createPresaleReconciler({orders:Users.db.db.collection('tpg_presale_checkout_orders'),
        collectorAddress:collector,settle,now:()=>epoch()*1000});
      await reconciler.initialize();
      return {orders,settle,reconciler};
    })().catch(error => { servicePromise=undefined; throw error; });
    return servicePromise;
  }

  if(configReady&&startWorker) startPresaleReconciliation({
    load:async()=>Users.db.readyState===1 ? (await services()).reconciler : null,reportError,
  });

  router.use((req,res,next) => {
    res.set('Cache-Control','no-store');
    // This API must not be offered to the Telegram Mini App, even for signed Telegram sessions.
    if (!configReady || req.get('origin') !== origin || req.get('x-telegram-init-data')) return closed(res);
    next();
  }, limiter);

  router.post('/availability', async (req,res) => {
    if (!periodOpen()) return closed(res);
    try {
      await services();
      const config=await Users.db.db.collection('tpg_presale_allocation').findOne({_id:terms.offerVersion,
        collectorAddress:collector,opensAt,closesAt,cap:terms.maximumPacks,reserved:{$type:'int',$gte:0,$lt:terms.maximumPacks}});
      return config ? res.json({status:'open',maxTpg:10000}) : closed(res);
    } catch (error) { reportError(error); return closed(res); }
  });

  router.use(async (req,res,next) => {
    const token=req.get('x-google-id-token');
    if (!token || token.length>16384) return res.status(401).json({status:'authentication_required'});
    try {
      const verified=await authenticate({googleIdToken:token});
      if (!verified.auth?.socialVerified || !verified.auth.googleId) return res.status(401).json({status:'authentication_required'});
      req.presaleIdentity={kind:'authenticated-standalone-webapp',accountId:verified.auth.accountId,
        sessionKey:createHash('sha256').update(token).digest('hex')};
      next();
    } catch { return res.status(401).json({status:'authentication_required'}); }
  });
  const run = fn => async (req,res) => {
    try { await fn(req,res,await services()); }
    catch (error) { reportError(error); res.status(503).json({status:'checkout_unavailable'}); }
  };
  router.post('/challenge', run(async (req,res,{orders}) => {
    if (!periodOpen()) return closed(res);
    res.json(await orders.issue(req.presaleIdentity));
  }));
  router.post('/order', run(async (req,res,{orders}) => {
    if (!periodOpen()) return closed(res);
    if (!keys(req.body,['account','proof','quantity'])) return res.status(400).json({status:'invalid_request'});
    const result=await orders.reserve(req.presaleIdentity,req.body.account,req.body.proof,req.body.quantity);
    if (result.status!=='awaiting_payment') return res.json(result);
    const {orderId,tokenUnits,paymentUnits}=result;
    // Do not expose the collector/payload before an explicit second click.
    res.json({status:result.status,orderId,tokenUnits,paymentUnits,paymentAllowed:true});
  }));
  router.post('/payment', run(async (req,res) => {
    if (!periodOpen()) return closed(res);
    if (!keys(req.body,['orderId']) || !hash(req.body.orderId)) return res.status(400).json({status:'invalid_request'});
    const db=Users.db.db.collection('tpg_presale_checkout_orders');
    const selector={_id:req.body.orderId,buyerAccountId:req.presaleIdentity.accountId,
      status:'awaiting_payment',collectorAddress:collector,offerVersion:terms.offerVersion,paymentPresentedAt:{$exists:false}};
    const order=await db.findOne(selector);
    const quote=readPresaleOrderQuote(order);
    if (!quote || order.closesAt!==closesAt || !normalizeStandaloneTonWallet(order.verifiedPayerAddress))
      return res.json({status:'payment_not_available_check_status'});
    const validUntil=Math.min(epoch()+120,closesAt-15);
    if (validUntil<=epoch()+15) return closed(res);
    const shown=await db.updateOne({...selector,...quote,verifiedPayerAddress:order.verifiedPayerAddress,closesAt},
      {$set:{paymentPresentedAt:new Date(epoch()*1000),paymentRequestExpiresAt:validUntil}},{writeConcern:{w:'majority'}});
    if (shown.modifiedCount!==1) return res.json({status:'payment_not_available_check_status'});
    res.json({status:'approve_in_wallet',transaction:{validUntil,network:'-239',from:order.verifiedPayerAddress,
      messages:[{address:Address.parseRaw(collector).toString({testOnly:false,bounceable:false}),amount:quote.paymentUnits,
        payload:beginCell().storeUint(0,32).storeStringTail(order._id).endCell().toBoc().toString('base64')}]}});
  }));
  router.post('/check', run(async (req,res,{settle}) => {
    if (!(keys(req.body,[]) || (keys(req.body,['orderId']) && hash(req.body.orderId))))
      return res.status(400).json({status:'invalid_request'});
    const row=await Users.db.db.collection('tpg_presale_checkout_orders').findOne({
      ...(req.body.orderId ? {_id:req.body.orderId} : {}),
      buyerAccountId:req.presaleIdentity.accountId,collectorAddress:collector,offerVersion:terms.offerVersion});
    if (!row || !readPresaleOrderQuote(row)) return res.status(404).json({status:'order_unavailable'});
    const result=row.reconcileReviewAt&&!row.creditedAt ? {status:row.latePaymentEvidence?'late_payment_requires_review':'payment_lookup_requires_review'} :
      row.paymentPresentedAt ? await settle({orderId:row._id}) : {status:'awaiting_payment'};
    res.json({status:result.status,orderId:row._id,tokenUnits:row.tokenUnits,paymentUnits:row.paymentUnits,
      paymentPresented:Boolean(row.paymentPresentedAt),paymentAllowed:periodOpen()&&!row.paymentPresentedAt});
  }));
  return router;
}
