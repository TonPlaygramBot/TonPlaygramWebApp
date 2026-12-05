import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

// Opt-in static source census, not a behavioral concurrency or rollout proof.
// A failing row means the boundary must be re-audited; do not restore legacy code
// simply to satisfy this evidence. No server, accounts, requests or database.
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const form = source => source.replace(/\s+/g,' ').trim();
const route = path => 'bot/routes/'+path+'.js';
function between(source,start,end){
  const from=source.indexOf(start);
  assert.notEqual(from,-1,'missing boundary start '+start);
  if(!end)return source.slice(from);
  const to=source.indexOf(end,from+start.length);
  assert.notEqual(to,-1,'missing boundary end '+end);
  return source.slice(from,to);
}
function audit(path,start,end,markers){
 const region=form(start?between(read(path),start,end):read(path));
 let cursor=0;
 for(const marker of markers){
  const next=region.indexOf(form(marker),cursor);
  assert.notEqual(next,-1,path+' changed at '+marker+'; re-audit the wallet boundary');
  cursor=next+form(marker).length;
 }
}

test('Store callers still traverse three paths sharing the same wallet',()=>{
 audit('webapp/src/utils/api.js','export function buyBundle','export function claimPurchase',[
  '/api/account/store-purchase','/api/store/purchase-v2',"/api/store/purchase'"]);
 audit(route('account'),"router.post('/store-purchase'","router.post('/convert-gifts'",[
  'authenticate','User.findOne','canAccessUser(req, sender)','const totalPrice = items.reduce',
  'applyStoreItemDelivery(sender, items)','sender.balance -= totalPrice','sender.transactions.push','await sender.save()']);
 audit(route('store'),'async function handleTpcPurchase',null,[
  'const totalPrice = items.reduce','const balance = resolveUserBalance(user)','applyStoreItemDelivery(user, items)',
  'user.transactions.push','user.balance = balance - totalPrice','await persistUser(user)',
  "router.post('/purchase-v2', authenticate, handleTpcPurchase)","router.post('/purchase', authenticate, handleTpcPurchase)"]);
});
test('account mutations still include transfers, gifting, conversion and deposits',()=>{
 audit(route('account'),"router.post('/send'","router.post('/gift'",[
  'sender.balance -=','receiver.balance =','sender.save()','receiver.save()']);
 audit(route('account'),"router.post('/gift'","router.post('/store-purchase'",[
  'sender.balance -=','await sender.save()','await receiver.save()']);
 audit(route('account'),"router.post('/convert-gifts'","router.post('/transactions'",[
  'await user.save()','await receiver.save()','user.balance = calculateBalance(user)','await user.save()']);
 audit(route('account'),"router.post('/deposit'",null,['user.balance += amount','await user.save()']);
});
test('wallet transfer, deposit and reset span separate write boundaries',()=>{
 audit(route('wallet'),"router.post('/send'","router.post('/deposit'",[
  '$inc: { balance: amount }','sender.balance -= amount','await sender.save()','await receiver.save()',
  'sender.balance += amount','{ $inc: { balance: -amount } }']);
 audit(route('wallet'),"router.post('/deposit'","router.post('/transactions'",[
  '$inc: { balance: amount }','user.balance += amount','await user.save()']);
 audit(route('wallet'),"router.post('/reset'",null,['user.balance = 0','user.transactions = []','await user.save()']);
});
test('reconciliation and profile can still independently set balance or append ledger records',()=>{
 audit('bot/utils/userUtils.js','export function calculateBalance','export async function incrementReferralBonus',[
  'return user.transactions.reduce','export function resolveAccountBalance','return Math.max(safePersisted, safeDerived)']);
 audit(route('account'),"router.post('/balance'","router.post('/send'",[
  'const balance = resolveAccountBalance(user)','user.balance = balance','await user.save()',
  "router.post('/info'",'const balance = resolveAccountBalance(user)','user.balance = balance','await user.save()']);
 audit(route('wallet'),"router.post('/balance'","router.get('/deposit-address'",[
  'const balance = resolveAccountBalance(user)','user.balance = balance','await user.save()']);
 audit(route('profile'),"router.post('/get'","router.post('/by-account'",[
  'const balance = resolveAccountBalance(user)','user.balance = balance','await user.save()']);
 audit(route('profile'),"router.post('/updateBalance'","router.post('/link-google'",[
  '$set: { balance }',"router.post('/addTransaction'",'user.transactions.push(tx)','await user.save()']);
});
test('scheduled and earned credits still have independent positive wallet effects',()=>{
 audit(route('checkin'),null,null,['user.balance += reward','await user.save()']);
 audit(route('airdrop'),"router.post('/grant'",null,[
  'user.balance += amount','await user.save()',"router.post('/grant-all'",'user.balance += amount','await user.save()']);
 audit(route('referral'),"router.post('/claim'","router.get('/list/:code'",[
  'user.balance = (user.balance || 0) + REWARD','inviter.balance = (inviter.balance || 0) + REWARD',
  'await user.save()','await inviter.save()']);
 audit(route('ads'),"router.post('/watch'",null,[
   'user.minedTPC += REWARD','user.transactions.push',"status: 'pending'",'await user.save()',
   "router.post('/quest-watch'",'user.balance += HOURLY_REWARD','await user.save()']);
 audit('bot/utils/miningUtils.js',null,null,[
   'user.balance += reward','export async function claimRewards','await updateMiningRewards(user)',
   'user.balance += amount','user.transactions.push','await user.save()']);
});
test('adjacent rewards can affect derived balance via the existing ledger',()=>{
 audit(route('tasks'),"router.post('/complete'",null,[
   'user.minedTPC += config.reward','user.transactions.push',
   'user.minedTPC += config.reward','user.transactions.push',
   'user.minedTPC += config.reward','user.transactions.push']);
 audit(route('watch'),"router.post('/watch'",null,[
   'user.minedTPC += video.reward','user.transactions.push','await user.save()']);
 audit(route('influencer'),"router.patch('/admin/:id/verify'",null,[
   'user.minedTPC += task.rewardTPC','user.transactions.push','await user.save()']);
});
