import {armorCapacity} from '../shared/equipment.mjs';
import {ammunitionQuote, reserveCapacity} from '../shared/ammunition.mjs';
import {useCallback,useEffect,useRef,useState} from 'react';
import {nearestShop} from '../shared/cityPopulation.mjs';
import {WEAPONS,WEAPON_BY_ID} from '../shared/weapons.mjs';
import {wantedStars} from '../shared/cityLife.mjs';
import {WEAPON_STORE_CATALOG} from '../weaponStoreCatalog.mjs';
import {loadPlatformTpgBalance,PlatformBalanceChanged,PlatformBalanceAccountMismatch,loadWeaponStoreAccount,purchaseWeapon,sandboxCheckoutEnabled,type WeaponStoreAccount} from '../weaponStoreApi';
import type {State,Player} from '../shared/engine.mjs';
import {UPLOADED_WEAPONS} from '../shared/uploadedWeapons.mjs';

export function StreetArsenal({player:p,state,onAction,onOwned,shopAccountId}:{player:Player;state:State;onAction:(a:string)=>boolean|undefined;onOwned:(ids:string[],accountId:string)=>void;shopAccountId?:string|null}) {
 const [filter,setFilter]=useState('all'),[actionMessage,setActionMessage]=useState('');
 const [platform,setPlatform]=useState<{balance:number|null;message:string}>({balance:null,message:''});
 const [checkout,setCheckout]=useState<WeaponStoreAccount|null>(null);
 const [checkoutMessage,setCheckoutMessage]=useState(''),[busy,setBusy]=useState(false);
 const checkoutEpoch=useRef(0),purchaseBusy=useRef(false),grant=useRef(onOwned);
 grant.current=onOwned;
 const refreshCheckout=useCallback(async()=>{
  if(!sandboxCheckoutEnabled||!shopAccountId)return;
  const epoch=++checkoutEpoch.current;
  setCheckout(null);
  try{
   const quote=await loadWeaponStoreAccount();
   if(epoch!==checkoutEpoch.current||quote.accountId!==shopAccountId)return;
   setCheckout(quote);grant.current(quote.ownedWeaponIds,quote.accountId);setCheckoutMessage('');
  }catch(error){
   if(epoch===checkoutEpoch.current)setCheckoutMessage((error as Error).message);
  }
 },[shopAccountId]);
 const balanceRequest=useRef(0);
 const refreshPlatform=useCallback(async()=>{
  const seq=++balanceRequest.current;
  setPlatform({balance:null,message:'Loading TonPlayGram balance…'});
  try{
   const balance=await loadPlatformTpgBalance();
   if(balanceRequest.current===seq)setPlatform({balance,message:''});
  }catch(e){
   if(balanceRequest.current!==seq)return;
   setPlatform({balance:null,message:e instanceof PlatformBalanceChanged?'Account changed. Refresh the wallet balance.':e instanceof PlatformBalanceAccountMismatch?'This sign-in does not match the selected TonPlayGram account. Open Wallet and sign in to the account with your TPG.':'TonPlayGram balance unavailable. Sign in again or open Wallet.'});
  }
 },[]);
 useEffect(()=>{
  void refreshPlatform();void refreshCheckout();
  const refresh=()=>{void refreshPlatform();void refreshCheckout();};
  const storage=(event:StorageEvent)=>{
   if(!event.key||['accountId','googleId','googleProfile','telegramId'].includes(event.key))refresh();
  };
  window.addEventListener('accountUpdated',refresh);
  window.addEventListener('storage',storage);
  return()=>{balanceRequest.current++;checkoutEpoch.current++;window.removeEventListener('accountUpdated',refresh);window.removeEventListener('storage',storage);};
 },[refreshPlatform,refreshCheckout]);
 const shop=nearestShop(state,p),near=!!shop&&!p.carId&&Math.hypot(p.x-shop.x,p.z-shop.z)<=9;
 const canBuy=near&&!p.aircraftId&&!p.arrest&&p.health>0&&!p.finished&&!p.failed&&wantedStars(p.wanted)===0;
 const armorMax=armorCapacity(p),armorPrice=armorMax>100?270:180;
 const equipped=WEAPON_BY_ID.get(p.weapon),quick=ammunitionQuote(equipped,p.inventory[p.weapon],'max');
 const legacyCashShop = !sandboxCheckoutEnabled;
 const cashAvailable = Number.isFinite(p.cash) ? p.cash : 0;
 function restock(action:string){
  if(onAction(action)===true)setActionMessage('');
  else setActionMessage('Ammunition was not purchased. Stand near the shop entrance on foot and try again once the current action finishes.');
 }
 const ammoShopMessage = !legacyCashShop?'TPG ammunition is not yet available. No balance will be charged.': !near?'Walk to a shop entrance on foot to buy ammunition.':
  wantedStars(p.wanted)>0?'Lose your wanted stars before shopping.':
  !canBuy?'Ammunition purchases are unavailable in the current state.':
  !equipped||!p.inventory[p.weapon]||equipped.category==='melee'||equipped.category==='equipment'?'Equip an owned weapon that uses ammunition, or find it in the list below.':
  !quick.rounds?'The equipped weapon’s reserve is full.':
  cashAvailable<quick.price?'Not enough street cash to fill the reserve. A smaller pack may be available below.':'';
 async function buy(sku:string){
  if(!checkout||!canBuy||purchaseBusy.current)return;
  purchaseBusy.current=true;setBusy(true);
  const epoch=checkoutEpoch.current;
  try{
   const account=await purchaseWeapon(checkout,sku);
   if(epoch!==checkoutEpoch.current)return;
   if(account.accountId!==shopAccountId)return;
   grant.current(account.ownedWeaponIds,account.accountId);setCheckout(account);
   setCheckoutMessage('Virtual equipment saved to your test account.');
  }catch(error){
   if(epoch===checkoutEpoch.current)setCheckoutMessage((error as Error).message);
  }finally{purchaseBusy.current=false;setBusy(false);}
 }
 const catalog=new Map(WEAPON_STORE_CATALOG.map(w=>[w.weaponId,w]));
 return <section>
  <p>{near?`${shop.name} · Shop from the open entrance`:'Choose a pistol marker on the city map, then walk to its open entrance.'}</p>
  <p><strong>{platform.balance===null?'—':platform.balance.toLocaleString()} TPG</strong> · TonPlayGram wallet (view only) <span role="status">{platform.message}</span> <button onClick={()=>void refreshPlatform()}>REFRESH WALLET BALANCE</button> <a href="/wallet">OPEN WALLET</a></p>
  {legacyCashShop?<p><strong>${Number.isFinite(p.cash)?cashAvailable.toLocaleString():'—'}</strong> street cash · Ammunition, healing and armor use street cash, not TPG.</p>:<p>Ammo, healing and armor cannot be purchased in this wallet test. Existing practice progress is kept separately and cannot be converted to TPG.</p>}
  {sandboxCheckoutEnabled&&shopAccountId?<p>Test checkout only. {checkout?.balanceTPG!=null?checkout.balanceTPG.toLocaleString()+' TPG available.':''} <button disabled={busy} onClick={()=>void refreshCheckout()}>REFRESH SHOP</button> <span role="status">{checkoutMessage}</span></p>:<p>TPG equipment purchases are unavailable in this shop. You can equip owned items or find equipment in the city.</p>}
  {ammoShopMessage&&<p>{ammoShopMessage}</p>}
  {(actionMessage||p.shopMessage)&&<p role="status">{actionMessage||p.shopMessage}</p>}
  {legacyCashShop&&equipped&&p.inventory[p.weapon]&&!['melee','equipment'].includes(equipped.category)&&<p><button disabled={!canBuy||!quick.rounds||cashAvailable<quick.price} onClick={()=>restock(`buy:ammo:max:${p.weapon}`)}>FILL {equipped.label.toUpperCase()} · +{quick.rounds} · ${quick.price}</button></p>}
  <p>Firearm reserves hold up to 40 magazines; explosives hold 16. Hidden ammunition stashes refill matching weapons without switching your loadout.</p>
  {!near&&<p>Owned weapons can be equipped anywhere.</p>}
  <label>Category <select value={filter} onChange={e=>setFilter(e.target.value)}>{['all',...new Set(WEAPONS.map(w=>w.category))].map(c=><option key={c} value={c}>{c}</option>)}</select></label>
  <div className="tsc-chapters">{WEAPONS.filter(w=>w.id!=='fpsGunAttack'&&(p.inventory[w.id]||catalog.has(w.id))&&(filter==='all'||w.category===filter)).map(w=>{
   const own=p.inventory[w.id],item=catalog.get(w.id),offer=checkout?.items.find(entry=>entry.entitlementId===w.id);
   return <div key={w.id} className="tsc-weapon">{UPLOADED_WEAPONS.some(item=>item.id===w.id)&&<img width="128" height="72" src={`/assets/tirana-streets/weapon-thumbnails/${w.id}.webp`} alt="" loading="lazy"/>}<strong>{w.label}</strong><p>{w.category}{own&&!['melee','equipment'].includes(w.category)?` · ${own.ammo} loaded · ${own.reserve}/${reserveCapacity(w)} reserve`:''}</p>
    {w.id==='c4Charge'&&<p>Aim at a nearby surface, place with FIRE, then use DETONATE.</p>}{w.id==='shahedDrone'&&<p>Aim before launching. Up to two drones can fly at once.</p>}{w.id==='scope4x'&&<p>Automatically adds 4× aim zoom to owned rifles, SMGs and marksman weapons.</p>}{w.id==='armorCarrier'&&<p>Raises body armor capacity to 150.</p>}
    {own&&w.category==='equipment'?<strong>OWNED · ACTIVE</strong>:own?<><button disabled={p.weapon===w.id||p.finished||p.failed} onClick={()=>onAction(`equip:${w.id}`)}>{p.weapon===w.id?'EQUIPPED':'EQUIP'}</button>{legacyCashShop&&!['melee','equipment'].includes(w.category)&&(['mag','box','max'] as const).map(amount=>{const q=ammunitionQuote(w,own,amount);return <button key={amount} disabled={!canBuy||!q.rounds||cashAvailable<q.price} onClick={()=>restock(`buy:ammo:${amount}:${w.id}`)}>{amount==='mag'?'1 MAG':amount==='box'?'3 MAGS':'FILL'} · +{q.rounds} · ${q.price}</button>;})}</>:
     offer?<button disabled={busy||!canBuy||checkout?.balanceTPG==null||checkout.balanceTPG<offer.priceTPG} onClick={()=>void buy(offer.sku)}>BUY · {offer.priceTPG.toLocaleString()} TPG</button>:item&&<span>TPG purchase unavailable</span>}
   </div>;
  })}</div>
  {legacyCashShop&&<p><button disabled={!canBuy||p.health>=100||cashAvailable<90} onClick={()=>onAction('buy:medkit')}>HEAL $90</button> <button disabled={!canBuy||p.armor>=armorMax||cashAvailable<armorPrice} onClick={()=>onAction('buy:armor')}>ARMOR {p.armor}/{armorMax} · ${armorPrice}</button></p>}
  <button onClick={()=>onAction('equip:')}>WALK UNARMED</button>
  <button onClick={()=>onAction('holster')}>{p.weapon?`HOLSTER ${WEAPON_BY_ID.get(p.weapon)?.label||'WEAPON'}`:'DRAW WEAPON'}</button>
 </section>;
}
