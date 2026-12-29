import crypto from 'node:crypto';

export const PLACEMENT = 'earn_rewarded';
export const DAY_MS = 86_400_000;
export const CLAIM_WINDOW_MS = 48 * 60 * 60 * 1000;
export const RETENTION_DAYS = 45;
export const DAILY_LIMIT = 3;
// Exact tag issued on TonPlaygramBot's Monetag publisher dashboard, Dec 29.
// Rewarded Interstitial's sub-zone is the main zone per the macro reference.
export const SDK_URL = 'https://libtl.com/sdk.js';
const ID = /^[a-f0-9]{32}$/;
const REQUEST_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ZONE = /^[1-9][0-9]{0,14}$/;
const STRONG_SECRET = /^[A-Za-z0-9_-]{43,128}$/;

export const dayKey = (now = new Date()) => now.toISOString().slice(0,10);
export const validClientId = v => typeof v === 'string' && REQUEST_ID.test(v);
export const validAdId = v => typeof v === 'string' && ID.test(v);

export function paidAdConfig(env=process.env) {
  const zone=env.MONETAG_REWARDED_ZONE_ID;
  const subZone=env.MONETAG_REWARDED_SUBZONE_ID;
  const secret=env.MONETAG_REWARDED_POSTBACK_SECRET;
  const reportSecret=env.TPG_PAID_ADS_REPORT_SECRET;
  const reward=Number(env.TPG_PAID_ADS_REWARD);
  const verified=env.TPG_PAID_ADS_POLICY_APPROVED==='true'&&env.TPG_PAID_ADS_LEDGER_VERIFIED==='true'&&env.TPG_PAID_ADS_SDK_REVIEWED==='true'&&
    env.MONETAG_REWARDED_SDK_URL===SDK_URL&&ZONE.test(zone||'')&&ZONE.test(subZone||'')&&zone===subZone&&
    STRONG_SECRET.test(secret||'')&&Number.isSafeInteger(reward)&&reward>0&&reward<=50;
  const enabled=verified&&env.TPG_PAID_ADS_ENABLED==='true';
  const canSettle=verified&&(enabled||env.TPG_PAID_ADS_SETTLE_PENDING==='true');
  return {enabled,canSettle,zone,subZone,secret,reward,reportSecret:STRONG_SECRET.test(reportSecret||'')&&reportSecret!==secret?reportSecret:null,limit:DAILY_LIMIT,sdkUrl:SDK_URL};
}
export function secretMatches(value,expected) {
 if(typeof value!=='string'||typeof expected!=='string'||!STRONG_SECRET.test(expected)||!STRONG_SECRET.test(value)||value.length!==expected.length)return false;
 return crypto.timingSafeEqual(Buffer.from(value),Buffer.from(expected));
}
export function estimateUnits(value){
 if(typeof value!=='string'||!/^([0-9]{1,2})(\.[0-9]{1,7})?$/.test(value))return null;
 const parsed=Number(value);
 if(!Number.isFinite(parsed)||parsed<=0||parsed>10)return null;
 return Math.round(parsed*10_000_000);
}
export function parsePaidPostback(query,config){
 if(!config.canSettle||!secretMatches(query?.secret,config.secret))return {status:403};
 if(query.zone_id!==config.zone||query.sub_zone_id!==config.subZone||query.request_var!==PLACEMENT||!validAdId(query.ymid))return {status:400};
 if(query.event_type!=='impression')return {status:200,ignore:true};
 if(query.reward_event_type!=='valued'&&query.reward_event_type!=='non_valued')return {status:400};
 const telegram=query.telegram_id;
 if(telegram!==''&&telegram!==undefined&&!(typeof telegram==='string'&&/^[1-9][0-9]{0,15}$/.test(telegram)&&Number.isSafeInteger(Number(telegram))))return {status:400};
 // A valid paid result must have a definite positive estimated revenue.
 const units=query.reward_event_type==='valued'?estimateUnits(query.estimated_price):0;
 if(units===null)return {status:400};
 return {status:200,id:query.ymid,telegramId:telegram?Number(telegram):null,valued:units>0,estimatedUnits:units};
}
