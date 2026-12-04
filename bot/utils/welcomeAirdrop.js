export const WELCOME_CAMPAIGN = 'tpg-welcome-dec-2026';
export const WELCOME_DEADLINE = '2026-12-21T23:00:00.000Z'; // midnight, 22 December in Tirana
export const WELCOME_SIGNUP = 5000;
export const WELCOME_FIRST_TASK = 5000;
export const WELCOME_REFERRAL = 5000;
const DEADLINE = Date.parse(WELCOME_DEADLINE);
const pos = value => {
  const n=Number(value);
  return Number.isSafeInteger(n)&&n>0 ? n : 0;
};
export function welcomeCampaign(env=process.env, now=Date.now()) {
  const startsAt=Date.parse(env.TPG_WELCOME_STARTS_AT||'');
  const signup=WELCOME_SIGNUP, task=WELCOME_FIRST_TASK, referral=WELCOME_REFERRAL, cap=pos(env.TPG_WELCOME_CAP);
  const enabled=env.TPG_WELCOME_ENABLED==='true'&&Number.isFinite(startsAt)&&startsAt<DEADLINE&&
    cap>=signup+task+referral;
  const active=enabled&&now>=startsAt&&now<DEADLINE;
  return {active,redeemable:enabled&&now>=startsAt,startsAt,deadline:DEADLINE,signup,task,referral,cap};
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

export function verifiedWelcomeTaskQuery(user, now){
  if(!Number.isSafeInteger(user?.telegramId)||user.telegramId<=0)return null;
  return {telegramId:user.telegramId,verificationStatus:'verified',verificationMethod:'platform_api',
    completedAt:{$gte:new Date(user.createdAt.getTime()),$lte:new Date(now)},
    taskId:{$in:[/^react_tg_post/, 'engage_tweet']}};
}

export async function awardWelcome({userId,invite,stage='signup',User,Task,ledger,clock=Date.now,config=welcomeCampaign}) {
  if(stage!=='signup'&&stage!=='first_task')throw resultError(400,'bad_stage');
  const key=WELCOME_CAMPAIGN+':'+String(userId);
  const verifiedInvite=stage==='signup'?welcomeInvite(invite):'';
  const session=await User.db.startSession();
  const describe=r=>({status:'claimed',signupAmount:r.signup,taskAmount:r.taskPaid?r.task:0,
    referralApplied:!!r.referralPaid,inviteRecorded:!!r.inviterId});
  try{
    return await session.withTransaction(async()=>{
      const now=clock(), c=config(process.env,now);
      if(!c.redeemable)throw resultError(409,'campaign_closed');
      const receipt=await ledger.findOne({_id:key},{session});
      const user=await User.findById(userId).select('accountId createdAt isBanned telegramId').session(session).lean();
      if(!eligibleWelcomeAccount(user,c,now)||!user.accountId)throw resultError(403,'not_eligible');
      const credit=async(target,amount,category)=>{
        const result=await User.updateOne({_id:target,isBanned:{$ne:true}},
          {$inc:{balance:amount},$push:{transactions:{transactionId:key+':'+category,amount,type:'airdrop',
            category,token:'TPG',status:'delivered',date:new Date(now),detail:WELCOME_CAMPAIGN}}},{session});
        if(result.modifiedCount!==1)throw resultError(409,'account_unavailable');
      };
      if(stage==='signup'){
        if(receipt)return describe(receipt);
        const inviter=verifiedInvite?await User.findOne({referralCode:verifiedInvite,isBanned:{$ne:true}})
          .select('accountId createdAt').session(session).lean():null;
        if(verifiedInvite&&(!inviter?.accountId||String(inviter._id)===String(user._id)||
          !(inviter.createdAt instanceof Date)||inviter.createdAt>user.createdAt))throw resultError(400,'invalid_invite');
        // Reserve the two milestones and any earned referral together. Subsequent tasks cannot overshoot the cap.
        const total=c.signup+c.task+(inviter?c.referral:0), budgetId=WELCOME_CAMPAIGN+':budget';
        await ledger.updateOne({_id:budgetId},{$setOnInsert:{reserved:0}},{upsert:true,session});
        const budget=await ledger.updateOne({_id:budgetId,reserved:{$lte:c.cap-total}},{$inc:{reserved:total}},{session});
        if(budget.modifiedCount!==1)throw resultError(409,'campaign_budget_reached');
        const row={_id:key,signup:c.signup,task:c.task,referral:c.referral,signupAt:new Date(now),
          inviterId:inviter?inviter._id:null,taskPaid:false,referralPaid:false};
        await ledger.insertOne(row,{session});
        await credit(user._id,c.signup,'welcome_signup');
        return describe(row);
      }
      if(!receipt)throw resultError(409,'signup_reward_required');
      if(receipt.taskPaid)return describe(receipt);
      const query=verifiedWelcomeTaskQuery(user,now);
      if(!query)throw resultError(409,'link_telegram');
      const proof=await Task.findOne(query).select('_id').session(session).lean();
      if(!proof)throw resultError(409,'verified_task_required');
      const inviter=receipt.inviterId?await User.findById(receipt.inviterId).select('isBanned').session(session).lean():null;
      const referralPaid=Boolean(inviter&&!inviter.isBanned);
      const paid=await ledger.updateOne({_id:key,taskPaid:false},
        {$set:{taskPaid:true,referralPaid,proofTaskId:proof._id,taskPaidAt:new Date(now)}},{session});
      if(paid.modifiedCount!==1)throw resultError(503,'campaign_try_again');
      await credit(user._id,receipt.task,'welcome_first_task');
      if(referralPaid){
        await credit(inviter._id,receipt.referral,'welcome_referral');
        await User.updateOne({_id:inviter._id,isBanned:{$ne:true}},[{$set:{
          bonusMiningRate:{$min:[{$add:[{$ifNull:['$bonusMiningRate',0]},0.1]},2]}
        }}],{session});
      }
      return describe({...receipt,taskPaid:true,referralPaid});
    },{readConcern:{level:'snapshot'},writeConcern:{w:'majority'},readPreference:'primary'});
  }catch(e){
    if(e?.code!==11000)throw e;
    const receipt=await ledger.findOne({_id:key});
    if(!receipt||(stage==='first_task'&&!receipt.taskPaid))throw resultError(503,'campaign_try_again');
    return describe(receipt);
  }finally{await session.endSession();}
}
