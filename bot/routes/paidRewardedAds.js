import { Router } from 'express';
import crypto from 'node:crypto';
import User from '../models/User.js';
import {verifyTelegramInitData} from '../middleware/auth.js';
import {paidAdConfig,dayKey,DAY_MS,CLAIM_WINDOW_MS,RETENTION_DAYS,validClientId,parsePaidPostback,secretMatches,PLACEMENT} from '../utils/rewardedAdPolicy.js';

function signedTelegram(req){
 try{
  const payload=verifyTelegramInitData(req.get('x-telegram-init-data'));
  const id=payload&&JSON.parse(payload.user).id;
  return Number.isSafeInteger(id)&&id>0?id:null;
 }catch{return null;}
}
function safeStatus(user,config,now){
 const today=dayKey(now);
 const attempts=(user?.paidAdAttempts||[]).filter(a=>a.day===today);
 return {enabled:config.enabled,zoneId:config.enabled?config.zone:null,sdkUrl:config.enabled?config.sdkUrl:null,
  reward:config.enabled?config.reward:0,limit:config.limit,attempts:attempts.length,
  credited:attempts.filter(a=>a.status==='credited').length,
  pending:attempts.filter(a=>a.status==='pending').length,
  rejected:attempts.filter(a=>a.status==='not_paid').length,
  recent:(user?.paidAdAttempts||[]).slice(-12).map(a=>({id:a.id,status:a.status,reward:a.status==='credited'?a.reward:0,createdAt:a.createdAt}))};
}
const queryUser=id=>User.findOne({telegramId:id,isBanned:{$ne:true}}).select('+paidAdAttempts').lean();
function handleError(res){return res.status(503).json({error:'temporarily_unavailable'});}

const router=Router();
router.use((_req,res,next)=>{res.set('Cache-Control','no-store');next();});
router.post('/status',async(req,res)=>{
 const config=paidAdConfig();
 if(!config.enabled)return res.json({enabled:false,limit:config.limit});
 const id=signedTelegram(req);
 if(!id)return res.status(401).json({error:'telegram_sign_in_required'});
 try{
  const user=await queryUser(id);if(!user)return res.status(403).json({error:'account_unavailable'});
  return res.json(safeStatus(user,config,new Date()));
 }catch{return handleError(res);}
});
router.post('/start',async(req,res)=>{
 const config=paidAdConfig();
 if(!config.enabled)return res.status(503).json({error:'paid_ads_disabled'});
 const telegramId=signedTelegram(req);
 if(!telegramId)return res.status(401).json({error:'telegram_sign_in_required'});
 const {requestId,adult,consent}=req.body||{};
 if(!validClientId(requestId)||adult!==true||consent!==true)return res.status(400).json({error:'eligibility_and_consent_required'});
 const now=new Date(),day=dayKey(now);
 try{
  const user=await queryUser(telegramId);if(!user)return res.status(403).json({error:'account_unavailable'});
  const previous=(user.paidAdAttempts||[]).find(a=>a.requestId===requestId);
  if(previous){
   if(previous.status!=='pending'||previous.day!==day||previous.zone!==config.zone||previous.subZone!==config.subZone||now-previous.createdAt>10*60_000)return res.status(409).json({error:'attempt_already_used'});
   return res.json({...safeStatus(user,config,now),ymid:previous.id,zoneId:config.zone,sdkUrl:config.sdkUrl,reward:previous.reward,placement:PLACEMENT});
  }
  // A pending slot consumes one of three daily attempts. Retain recent
  // receipts longer than provider retries; old IDs can never be recreated by callbacks.
  await User.updateOne({_id:user._id},{$pull:{paidAdAttempts:{createdAt:{$lt:new Date(now-RETENTION_DAYS*DAY_MS)}}}});
  const attempt={id:crypto.randomBytes(16).toString('hex'),requestId,day,createdAt:now,reward:config.reward,zone:config.zone,subZone:config.subZone,
    consentVersion:'paid_ads_2026_12_v1',adultConfirmed:true,status:'pending'};
  const updated=await User.findOneAndUpdate({_id:user._id,isBanned:{$ne:true},
    'paidAdAttempts.requestId':{$ne:requestId},
    $expr:{$lt:[{$size:{$filter:{input:{$ifNull:['$paidAdAttempts',[]]},as:'a',cond:{$eq:['$$a.day',day]}}}},config.limit]}},
    {$push:{paidAdAttempts:attempt}},{new:true}).select('+paidAdAttempts').lean();
  if(updated)return res.json({...safeStatus(updated,config,now),ymid:attempt.id,zoneId:config.zone,sdkUrl:config.sdkUrl,reward:attempt.reward,placement:PLACEMENT});
  // A retried POST may have reserved the same slot before its response was lost.
  const again=await queryUser(telegramId),replay=(again?.paidAdAttempts||[]).find(a=>a.requestId===requestId);
  if(replay&&replay.day===day&&replay.zone===config.zone&&replay.subZone===config.subZone&&replay.status==='pending'&&now-replay.createdAt<=10*60_000)return res.json({...safeStatus(again,config,now),ymid:replay.id,zoneId:config.zone,sdkUrl:config.sdkUrl,reward:replay.reward,placement:PLACEMENT});
  return res.status(409).json({error:'daily_attempt_limit'});
 }catch{return handleError(res);}
});
// Provider-to-server callback only. No browser endpoint can mark an ad viewed.
router.get('/postback',async(req,res)=>{
 const config=paidAdConfig();
 const result=parsePaidPostback(req.query,config);
 if(result.status!==200||result.ignore)return res.sendStatus(result.status);
 const now=new Date();
 try{
  const owner=await User.findOne({'paidAdAttempts.id':result.id}).select('telegramId isBanned paidAdAttempts').lean();
  if(!owner||owner.isBanned)return res.sendStatus(200);
  if(result.telegramId!==null&&owner.telegramId!==result.telegramId)return res.sendStatus(403);
  const attempt=(owner.paidAdAttempts||[]).find(a=>a.id===result.id);
  if(!attempt||attempt.status!=='pending'||attempt.zone!==config.zone||attempt.subZone!==config.subZone||now-attempt.createdAt>CLAIM_WINDOW_MS)return res.sendStatus(200);
  if(!Number.isSafeInteger(attempt.reward)||attempt.reward<1||attempt.reward>50)return res.sendStatus(400);
  const filter={_id:owner._id,isBanned:{$ne:true},paidAdAttempts:{$elemMatch:{id:result.id,status:'pending',
    createdAt:{$gte:new Date(now-CLAIM_WINDOW_MS)}}},'transactions.transactionId':{$ne:'paid-ad-'+result.id}};
  if(!result.valued){
   await User.updateOne(filter,{$set:{'paidAdAttempts.$.status':'not_paid','paidAdAttempts.$.resolvedAt':now}});
   return res.sendStatus(200);
  }
  // One atomic write contains the receipt, wallet history and pending Earn balance. Replayed
  // impression or click callbacks and concurrent requests cannot pay twice.
  await User.updateOne(filter,{$inc:{minedTPC:attempt.reward},
   $set:{'paidAdAttempts.$.status':'credited','paidAdAttempts.$.resolvedAt':now,'paidAdAttempts.$.estimatedUnits':result.estimatedUnits},
   $push:{transactions:{transactionId:'paid-ad-'+result.id,amount:attempt.reward,type:'ad',token:'TPG',status:'pending',
      date:now,detail:'Verified sponsored ad (internal TPG)'}}});
  return res.sendStatus(200);
 }catch{return res.sendStatus(503);}
});
// Private aggregate only. No viewer identifiers, secrets, or wallet addresses.
router.get('/report',async(req,res)=>{
 const config=paidAdConfig();
 const token=(req.get('authorization')||'').replace(/^Bearer\s+/i,'');
 if(!config.reportSecret||!secretMatches(token,config.reportSecret))return res.sendStatus(403);
 const now=new Date(),day=typeof req.query.day==='string'?req.query.day:dayKey(now);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return res.sendStatus(400);
 const start=new Date(day+'T00:00:00.000Z');
 if(!Number.isFinite(start.getTime())||dayKey(start)!==day||start>now||now-start>RETENTION_DAYS*DAY_MS)return res.sendStatus(400);
 try{
  const rows=await User.aggregate([
   {$match:{'paidAdAttempts.day':day}},{$unwind:'$paidAdAttempts'},{$match:{'paidAdAttempts.day':day}},
   {$group:{_id:'$paidAdAttempts.status',count:{$sum:1},reward:{$sum:'$paidAdAttempts.reward'},estimatedUnits:{$sum:'$paidAdAttempts.estimatedUnits'}}}
  ]);
  const credited=rows.find(r=>r._id==='credited'),pending=rows.find(r=>r._id==='pending'),notPaid=rows.find(r=>r._id==='not_paid');
  return res.json({day,credited:credited?.count||0,pending:pending?.count||0,rejected:notPaid?.count||0,
    tpgCredited:credited?.reward||0,estimatedUSD:(credited?.estimatedUnits||0)/10_000_000,settled:false});
 }catch{return handleError(res);}
});
export default router;
