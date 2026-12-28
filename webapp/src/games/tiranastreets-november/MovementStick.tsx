import {useEffect,useRef,type PointerEvent,type ReactNode} from 'react';
import {screenStick} from './street-career/humanRoster.mjs';
import {SteeringControlIcon} from './DrivingControlIcons';
import {captureCityPointer} from './captureCityPointer';
import {isNewSample,useEarlySamples,type PointerSample} from './pointerSamples';

type Props={
  label:string;className:string;disabled:boolean;deadzone?:number;fastInput?:boolean;steering?:boolean;children?:ReactNode;
  claim:(id:number,x:number,y:number)=>boolean;
  release:(id:number)=>void;
  move:(x:number,y:number)=>void;
};
/** Pointer motion updates one knob, without rerendering the full game HUD. */
export function MovementStick(props:Props){
  const knob=useRef<HTMLSpanElement>(null),owner=useRef<number|null>(null),latest=useRef(props);
  const surface=useRef<HTMLDivElement>(null),bounds=useRef<DOMRect|null>(null);
  const last=useRef({x:0,y:0,stamp:-1});
  latest.current=props;
  const reset=()=>{
    if(owner.current!==null)latest.current.release(owner.current);
    owner.current=null;bounds.current=null;latest.current.move(0,0);
    if(knob.current)knob.current.style.transform=latest.current.steering?'rotate(0deg)':'translate(0px,0px)';
  };
  useEffect(()=>{
    const hidden=()=>{if(document.hidden)reset();};
    window.addEventListener('blur',reset);document.addEventListener('visibilitychange',hidden);
    return()=>{window.removeEventListener('blur',reset);document.removeEventListener('visibilitychange',hidden);reset();};
  },[]);
  useEffect(()=>{if(props.disabled)reset();},[props.disabled]);
  useEffect(()=>{reset();},[props.steering]);
  // Fixed thumb pads cache their rect until the viewport or layout changes.
  useEffect(()=>{
    if(!props.fastInput)return;
    const invalidate=()=>{bounds.current=null;};
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(invalidate);
    if(surface.current)observer?.observe(surface.current);
    window.addEventListener('resize',invalidate);
    window.addEventListener('scroll',invalidate,true);
    window.addEventListener('pagehide',reset);
    return ()=>{
      observer?.disconnect();
      window.removeEventListener('resize',invalidate);
      window.removeEventListener('scroll',invalidate,true);
      window.removeEventListener('pagehide',reset);
      invalidate();
    };
  },[props.fastInput]);
  const drag=(e:PointerSample)=>{
    if(owner.current!==e.pointerId||latest.current.disabled||!surface.current)return;
    const fast=latest.current.fastInput;
    if(fast && bounds.current && !isNewSample(last.current,e))return;
    const rect=fast && bounds.current ? bounds.current : surface.current.getBoundingClientRect();
    if(fast){
      bounds.current=rect.width>0&&rect.height>0?rect:null;
      last.current.x=e.clientX;
      last.current.y=e.clientY;
      last.current.stamp=e.timeStamp;
    }
    const radius=Math.min(rect.width,rect.height)*.39;
    const value=screenStick(e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2,radius,latest.current.deadzone);
    latest.current.move(value.x,value.y);
    if(knob.current)knob.current.style.transform=latest.current.steering?`rotate(${value.x*100}deg)`:`translate(${value.x*radius*.8}px,${-value.y*radius*.8}px)`;
  };
  useEarlySamples(surface,!!props.fastInput,drag);
  const release=(e:PointerEvent<HTMLDivElement>)=>{if(owner.current===e.pointerId)reset();};
  return <div ref={surface} className={props.className} role="group" aria-label={props.label}
    onPointerDown={e=>{
      if(latest.current.disabled||owner.current!==null||(e.target as HTMLElement).closest('button')||
        (e.pointerType==='mouse'&&e.button!==0))return;
      e.preventDefault();
      if(!latest.current.claim(e.pointerId,e.clientX,e.clientY))return;
      owner.current=e.pointerId;
      if(captureCityPointer(e.currentTarget,e.pointerId,reset))drag(e);
    }} onPointerMove={drag} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <span ref={knob} aria-hidden="true">{props.steering?<SteeringControlIcon/>:"↑"}</span>{props.children}
  </div>;
}
