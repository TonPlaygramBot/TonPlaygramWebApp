export const WELCOME_CAMPAIGN = 'tpg-welcome-dec-2026';
export const WELCOME_DEADLINE = '2026-12-21T23:00:00.000Z'; // midnight, 22 December in Tirana
const DEADLINE = Date.parse(WELCOME_DEADLINE);
const pos = value => {
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>0 ? n : 0;
};
export function welcomeCampaign(env=process.env, now=Date.now()) {
  const startsAt=Date.parse(env.TPG_WELCOME_STARTS_AT||'');
  const welcome=pos(env.TPG_WELCOME_REWARD), referral=pos(env.TPG_WELCOME_REFERRAL), cap=pos(env.TPG_WELCOME_CAP);
  const enabled=env.TPG_WELCOME_ENABLED==='true'&&Number.isFinite(startsAt)&&startsAt<DEADLINE&&
    welcome>0&&referral>0&&Number.isSafeInteger(welcome+referral)&&cap>=welcome+referral;
  const active=enabled&&now>=startsAt&&now<DEADLINE;
  return {active,redeemable:enabled&&now>=startsAt,startsAt,deadline:DEADLINE,welcome,referral,cap};
}
export function eligibleWelcomeAccount(user,c,now) {
  const created=user?.createdAt instanceof Date?user.createdAt.getTime():NaN;
  return c.redeemable&&!user?.isBanned&&Number.isFinite(created)&&
    created>=c.startsAt&&created<c.deadline&&created<=now;
}

const resultError=(status,code)=>Object.assign(new Error(code),{status,code});
export function welcomeInvite(raw) {
  if(raw==null||raw==='')return '';
  if(typeof raw!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(raw))throw resultError(400,'invalid_invite');
  return raw;
}

/** Server-only transaction. The claim key is per actual persisted account, not a request id. */
export async function awardWelcome({userId,invite,User,ledger,clock=Date.now,config=welcomeCampaign}) {
  const key= WELCOME_CAMPAIGN+':'+String(userId);
  const verifiedInvite=welcomeInvite(invite);
  const session=await User.db.startSession();
  try {
    return await session.withTransaction(async()=>{
      const receipt=await ledger.findOne({_id:key},{session});
      if(receipt)return {status:'claimed',amount:receipt.amount,referralApplied:!!receipt.inviterId};
      const now=clock(), c=config(process.env,now);
      if(!c.redeemable)throw resultError(409,'campaign_closed');
      const user=await User.findById(userId).select('accountId createdAt isBanned').session(session).lean();
      if(!eligibleWelcomeAccount(user,c,now)||!user.accountId)throw resultError(403,'not_eligible');
      const inviter=verifiedInvite?await User.findOne({referralCode:verifiedInvite,isBanned:{$ne:true}})
        .select('accountId createdAt').session(session).lean():null;
      if(verifiedInvite&&(!inviter?.accountId||String(inviter._id)===String(user._id)||
        !(inviter.createdAt instanceof Date)||inviter.createdAt>user.createdAt))throw resultError(400,'invalid_invite');
      const total=c.welcome+(inviter?c.referral:0);
      const budgetKey=WELCOME_CAMPAIGN+':budget';
      // If a previous award created the budget row, retain its accumulated amount.
      await ledger.updateOne({_id:budgetKey},{$setOnInsert:{spent:0}},{upsert:true,session});
      const budget=await ledger.updateOne({_id:budgetKey,spent:{$lte:c.cap-total}},{$inc:{spent:total}},{session});
      if(budget.modifiedCount!==1)throw resultError(409,'campaign_budget_reached');
      await ledger.insertOne({_id:key,amount:c.welcome,inviterId:inviter?String(inviter._id):null,grantedAt:new Date(now)},{session});
      const write=(account,amount,category)=>User.updateOne({_id:account._id,isBanned:{$ne:true}},
        {$inc:{balance:amount},$push:{transactions:{transactionId:key+':'+category,amount,type:'airdrop',
          category,token:'TPG',status:'delivered',date:new Date(now),detail:WELCOME_CAMPAIGN}}},{session});
      if((await write(user,c.welcome,'welcome_campaign')).modifiedCount!==1)throw resultError(409,'account_unavailable');
      if(inviter&&(await write(inviter,c.referral,'welcome_referral')).modifiedCount!==1)throw resultError(409,'account_unavailable');
      return {status:'claimed',amount:c.welcome,referralApplied:!!inviter};
    },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
  }catch(e){
    if(e?.code!==11000)throw e;
    const receipt=await ledger.findOne({_id:key});
    if(!receipt)throw resultError(503,'campaign_try_again');
    return {status:'claimed',amount:receipt.amount,referralApplied:!!receipt.inviterId};
  }finally{await session.endSession();}
}
