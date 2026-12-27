import React,{useEffect,useRef} from 'react';
import './snowRecoveryControls.css';
import type {RecoveryPhase} from './SnowRecovery';
import {SnowRecoveryInput,type RecoveryAction} from './SnowRecoveryInput';
type Props={phase:RecoveryPhase;input:SnowRecoveryInput;speed:number;canMount:boolean};
export default function SnowRecoveryControls({phase,input,speed,canMount}:Props){
 const owned=useRef(new Set<number>());
 useEffect(()=>{const clear=()=>{owned.current.clear();input.clear();};const hidden=()=>{if(document.hidden)clear()};
 window.addEventListener('blur',clear);document.addEventListener('visibilitychange',hidden);
 return()=>{window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',hidden);clear();};},[input]);
 const hold=(action:RecoveryAction,e:React.PointerEvent<HTMLButtonElement>)=>{
  if(e.pointerType==='mouse'&&e.button!==0)return;
  if(!input.press(e.pointerId,action))return;e.preventDefault();owned.current.add(e.pointerId);
  try{e.currentTarget.setPointerCapture(e.pointerId);}catch{input.cancel(e.pointerId);owned.current.delete(e.pointerId);}
 };
 const release=(e:React.PointerEvent<HTMLButtonElement>)=>{if(owned.current.delete(e.pointerId))input.release(e.pointerId);};
 const cancel=(e:React.PointerEvent<HTMLButtonElement>)=>{if(owned.current.delete(e.pointerId))input.cancel(e.pointerId);};
 const button=(label:string,action:RecoveryAction,disabled=false)=> <button type="button" className="snow-recovery-button" disabled={disabled} aria-label={label} onPointerDown={e=>hold(action,e)} onPointerUp={release} onPointerCancel={cancel} onLostPointerCapture={cancel} onContextMenu={e=>e.preventDefault()}>{label}</button>;
 if(phase==='riding')return null;
 return <div className="snow-recovery-ui" role="group" aria-label="Sled recovery">
 <p role="status">{phase==='crashed'?'Wait for the sled to stop':phase==='settled'?'Get back to your feet':phase==='rising'?'Getting up…':phase==='approaching'?'Walk over to your sled':phase==='mounting'?'Getting onto the moving sled…':'Push the sled, then mount while moving.'}</p>
 {phase==='settled'&&button('Get up','stand')}
 {phase==='approaching'&&button('Hold to walk to sled','approach')}
 {['standing','pushing','repositioning'].includes(phase)&&<div className="snow-recovery-buttons">{button('Hold to reposition','reverse')}{button('Hold to push','push')}{button('Mount sled','mount',!canMount||speed<.65)}</div>}
 </div>;
}
