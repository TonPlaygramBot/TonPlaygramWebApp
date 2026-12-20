import React, { useEffect, useId, useRef, useState } from 'react';
import { ChevronsUp, ChevronLeft, ChevronRight, CirclePause, Package, Rocket, Shield, TriangleAlert, Wind, Wrench, Zap } from 'lucide-react';
import {DRIFT_TIERS, driftTier} from './arcadeRules.mjs';
import {pedalAt,pedalLayout,readSteeringGas,steeringGasOwner,steeringStickInput,type Pedal,type SteeringProfile} from './heldRaceInput.mjs';
import {RUSH,type RushStatus} from './rocketRush.mjs';
import type {RaceItemCues, RaceItemKind} from './raceItems.mjs';
type Contact = {
  key:string; value:number|boolean; startY:number; sliding?:boolean;
  pedal?:Pedal; layout?:ReturnType<typeof pedalLayout>;
};
const pickupIcons={rocket:Rocket,shield:Shield,boost:Zap,hazard:TriangleAlert,tireRepair:Wrench};
type Props = { rush?:RushStatus; steeringProfile?:SteeringProfile; showPickups?:boolean; hold: (id:string,key:string,value:number|boolean)=>void; release:(id:string)=>void; boost:number; drifting?:boolean; driftCharge?:number; turbo?:number; boostEvent?:number; reversing?:boolean; disabled?:boolean; raceItem?:RaceItemKind|null; itemShield?:number; tireDamage?:number; raceItemCues?:RaceItemCues };

/** Tirana Streets-style analogue steering stick plus independent pedals.
 * Screen movement maps directly to steering: visually left is left and right is
 * right. Sliding the stick visually upward also engages drift. */
export function KartControls({hold,release,rush,showPickups=true,steeringProfile='balanced',boost,drifting,driftCharge=0,turbo=0,boostEvent=0,reversing=false,disabled=false,raceItem=null,itemShield=0,tireDamage=0,raceItemCues}:Props) {
  const driftStatusId = useId(),pedalHelpId=useId();
  const brakeButton=useRef<HTMLButtonElement>(null),gasButton=useRef<HTMLButtonElement>(null);
  const pointers=useRef(new Map<number,Contact>());
  const stickOwner=useRef<number|null>(null),stickKnob=useRef<HTMLSpanElement>(null);
  const stickDrift=useRef(false);
  const [steeringGas,setSteeringGas]=useState(readSteeringGas);
  const stickPedal=useRef<'gas'|'coast'|'off'>('off');
  const feedback=useRef<'gas'|'coast'|'off'>('off');
  const [assist,setAssist]=useState<'gas'|'coast'|'off'>('off');
  const assisting=assist==='gas';
  const callbacks = useRef({hold,release}); callbacks.current = {hold,release};
  const [pressed,setPressed] = useState<string[]>([]);
  const syncGas=()=>{
    let next=stickOwner.current!==null&&!disabled?stickPedal.current:'off';
    // A pedal touch owns the full gesture, including its neutral strip.
    for(const contact of pointers.current.values())if(contact.pedal)next='off';
    if(next===feedback.current)return;
    if(next==='gas')callbacks.current.hold(steeringGasOwner,'throttle',true);
    else if(feedback.current==='gas')callbacks.current.release(steeringGasOwner);
    feedback.current=next;
    setAssist(next);
  };
  const publish = () => {
    syncGas();
    setPressed([...pointers.current.values()].map(p=>p.key+':'+p.value));
  };
  const resetStick=()=>{
    if(stickOwner.current!==null){callbacks.current.release(`control:${stickOwner.current}`);callbacks.current.release(`gesture:${stickOwner.current}`);}
    stickOwner.current=null;
    stickDrift.current=false;
    stickPedal.current='off';
    syncGas();
    if(stickKnob.current){
      stickKnob.current.style.transform='translate(0px,0px)';
      stickKnob.current.parentElement?.style.removeProperty('--rack-angle');
      delete stickKnob.current.dataset.drift;
    }
  };
  const finish = (id:number,cancelled=false) => {
    const contact=pointers.current.get(id);
    if(!contact)return;
    // An interrupted pedal gesture or reversing should not launch the kart
    // forward. A fresh stick contact (or manual gas) is needed to drive again.
    if(contact.pedal&&(cancelled||reversing))stickPedal.current='off';
    callbacks.current.release(`control:${id}`);callbacks.current.release(`gesture:${id}`);
    pointers.current.delete(id); publish();
  };
  const clear=()=>{
    resetStick();
    for (const id of pointers.current.keys()) {callbacks.current.release(`control:${id}`);callbacks.current.release(`gesture:${id}`);}
    pointers.current.clear();setPressed([]);
  };
  useEffect(()=>{
    const hide=()=>{if(document.hidden)clear();};
    window.addEventListener('blur',clear);
    window.addEventListener('pagehide',clear);
    window.addEventListener('orientationchange',clear);
    document.addEventListener('visibilitychange',hide);
    if(disabled)clear();
    else setSteeringGas(readSteeringGas());
    return ()=>{
      clear();
      window.removeEventListener('blur',clear);
      window.removeEventListener('pagehide',clear);
      window.removeEventListener('orientationchange',clear);
      document.removeEventListener('visibilitychange',hide);
    };
  },[disabled]);
  useEffect(()=>{resetStick();},[steeringProfile,steeringGas]);
  useEffect(()=>{
    // Reverse can also originate from a keyboard while a thumb is steering.
    if(reversing){
      stickPedal.current='off';
      syncGas();
    }
  },[reversing]);
  useEffect(()=>{
    if(!showPickups||!raceItem){for(const [id,p] of pointers.current){if(p.key==='useItem')finish(id);}}
  },[raceItem,showPickups]);
  const moveStick=(e:React.PointerEvent<HTMLDivElement>)=>{
    if(disabled||stickOwner.current!==e.pointerId)return;
    const rect=e.currentTarget.getBoundingClientRect(),radius=Math.min(rect.width,rect.height)*.39;
    if(radius<=0)return;
    const dx=e.clientX-rect.left-rect.width/2,dy=e.clientY-rect.top-rect.height/2;
    const distance=Math.hypot(dx,dy),scale=distance>radius?radius/distance:1;
    const x=dx*scale/radius,y=dy*scale/radius;
    // The thumb can move straight up to drift without losing steering lock.
    // Clamp the drawn knob to its circle and evaluate each axis independently.
    const steer=steeringStickInput(dx/radius,steeringProfile);
    // The knob follows the raw thumb, the rim shows the shaped steering value.
    e.currentTarget.style.setProperty('--rack-angle',`${steer*66}deg`);
    callbacks.current.hold(`control:${e.pointerId}`,'steer',steer);
    if(stickPedal.current!=='off'){
      const coast=dy>radius*(stickPedal.current==='coast' ? .32 : .60);
      stickPedal.current=coast?'coast':'gas';
      syncGas();
    }
    const slide=dy < -radius*(stickDrift.current ? .36 : .62);
    if(slide!==stickDrift.current){
      stickDrift.current=slide;
      if(stickKnob.current)stickKnob.current.dataset.drift=String(slide);
      if(slide)callbacks.current.hold(`gesture:${e.pointerId}`,'drift',true);
      else callbacks.current.release(`gesture:${e.pointerId}`);
    }
    if(stickKnob.current)stickKnob.current.style.transform=`translate(${x*radius*.8}px,${y*radius*.8}px)`;
  };
  const endStick=(e:React.PointerEvent<HTMLDivElement>)=>{if(stickOwner.current===e.pointerId)resetStick();};
  const touch = (key:string,value:number|boolean) => ({
    onPointerDown:(e:React.PointerEvent<HTMLButtonElement>)=>{
      if(disabled || (e.pointerType==='mouse' && e.button!==0))return;
      e.preventDefault(); e.currentTarget.setPointerCapture(e.pointerId);
      const p:Contact={key,value,startY:e.clientY};
      if(key==='throttle'||key==='brake'){
        p.pedal=key;
        p.layout=pedalLayout(brakeButton.current?.getBoundingClientRect(),gasButton.current?.getBoundingClientRect());
      }
      pointers.current.set(e.pointerId,p);
      hold(`control:${e.pointerId}`,key,value);publish();
    },
    onPointerMove:(e:React.PointerEvent<HTMLButtonElement>)=>{
      const p=pointers.current.get(e.pointerId);
      if(disabled||!p?.pedal)return;
      const next=pedalAt(p.layout??null,p.pedal,e.clientX,e.clientY);
      if(next!==p.pedal){
        // Keep the original capture and transfer only this thumb's input.
        // Start a fresh vertical gesture when returning to the accelerator.
        if(p.sliding)release(`gesture:${e.pointerId}`);
        p.sliding=false;
        p.key=p.pedal=next;
        p.startY=e.clientY;
        if(next==='coast')release(`control:${e.pointerId}`);
        else hold(`control:${e.pointerId}`,next,true);
        publish();
        return;
      }
      const slide=next==='throttle'&&e.clientY<p.startY-(p.sliding?16:30);
      if(slide===Boolean(p.sliding))return;
      p.sliding=slide;
      if(slide)hold(`gesture:${e.pointerId}`,'boost',true);
      else release(`gesture:${e.pointerId}`);
      publish();
    },
    onPointerUp:(e:React.PointerEvent<HTMLButtonElement>)=>finish(e.pointerId),
    onPointerCancel:(e:React.PointerEvent<HTMLButtonElement>)=>finish(e.pointerId,true),
    onLostPointerCapture:(e:React.PointerEvent<HTMLButtonElement>)=>finish(e.pointerId,true)
  });
  const active=(key:string,value:number|boolean=true)=>pressed.includes(key+':'+value)?' is-active':'';
  const boostHeld=[...pointers.current.values()].some(p=>p.sliding);
  const pedal=active('brake')?'brake':active('throttle')?'gas':active('coast')?'coast':assist==='off'?undefined:assist;
  const energy=Math.round(Math.max(0,Math.min(100,boost)));
  const label=turbo>0?'TURBO':'BOOST';
  const charge=drifting && Number.isFinite(driftCharge)?Math.max(0,driftCharge):0;
  const tier=driftTier(charge);
  const tierLabel=['','MINI','SUPER','ROYAL'][tier];
  const chargePercent=Math.round(Math.min(100,charge/DRIFT_TIERS[DRIFT_TIERS.length-1]*100));
  const itemLabel=raceItem==='rocket'?'SHOOT':raceItem==='tireRepair'?'REPAIR':raceItem==='hazard'?'TRAP':raceItem?.toUpperCase()||'PICKUP';
  const itemAction=raceItem==='rocket'?'Shoot arcade pickup':raceItem==='tireRepair'?'Repair punctured tires':raceItem==='hazard'?'Drop virtual tire trap':raceItem?`Use ${raceItem} pickup`:'Collect a race pickup';
  const warning=raceItemCues?.incoming;
  const threat=warning?raceItemCues?.side:raceItemCues?.aim;
  const rushAlert=rush&&(rush.cue==='counter'?'PERFECT · TURBO':
    threat?(threat==='front'?'FRONT':'REAR')+' · '+(itemShield?'GUARDED':rush.recharge?'DODGE':warning?'SHIELD':'AIMING'):
    rush.cue==='pass'?'PASS · TURBO':rush.cue==='hit'?'HIT +1':rush.cue==='blocked'?'BLOCKED':
    rush.chase>0?'PASS · '+rush.chase.toFixed(1)+'s':rush.hits+' / '+RUSH.goal+' HITS');
  const reload=rush&&rush.reload>0?rush.reload.toFixed(1)+'s':'WAIT';
  const ItemIcon=raceItem&&pickupIcons[raceItem]||Package;
  return <div className="kart-controls" aria-label="Kart driving controls" data-pedal={pedal}>
    <span className="kart-drift-status" id={pedalHelpId}>Slide between gas and brake. The middle coasts. Press drift directly to drift.</span>
    {pedal&&<span className="kart-pedal-track" aria-hidden="true"><i/></span>}
    <div className="kart-steering-stick" role="group" aria-label={steeringGas?'Steering joystick, hold for gas, pull down to coast, slide up to drift':'Steering joystick; slide up to drift'}
      onPointerDown={e=>{
        if(disabled||stickOwner.current!==null||(e.pointerType==='mouse'&&e.button!==0))return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        stickOwner.current=e.pointerId;
        stickPedal.current=steeringGas&&!reversing?'gas':'off';
        moveStick(e);
      }}
      onPointerMove={moveStick} onPointerUp={endStick} onPointerCancel={endStick} onLostPointerCapture={endStick}>
      <ChevronLeft size={18} aria-hidden="true"/>
      <ChevronRight size={18} aria-hidden="true"/>
      <span ref={stickKnob} aria-hidden="true"><ChevronsUp size={22}/></span>
      {steeringGas&&<small aria-hidden="true" data-powered={assisting}>AUTO</small>}
    </div>
    <button ref={brakeButton} aria-describedby={pedalHelpId} disabled={disabled} className={`kart-brake kart-center-control${active('brake')}`} {...touch('brake',true)} aria-label="Brake; keep held after stopping to reverse"><CirclePause size={19} aria-hidden="true"/>{reversing?'REV':'BRAKE'}</button>
    <div className="kart-right-controls">
      {rush&&<div className="kart-rush" role="group" aria-label="Rocket Rush">
        <span role="status" data-urgent={!!threat&&!itemShield}>{rushAlert}</span>
        <button disabled={disabled||!rush.ready} {...touch('shootBack',true)} data-lined={raceItemCues?.rearClear}
          aria-label="Shoot rear rocket" aria-keyshortcuts="B" onClick={e=>{if(!e.detail)hold('rush:rear','shootBack',true);}}>
          <Rocket size={19} aria-hidden/>{rush.ready?'BACK':reload}
        </button>
        <button disabled={disabled||!rush.ready} {...touch('useItem',true)} data-lined={raceItemCues?.frontClear}
          aria-label="Shoot rocket" aria-keyshortcuts="E" onClick={e=>{if(!e.detail)hold('rush:shot','useItem',true);}}>
          <Rocket size={19} aria-hidden/>{rush.ready?'FRONT':reload}
        </button>
        <button disabled={disabled||rush.recharge>0} {...touch('shield',true)}
          aria-label="Raise shield" aria-keyshortcuts="Q" data-armed={rush.armed||itemShield>0}
          onClick={e=>{if(!e.detail)hold('rush:shield','shield',true);}}>
          <Shield size={19} aria-hidden/>{itemShield>0?'ON':rush.recharge>0?rush.recharge.toFixed(1)+'s':'SHIELD'}
        </button>
      </div>}
      {!rush&&showPickups&&(warning||tireDamage>0)&&!disabled&&<span className="kart-item-warning" role="status">
        {warning?'INCOMING ROCKET'+' · '+(itemShield>0?'SHIELD ACTIVE':raceItem==='shield'?'USE SHIELD':'MOVE CLEAR'):(raceItem==='tireRepair'?'PUNCTURE · TAP REPAIR':'PUNCTURE · SLOWER')}
      </span>}
      {!rush&&showPickups&&<button disabled={disabled||!raceItem||(raceItem==='tireRepair'&&tireDamage<=0)} className="kart-item" {...touch('useItem',true)} aria-label={itemAction}>
        <ItemIcon size={18} aria-hidden="true"/>
        <b>{itemLabel}</b>
        {itemShield>0&&<small>SHIELD {Math.ceil(itemShield)}s</small>}
      </button>}
      <button disabled={disabled} className={`kart-boost${boostHeld?' is-active':active('boost')}${turbo>0?' is-turbo':''}${energy<1?' is-empty':''}`} {...touch('boost',true)} aria-label={`${label}; hold while accelerating; ${energy}% energy`}>
        <Zap size={16} aria-hidden="true"/><span aria-live="polite">{label}</span><small aria-hidden="true">{energy}%</small><i style={{width:`${energy}%`}}/>
        {boostEvent>0&&<em key={boostEvent} className="kart-boost-pickup" aria-hidden="true"/>}
      </button>
      <div className="kart-pedal-controls">
        <button disabled={disabled} className={`kart-drift${drifting?' is-active':active('drift')}`} {...touch('drift',true)} data-drift-tier={drifting?tier:undefined} aria-label="Hold drift while steering; release to trigger a charged turbo" aria-describedby={driftStatusId}>
          {!drifting&&<Wind size={19} aria-hidden="true"/>}
          <span>{drifting?(tier?'RELEASE':'CHARGE'):'DRIFT'}</span>
          {drifting && tier>0 && <small>{tierLabel}</small>}
          {drifting && <i aria-hidden="true" style={{width:`${chargePercent}%`}}/>}
        </button>
        <span className="kart-drift-status" id={driftStatusId} role="status">{drifting?(tier?`${tierLabel} turbo ready. Release drift.`:'Charging drift.'):''}</span>
        <button ref={gasButton} aria-describedby={pedalHelpId} disabled={disabled} className={`kart-gas${assisting?' is-active':active('throttle')}`} {...touch('throttle',true)} aria-label="Hold gas to accelerate; slide up to boost"><ChevronsUp size={20} aria-hidden="true"/>GAS</button>
      </div>
    </div>
  </div>;
}
