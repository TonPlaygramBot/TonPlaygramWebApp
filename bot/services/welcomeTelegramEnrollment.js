import {createHash,createHmac} from 'node:crypto';
import {verifyTelegramInitData} from '../middleware/auth.js';

const idOk=value=>typeof value==='string'&&/^[a-z0-9][a-z0-9-]{0,63}$/.test(value);
const codeOk=value=>typeof value==='string'&&/^w2_[A-Za-z0-9_-]{32}$/.test(value);
const positive=value=>Number.isSafeInteger(value)&&value>0;
const dateOk=value=>value instanceof Date&&Number.isFinite(value.getTime());
const digest=parts=>createHash('sha256').update(JSON.stringify(parts)).digest('hex');
const accountKey=(campaign,accountId)=>digest([campaign,accountId]);
const inviteKey=(campaign,code)=>digest([campaign,code]);
const proofReady=(row,campaign,now)=>row?.signedJoin===true&&row.ledgerResolved===true&&
  dateOk(row.joinedAt)&&row.joinedAt<=now&&row.joinedAt<campaign.endsAt&&
  (row.joinedAt>=campaign.startsAt||campaign.includeExisting===true);

export function welcomeTelegramConfig(env=process.env) {
  if(env.WELCOME_BONUS_TELEGRAM_SIGNUP_ENABLED!=='true'||!idOk(env.WELCOME_BONUS_CAMPAIGN_ID)||
    !env.BOT_TOKEN||!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(env.WELCOME_BONUS_TELEGRAM_BOT??''))return null;
  const raw=env.WELCOME_TELEGRAM_INVITE_KEY;
  if(!/^[A-Za-z0-9_-]{43}$/.test(raw??''))return null;
  const key=Buffer.from(raw,'base64url');
  if(key.length!==32||key.toString('base64url')!==raw)return null;
  return {campaignId:env.WELCOME_BONUS_CAMPAIGN_ID,botToken:env.BOT_TOKEN,bot:env.WELCOME_BONUS_TELEGRAM_BOT,key};
}
export function isWelcomeTelegramLaunch(initData,config,telegramId,now=Date.now()) {
  if(!config||!positive(telegramId))return false;
  const data=verifyTelegramInitData(initData,config.botToken,{now,maxAgeSeconds:3600});
  return !!data&&JSON.parse(data.user).id===telegramId;
}
async function campaignAt(db,config,now,session) {
  if(!config||!dateOk(now))return null;
  const c=await db.collection('welcome_bonus_campaigns').findOne({_id:config.campaignId},{session});
  if(c?.state!=='open'||c.termsApproved!==true||![c.startsAt,c.endsAt,c.claimEndsAt].every(dateOk)||
    !(c.startsAt<c.endsAt&&c.endsAt<=c.claimEndsAt&&now>=c.startsAt&&now<c.endsAt)||
    ![c.joinAmount,c.inviteAmount,c.cap].every(positive)||!Number.isSafeInteger(c.credited)||c.credited<0||
    c.credited>=c.cap)return null;
  return c;
}
export async function welcomeTelegramInvitesOpen(db,config,now=new Date()) {
  return Boolean(await campaignAt(db,config,now));
}

// Replay returns the same campaign-scoped link; raw identity and HMAC key never
// leave the server. Link creation does not send Telegram messages or credit TPG.
export async function issueWelcomeTelegramLink({db,config,selector,now=new Date()}) {
  const campaign=await campaignAt(db,config,now);
  if(!campaign||!positive(selector?.telegramId)||selector.googleId!=null)return null;
  const user=await db.collection('users').findOne({telegramId:selector.telegramId,isBanned:{$ne:true},isSystem:{$ne:true}},
    {projection:{_id:1,accountId:1}});
  if(!user?.accountId)return null;
  const proof=await db.collection('welcome_bonus_eligibility').findOne({_id:accountKey(campaign._id,user.accountId),campaignId:campaign._id,accountId:user.accountId});
  if(!proofReady(proof,campaign,now))return null;
  const code='w2_'+createHmac('sha256',config.key)
    .update(JSON.stringify([campaign._id,String(user._id)])).digest().subarray(0,24).toString('base64url');
  await db.collection('welcome_bonus_telegram_invites').updateOne(
    {_id:inviteKey(campaign._id,code),campaignId:campaign._id,inviterAccountId:user.accountId},
    {$setOnInsert:{createdAt:now},$set:{expiresAt:campaign.endsAt}},{upsert:true});
  return 'https://t.me/'+config.bot+'?startapp=welcome_'+code;
}

// Based on the older signed provisioning draft. No public endpoint can backfill
// a first join; the callback owns the fresh insert and proof in one transaction.
export async function saveWelcomeTelegramAccount({
  db,connection,makeUser,config,initData,telegramId,now=new Date()
}) {
  if(!positive(telegramId)||!config||!dateOk(now)||!connection?.transaction)throw new Error('welcome_signup_unavailable');
  const data=verifyTelegramInitData(initData,config.botToken,{now:now.getTime(),maxAgeSeconds:3600});
  if(!data||JSON.parse(data.user).id!==telegramId)throw new Error('welcome_signup_not_verified');
  const code=(data.start_param||'').match(/^welcome_(w2_[A-Za-z0-9_-]{32})$/)?.[1];
  let user;
  await connection.transaction(async session=>{
    user=undefined;
    const campaign=await campaignAt(db,config,now,session);
    const fresh=makeUser();
    if(!fresh?.isNew||fresh.telegramId!==telegramId||fresh.googleId!=null||!fresh.accountId)
      throw new Error('welcome_signup_not_new');
    await fresh.save({session});
    user=fresh;
    if(!campaign)return;
    const identities=db.collection('welcome_bonus_telegram_first_joins');
    const joinKey=digest([campaign._id,'telegram',telegramId]);
    const first=await identities.updateOne({_id:joinKey},{$setOnInsert:{campaignId:campaign._id,accountId:fresh.accountId,joinedAt:now}},{upsert:true,session});
    // A deletion/recreation cannot earn the campaign again under a new UID.
    if(first.upsertedCount!==1)return;
    const proofs=db.collection('welcome_bonus_eligibility');
    const row={_id:accountKey(campaign._id,fresh.accountId),campaignId:campaign._id,accountId:fresh.accountId,
      signedJoin:true,joinedAt:now,ledgerResolved:true,joinPreviouslyCredited:false,invitePreviouslyCredited:false,
      source:'atomic-first-telegram-registration'};
    let issuer;
    if(codeOk(code)){
      const invite=await db.collection('welcome_bonus_telegram_invites').findOne(
        {_id:inviteKey(campaign._id,code),campaignId:campaign._id,createdAt:{$lte:now},expiresAt:{$gt:now}},{session});
      if(invite?.inviterAccountId&&invite.inviterAccountId!==fresh.accountId){
        const old=await db.collection('users').findOne({accountId:invite.inviterAccountId,isBanned:{$ne:true},isSystem:{$ne:true}},{session,projection:{_id:1}});
        const proof=await proofs.findOne({_id:accountKey(campaign._id,invite.inviterAccountId),campaignId:campaign._id,accountId:invite.inviterAccountId},{session});
        if(old&&proofReady(proof,campaign,now)&&proof.joinedAt<now){
          issuer=proof;
          row.verifiedAttribution=true;row.attributedInviterAccountId=proof.accountId;
        }
      }
    }
    await proofs.insertOne(row,{session});
    if(issuer){
      await proofs.updateOne({_id:issuer._id,qualifyingFriendAccountId:{$exists:false}},
        {$set:{qualifyingFriendAccountId:fresh.accountId}},{session});
    }
  });
  if(!user)throw new Error('welcome_signup_commit_missing');
  user.$session(null);
  return user;
}
