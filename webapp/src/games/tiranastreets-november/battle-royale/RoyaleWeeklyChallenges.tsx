import {useEffect,useState} from 'react';
import {ROYALE_WEEKLY_EVENT,ROYALE_WEEKLY_KEY,WEEKLY_ROUNDS,WEEKLY_PLACEMENT,
 WEEKLY_SKILL_SECONDS,readRoyaleWeekly,WEEKLY_TURI_PALETTE} from './royaleWeekly.mjs';
import {TURI_WEEKLY_OUTFIT,selectedTuriOutfit,selectTuriOutfit,type TuriOutfit} from '../turiWardrobe.mjs';
import './royale-weekly.css';

export default function RoyaleWeeklyChallenges({onEquip}:{onEquip?:(outfit:TuriOutfit)=>void}){
 const [progress,setProgress]=useState(()=>readRoyaleWeekly());
 const [equipped,setEquipped]=useState(()=>selectedTuriOutfit()===WEEKLY_TURI_PALETTE);
 useEffect(()=>{
  const refresh=()=>{setProgress(readRoyaleWeekly());setEquipped(selectedTuriOutfit()===WEEKLY_TURI_PALETTE);};
  const storage=(event:StorageEvent)=>{if(event.key===ROYALE_WEEKLY_KEY||event.key==null)refresh();};
  globalThis.addEventListener(ROYALE_WEEKLY_EVENT,refresh);
  globalThis.addEventListener('storage',storage);
  globalThis.addEventListener('focus',refresh);
  return ()=>{
   globalThis.removeEventListener(ROYALE_WEEKLY_EVENT,refresh);
   globalThis.removeEventListener('storage',storage);
   globalThis.removeEventListener('focus',refresh);
  };
 },[]);
 const equip=()=>{
  if(!readRoyaleWeekly().unlocked)return;
  const outfit=selectTuriOutfit(WEEKLY_TURI_PALETTE);
  if(outfit===WEEKLY_TURI_PALETTE){setEquipped(true);onEquip?.(outfit);}
 };
 const reset=new Date(progress.resetAt).toLocaleDateString(undefined,{month:'short',day:'numeric',timeZone:'UTC'});
 return <details className="tsc-royale-weekly">
  <summary><span>Weekly challenges</span><small>{progress.unlocked?'Palette unlocked':`${Number(progress.rounds===WEEKLY_ROUNDS)+Number(progress.placed)} / 2`}</small></summary>
  <ul>
   <li><span>Finish {WEEKLY_ROUNDS} Solo Vs AI matches</span><strong>{progress.rounds}/{WEEKLY_ROUNDS}</strong></li>
   <li><span>Reach top {WEEKLY_PLACEMENT} and survive {WEEKLY_SKILL_SECONDS}s</span><strong>{Number(progress.placed)}/1</strong></li>
  </ul>
  <p className="tsc-weekly-time">Resets {reset} at 00:00 UTC · This device only</p>
  <div className="tsc-weekly-reward">
   <div className="tsc-weekly-swatches" aria-hidden="true"><i style={{background:TURI_WEEKLY_OUTFIT.topSwatch}}/><i style={{background:TURI_WEEKLY_OUTFIT.bottomSwatch}}/></div>
   <span>{TURI_WEEKLY_OUTFIT.label}<small>Turi clothing palette</small></span>
   {progress.unlocked&&<button type="button" disabled={equipped} onClick={equip}>{equipped?'Equipped':'Equip'}</button>}
  </div>
 </details>;
}
