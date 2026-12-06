import {useEffect,useRef,useState} from 'react';
import {royaleVitals,royaleVitalFeedback} from './royaleVitalFeedback.mjs';

const sign=(n:number)=>n>0?`+${n}`:String(n);
export function RoyaleVitals({health,armor,active}:{health?:number;armor?:number;active:boolean}){
 const current=royaleVitals(health,armor);
 const previous=useRef<ReturnType<typeof royaleVitals>|null>(null);
 const token=useRef(0);
 const [cue,setCue]=useState<(NonNullable<ReturnType<typeof royaleVitalFeedback>>&{id:number})|null>(null);
 useEffect(()=>{
  if(!active){previous.current=null;setCue(null);return;}
  const next={health:current.health,armor:current.armor};
  const result=royaleVitalFeedback(previous.current,next);
  // Hold the comparison point until a visible change has accumulated.
  if(!previous.current||result)previous.current=next;
  if(result)setCue({...result,id:++token.current});
 },[active,current.health,current.armor]);
 useEffect(()=>{
  if(!cue)return;
  const timer=window.setTimeout(()=>setCue(null),680);
  return ()=>window.clearTimeout(timer);
 },[cue]);
 return <>
  <div className="tsc-royale-vital-bars">
   <span className={current.health<=25?'is-low':''}>HP {Math.ceil(current.health)}
    <meter aria-label="Health" min={0} max={100} value={current.health}/>
   </span>
   <span className="is-shield">SHIELD {Math.ceil(current.armor)}
    <meter aria-label="Shield" min={0} max={100} value={current.armor}/>
   </span>
  </div>
  {active&&cue&&<output key={cue.id} className={`tsc-royale-vital-cue is-${cue.kind}`} aria-hidden="true">
   {cue.health!==0&&<span>{sign(cue.health)} HP</span>}
   {cue.armor!==0&&<span>{sign(cue.armor)} SHIELD</span>}
  </output>}
 </>;
}
