import { Router } from 'express';
import User from '../models/User.js';
import {issueWelcomeTelegramLink,welcomeTelegramConfig,welcomeTelegramInvitesOpen} from '../services/welcomeTelegramEnrollment.js';
import { verifyRequestedIdentity, sendIdentityError } from '../middleware/accountIdentity.js';
import { claimWelcomeBonus, readWelcomeBonusStatus, welcomeBonusCampaignId, welcomeBonusSelector } from '../services/welcomeBonus.js';

const router = Router();
router.get('/status', async (_req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const campaignId=welcomeBonusCampaignId();
  if(!campaignId)return res.json({state:'closed'});
  try{
    if(User.db.readyState!==1)return res.status(503).json({error:'welcome_bonus_unavailable'});
    const terms=await readWelcomeBonusStatus({db:User.db.db,campaignId});
    if(terms.state==='open')terms.invitesAvailable=await welcomeTelegramInvitesOpen(User.db.db,welcomeTelegramConfig());
    return res.json(terms);
  }catch(error){
    console.error('Welcome Bonus status read failed',error?.name||'Error');
    return res.status(503).json({error:'welcome_bonus_unavailable'});
  }
});

router.post('/invite',async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const config=welcomeTelegramConfig();
  if(!config||!welcomeBonusCampaignId())return res.status(404).json({error:'welcome_invites_unavailable'});
  if(req.body&&Object.keys(req.body).length)return res.status(400).json({error:'invite_body_not_allowed'});
  let claims;
  try{claims=await verifyRequestedIdentity(req);}catch(error){return sendIdentityError(res,error);}
  const selector=welcomeBonusSelector(claims);
  if(!selector)return sendIdentityError(res);
  try{
    if(User.db.readyState!==1)return res.status(503).json({error:'welcome_invites_unavailable'});
    const link=await issueWelcomeTelegramLink({db:User.db.db,config,selector});
    return link?res.json({link}):res.status(409).json({error:'welcome_invite_eligibility_unverified'});
  }catch(error){
    console.error('Welcome Bonus invite failed',error?.name||'Error');
    return res.status(503).json({error:'welcome_invites_unavailable'});
  }
});
// No explicit user ID, grant amount, inviter ID or referral parameter is
// permitted. Amounts and identity come only from trusted server records.
router.post('/claim', async (req,res) => {
  res.setHeader('Cache-Control','no-store');
  const campaignId = welcomeBonusCampaignId();
  if (!campaignId) return res.status(404).json({error:'welcome_bonus_closed'});
  if (req.body && Object.keys(req.body).length)
    return res.status(400).json({error:'welcome_bonus_body_not_allowed'});
  let claims;
  try { claims = await verifyRequestedIdentity(req); }
  catch (error) { return sendIdentityError(res,error); }
  const selector = welcomeBonusSelector(claims);
  if (!selector) return sendIdentityError(res);
  try {
    const connection=User.db;
    if (connection.readyState !== 1) return res.status(503).json({error:'welcome_bonus_unavailable'});
    const result = await claimWelcomeBonus({
      db:connection.db,client:connection.getClient(),usersCollection:User.collection.name,campaignId,selector
    });
    return res.json(result);
  } catch (error) {
    if (error.status===403||error.status===404||error.status===409)
      return res.status(error.status).json({error:error.code});
    console.error('Welcome Bonus claim failed',error?.name || 'Error');
    return res.status(503).json({error:'welcome_bonus_unavailable'});
  }
});
export default router;
