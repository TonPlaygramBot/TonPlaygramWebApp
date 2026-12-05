import {isSignedShopEconomy} from './street-career/virtualWalletPolicy.mjs';
import {validSandboxShopAccount} from './street-career/sandboxCareerStorage.mjs';
const CHECKOUT='/api/store/tirana-streets/checkout';
const SKU=/^tirana-[A-Za-z0-9_-]{1,64}$/;
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const keyFor=(session,sku)=>'tirana-checkout-v1:'+encodeURIComponent(session)+':'+sku;

export function createTiranaVirtualCheckout({get,post,sessionId,storage,uuid}){
 function ensureSession(session){
  if(!session||session!==sessionId())throw new Error('Account changed. Reopen the shop.');
 }
 async function quote(){
  const session=sessionId();
  if(!session)throw new Error('Sign in to the TonPlayGram account before opening checkout.');
  const reply=await get(CHECKOUT);
  ensureSession(session);
  if(reply?.error||!isSignedShopEconomy(reply?.economy)||!validSandboxShopAccount(reply?.accountId)||!Array.isArray(reply?.items)||!Array.isArray(reply?.owned)||
    !(reply.spendable===null||(Number.isFinite(reply.spendable)&&reply.spendable>=0)))throw new Error('TPG checkout is unavailable.');
  const items=reply.items.filter(item=>typeof item?.sku==='string'&&SKU.test(item.sku)&&
    typeof item.entitlementId==='string'&&Number.isSafeInteger(item.priceTPG)&&item.priceTPG>0);
  const owned=new Set(reply.owned);
  return {session,accountId:reply.accountId,balanceTPG:reply.spendable,items,ownedWeaponIds:items.filter(item=>owned.has(item.sku)).map(item=>item.entitlementId)};
 }
 async function buy(account,sku){
  const session=account.session;
  ensureSession(session);
  const item=account.items.find(entry=>entry.sku===sku);
  if(!item||account.balanceTPG===null)throw new Error('This choice is unavailable.');
  const key=keyFor(session,sku);
  let pending;
  try{
   pending=JSON.parse(storage.getItem(key)??'null');
   if(pending&&(!UUID.test(pending.requestId)||!Number.isSafeInteger(pending.expectedPriceTPG)))
     throw new Error('Invalid retry reference');
   if(!pending){
    pending={requestId:uuid(),expectedPriceTPG:item.priceTPG};
    if(!UUID.test(pending.requestId))throw new Error('Invalid purchase reference');
    storage.setItem(key,JSON.stringify(pending));
   }
  }catch{throw new Error('Checkout requires storage to prevent duplicate purchases.');}
  const response=await post(CHECKOUT+'/purchase',{sku,...pending});
  ensureSession(session);
  if(response?.error==='price_changed'){
   try{storage.removeItem(key)}catch{ /* keep the reference if persistence fails */ }
   throw new Error('Price changed. Refresh the shop before trying again.');
  }
  const receipt=response?.receipt;
  if(response?.error||receipt?.requestId!==pending.requestId||receipt?.sku!==sku||receipt?.entitlementId!==item.entitlementId||
     receipt?.priceTPG!==pending.expectedPriceTPG||!Number.isFinite(response.balance)||response.balance<0){
   throw new Error('Purchase not confirmed. Refresh or retry the same purchase.');
  }
  // Restore from signed server-owned gear; never equate a network reply or a local save with delivery.
  const refreshed=await quote();
  ensureSession(session);
  if(refreshed.accountId!==account.accountId||!refreshed.ownedWeaponIds.includes(item.entitlementId))
   throw new Error('Purchase not confirmed. Retry the same purchase.');
  try{storage.removeItem(key)}catch{ /* replay remains idempotent */ }
  return refreshed;
 }
 return {quote,buy};
}
