import {armorCapacity} from '../shared/equipment.mjs';
import {ammunitionQuote, reserveCapacity} from '../shared/ammunition.mjs';
import {useCallback,useEffect,useRef,useState} from 'react';
import {nearestShop} from '../shared/cityPopulation.mjs';
import {WEAPONS,WEAPON_BY_ID} from '../shared/weapons.mjs';
import {wantedStars} from '../shared/cityLife.mjs';
import {WEAPON_STORE_CATALOG} from '../weaponStoreCatalog.mjs';
import {isHiddenDroneOffering} from './droneOffering';
import {loadPlatformTpgBalance,PlatformBalanceChanged,loadWeaponStoreAccount,purchaseWeapon,type WeaponStoreAccount} from '../weaponStoreApi';
import type {State,Player} from '../shared/engine.mjs';
import {UPLOADED_WEAPONS} from '../shared/uploadedWeapons.mjs';

export function StreetArsenal({player:p,state,onAction,onOwned}:{player:Player;state:State;onAction:(a:string)=>void;onOwned:(ids:string[])=>void}) {
 const [filter,setFilter]=useState('all'),[account,setAccount]=useState<WeaponStoreAccount|null>(null),[message,setMessage]=useState('Loading your TPG account…'),[busy,setBusy]=useState('');
 const [platform,setPlatform]=useState<{balance:number|null;message:string}>({balance:null,message:''});
 const balanceRequest=useRef(0);
 const refreshPlatform=useCallback(async()=>{
  const seq=++balanceRequest.current;
  setPlatform({balance:null,message:'Loading TonPlayGram balance…'});
  try{
   const balance=await loadPlatformTpgBalance();
   if(balanceRequest.current===seq)setPlatform({balance,message:''});
  }catch(e){
   if(balanceRequest.current!==seq)return;
   setPlatform({balance:null,message:e instanceof PlatformBalanceChanged?'Account changed. Refresh the wallet balance.':'TonPlayGram balance unavailable. Sign in again or open Wallet.'});
  }
 },[]);
 useEffect(()=>{
  void refreshPlatform();
  const refresh=()=>{void refreshPlatform();};
  const storage=(event:StorageEvent)=>{
   if(!event.key||['accountId','googleId','googleProfile','telegramId'].includes(event.key))refresh();
  };
  window.addEventListener('accountUpdated',refresh);
  window.addEventListener('storage',storage);
  return()=>{balanceRequest.current++;window.removeEventListener('accountUpdated',refresh);window.removeEventListener('storage',storage);};
 },[refreshPlatform]);
 const locked=useRef(false),mounted=useRef(true),grant=useRef(onOwned);grant.current=onOwned;
 useEffect(()=>{mounted.current=true;void refresh();return()=>{mounted.current=false;};},[]);
 async function refresh(){try{const a=await loadWeaponStoreAccount();if(mounted.current){setAccount(a);grant.current(a.ownedWeaponIds);setMessage('TPG equipment is saved to your account.');}}catch(e){if(mounted.current)setMessage((e as Error).message);}}
 const shop=nearestShop(state,p),near=!!shop&&!p.carId&&Math.hypot(p.x-shop.x,p.z-shop.z)<=9;
 const canBuy=near&&!p.aircraftId&&!p.arrest&&p.health>0&&!p.finished&&!p.failed&&wantedStars(p.wanted)===0;
 const armorMax=armorCapacity(p),armorPrice=armorMax>100?270:180;
 const equipped=WEAPON_BY_ID.get(p.weapon),quick=ammunitionQuote(equipped,p.inventory[p.weapon],'max');
 async function buy(itemId:string){
  if(locked.current||!canBuy||!account)return;locked.current=true;setBusy(itemId);
  try{const receipt=await purchaseWeapon(itemId);grant.current(receipt.ownedWeaponIds);if(mounted.current){setAccount(receipt);setMessage('Purchase complete. Equipment saved to your account.');}}
  catch(e){if(mounted.current){setMessage((e as Error).message);const current=(e as {account?:WeaponStoreAccount}).account;if(current){setAccount(current);grant.current(current.ownedWeaponIds);}else if((e as {code?:string}).code==='ALREADY_OWNED')void refresh();}}
  finally{locked.current=false;if(mounted.current)setBusy('');}
 }
 const catalog=new Map(WEAPON_STORE_CATALOG.filter(w=>!isHiddenDroneOffering(w.weaponId)).map(w=>[w.weaponId,w]));
 return <section>
  <p>{near?`${shop.name} · Shop from the open entrance`:'Choose a pistol marker on the city map, then walk to its open entrance.'}</p>
  <p><strong>{platform.balance===null?'—':platform.balance.toLocaleString()} TPG</strong> · TonPlayGram wallet <span role="status">{platform.message}</span> <button onClick={()=>void refreshPlatform()}>REFRESH WALLET BALANCE</button></p>
  <p>{account&&<><strong>{account.balanceTPG.toLocaleString()} TPG</strong> available to spend here · </>}<strong>${p.cash}</strong> street cash for ammunition, healing and armor.</p>
  <p role="status">{message}</p>{p.shopMessage&&<p role="status">{p.shopMessage}</p>}
  {equipped&&!isHiddenDroneOffering(equipped.id)&&p.inventory[p.weapon]&&!['melee','equipment'].includes(equipped.category)&&<p><button disabled={!canBuy||!quick.rounds||p.cash<quick.price} onClick={()=>onAction(`buy:ammo:max:${p.weapon}`)}>FILL {equipped.label.toUpperCase()} · +{quick.rounds} · ${quick.price}</button></p>}
  <p>Firearm reserves hold up to 40 magazines; explosives hold 16. Hidden ammunition stashes refill matching weapons without switching your loadout.</p>{account&&<button disabled={!!busy} onClick={()=>void refresh()}>REFRESH SHOP BALANCE</button>}
  {!near&&<p>Owned weapons can be equipped anywhere.</p>}{wantedStars(p.wanted)>0&&<p>Lose your wanted stars before shopping.</p>}
  <label>Category <select value={filter} onChange={e=>setFilter(e.target.value)}>{['all',...new Set(WEAPONS.filter(w=>!isHiddenDroneOffering(w.id)).map(w=>w.category))].map(c=><option key={c} value={c}>{c}</option>)}</select></label>
  <div className="tsc-chapters">{WEAPONS.filter(w=>!isHiddenDroneOffering(w.id)&&w.id!=='fpsGunAttack'&&(p.inventory[w.id]||catalog.has(w.id))&&(filter==='all'||w.category===filter)).map(w=>{
   const own=p.inventory[w.id],item=catalog.get(w.id);
   return <div key={w.id} className="tsc-weapon">{UPLOADED_WEAPONS.some(item=>item.id===w.id)&&<img width="128" height="72" src={`/assets/tirana-streets/weapon-thumbnails/${w.id}.webp`} alt="" loading="lazy"/>}<strong>{w.label}</strong><p>{w.category}{own&&!['melee','equipment'].includes(w.category)?` · ${own.ammo} loaded · ${own.reserve}/${reserveCapacity(w)} reserve`:''}</p>
    {w.id==='c4Charge'&&<p>Aim at a nearby surface, place with FIRE, then use DETONATE.</p>}{w.id==='shahedDrone'&&<p>Aim before launching. Up to two drones can fly at once.</p>}{w.id==='scope4x'&&<p>Automatically adds 4× aim zoom to owned rifles, SMGs and marksman weapons.</p>}{w.id==='armorCarrier'&&<p>Raises body armor capacity to 150. Refill plates with street cash below.</p>}
    {own&&w.category==='equipment'?<strong>OWNED · ACTIVE</strong>:own?<><button disabled={p.weapon===w.id||p.finished||p.failed} onClick={()=>onAction(`equip:${w.id}`)}>{p.weapon===w.id?'EQUIPPED':'EQUIP'}</button>{!['melee','equipment'].includes(w.category)&&(['mag','box','max'] as const).map(amount=>{const q=ammunitionQuote(w,own,amount);return <button key={amount} disabled={!canBuy||!q.rounds||p.cash<q.price} onClick={()=>onAction(`buy:ammo:${amount}:${w.id}`)}>{amount==='mag'?'1 MAG':amount==='box'?'3 MAGS':'FILL'} · +{q.rounds} · ${q.price}</button>;})}</>:
     item&&<button disabled={!canBuy||!account||!!busy||account.balanceTPG<item.priceTPG} onClick={()=>void buy(item.id)}>{busy===item.id?'PROCESSING…':`BUY · ${item.priceTPG.toLocaleString()} TPG`}</button>}
   </div>;
  })}</div>
  <p><button disabled={!canBuy||p.health>=100||p.cash<90} onClick={()=>onAction('buy:medkit')}>HEAL $90</button> <button disabled={!canBuy||p.armor>=armorMax||p.cash<armorPrice} onClick={()=>onAction('buy:armor')}>ARMOR {p.armor}/{armorMax} · ${armorPrice}</button></p>
  <button onClick={()=>onAction('equip:')}>WALK UNARMED</button>
  <button onClick={()=>onAction('holster')}>{p.weapon?`HOLSTER ${WEAPON_BY_ID.get(p.weapon)?.label||'WEAPON'}`:'DRAW WEAPON'}</button>
 </section>;
}
