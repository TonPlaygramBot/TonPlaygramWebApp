import Task from '../models/Task.js';
import User from '../models/User.js';
import socialAuthenticate from '../middleware/socialAuth.js';
import {awardWelcome,eligibleWelcomeAccount,welcomeCampaign,verifiedWelcomeTaskQuery,WELCOME_CAMPAIGN,WELCOME_DEADLINE} from '../utils/welcomeAirdrop.js';

const ledger=()=>User.db.db.collection('welcome_campaign_ledger');
const noStore=res=>res.set('Cache-Control','no-store');
export function mountWelcomeCampaign(router){
  router.get('/welcome', (req,res)=>{
    noStore(res);
    const c=welcomeCampaign();
    return res.json(c.redeemable?{active:c.active,redeemable:true,deadline:WELCOME_DEADLINE,signup:c.signup,task:c.task,referral:c.referral}:{active:false,redeemable:false});
  });
  router.get('/welcome/self',socialAuthenticate,async(req,res)=>{
    const now=Date.now(), c=welcomeCampaign(process.env,now);
    if(!c.redeemable)return res.json({active:false});
    try{
      const user=await User.findById(req.socialUser._id).select('createdAt referralCode isBanned telegramId').lean();
      if(!user||user.isBanned)return res.status(403).json({error:'account_unavailable'});
      const receipt=await ledger().findOne({_id:WELCOME_CAMPAIGN+':'+String(user._id)});
      const eligible=eligibleWelcomeAccount(user,c,now);
      const query=eligible&&receipt&&!receipt.taskPaid?verifiedWelcomeTaskQuery(user,now):null;
      const taskReady=Boolean(query&&await Task.exists(query));
      return res.json({active:c.active,redeemable:true,eligible,taskReady,needsTelegram:!user.telegramId,
        signupPaid:!!receipt,taskPaid:!!receipt?.taskPaid,inviteCode:user.referralCode||null});
    }catch{return res.status(503).json({error:'campaign_try_again'});}
  });
  router.post('/welcome/claim',socialAuthenticate,async(req,res)=>{
    if(!welcomeCampaign().redeemable)return res.status(409).json({error:'campaign_closed'});
    try{
      const result=await awardWelcome({userId:req.socialUser._id,invite:req.body?.invite,stage:req.body?.stage??'signup',User,Task,ledger:ledger()});
      return res.json(result);
    }catch(e){
      return res.status(e.status||503).json({error:e.status?e.code:'campaign_try_again'});
    }
  });
}
