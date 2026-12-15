import {useEffect, useMemo, useRef, type PointerEvent, type ReactNode, type Ref} from 'react';
import {captureCityPointer} from './captureCityPointer';
import {isNewSample, useEarlySamples, type LastSample, type PointerSample} from './pointerSamples';
import type {StreetInput} from './street-career/StreetInput';

type Screen = {span:number;portrait:boolean;calm:boolean};
type Contact = LastSample & {rebase:boolean};
type Tap = {x:number;y:number;stamp:number};
type Props = {
  className:string;
  owner:object;
  mode:string;
  label?:string;
  claim?:(id:number,x:number,y:number)=>boolean;
  release?:(id:number)=>void;
  drag:(sample:PointerSample,from:Contact,screen:Screen)=>void;
  zoom?:(scale:number)=>void;
  reset:()=>void;
};

export function cameraViewLabel(mode:string){
  if(mode==='shoulder')return '3P';
  if(mode==='eyes')return '1P';
  return mode.toUpperCase();
}

// Keep the renderer's mount separate from React children. The canvas,
// gesture surface and passive camera UI share one full-bleed rectangle.
export function CameraFrame({mount,children}:{mount:Ref<HTMLDivElement>;children:ReactNode}){
  return <div className="tsc-camera-frame">
    <div ref={mount} className="tsc-world"/>
    {children}
  </div>;
}

// Only contacts starting on the free surface belong to this gesture.
// A thumb on the stick, pedals or another button keeps its own capture.
export function CameraSurface({className,owner,mode,label,claim,release,drag,zoom,reset}:Props){
  const surface=useRef<HTMLDivElement>(null);
  const gesture=useMemo(()=>({
    contacts:new Map<number,Contact>(),screen:{span:0,portrait:false,calm:false},width:0,height:0,
    start:null as Tap|null,previous:null as Tap|null
  }),[owner,mode]);
  const {contacts,screen}=gesture;
  function measure(){
    const box=surface.current?.getBoundingClientRect();
    if(!box)return false;
    const w=box.width||window.innerWidth,h=box.height||window.innerHeight;
    const changed=w!==gesture.width||h!==gesture.height;
    gesture.width=w;gesture.height=h;
    screen.span=Math.min(w,h);
    screen.portrait=h>w;
    screen.calm=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    return changed;
  }
  function cancelTaps(){gesture.start=gesture.previous=null;}

  useEffect(()=>{
    const el=surface.current!;
    function clear(){
      cancelTaps();
      for(const id of contacts.keys()){
        contacts.delete(id);
        release?.(id);
        // WebViews can already have discarded the contact on rotation.
        try{if(el.hasPointerCapture?.(id))el.releasePointerCapture(id);}
        catch{/* The input owner was released above. */}
      }
    }
    function rebase(){
      cancelTaps();
      // Rotation changes the origin. Rebase every finger before calculating
      // any new distance, including when a pinch falls back to one finger.
      for(const point of contacts.values())point.rebase=true;
    }
    function resize(){measure();rebase();}
    // A split-screen resize or webview chrome change need not dispatch a
    // window resize. Ignore the observer's first unchanged notification.
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(()=>{
      if(measure())rebase();
    });
    observer?.observe(el);
    const orientation=window.screen?.orientation;
    orientation?.addEventListener?.('change',resize);
    if(!orientation?.addEventListener)window.addEventListener('orientationchange',resize);
    function wheel(event:WheelEvent){
      event.preventDefault();
      cancelTaps();
      const units=event.deltaMode===0?1:event.deltaMode===1?16:el.clientHeight;
      zoom?.(Math.exp(-event.deltaY*units*.0015));
    }
    if(zoom)el.addEventListener('wheel',wheel,{passive:false});
    window.addEventListener('resize',resize);
    window.addEventListener('blur',clear);
    window.addEventListener('pagehide',clear);
    document.addEventListener('visibilitychange',clear);
    return ()=>{
      observer?.disconnect();
      orientation?.removeEventListener?.('change',resize);
      window.removeEventListener('orientationchange',resize);
      clear();
      el.removeEventListener('wheel',wheel);
      window.removeEventListener('resize',resize);
      window.removeEventListener('blur',clear);
      window.removeEventListener('pagehide',clear);
      document.removeEventListener('visibilitychange',clear);
    };
  },[gesture,release,zoom]);

  function move(event:PointerSample){
    const point=contacts.get(event.pointerId);
    if(!point||!isNewSample(point,event))return;
    const x=event.clientX,y=event.clientY;
    const start=gesture.start;
    if(start&&Math.hypot(x-start.x,y-start.y)>9)cancelTaps();
    if(contacts.size===1){
      drag(event,point,screen);
    }else if(!point.rebase&&zoom){
      for(const other of contacts.values()){
        if(other===point||other.rebase)continue;
        const before=Math.hypot(point.x-other.x,point.y-other.y);
        const after=Math.hypot(x-other.x,y-other.y);
        if(Math.min(before,after)>8)zoom(after/before);
      }
    }
    point.x=x;point.y=y;point.rebase=false;
  }
  useEarlySamples(surface,true,move);

  function finish(e:PointerEvent<HTMLDivElement>){
    const point=contacts.get(e.pointerId);
    if(!point)return;
    // A quick swipe may finish between two frame-aligned move events.
    if(e.type==='pointerup')move(e);
    const {start,previous}=gesture;
    cancelTaps();
    if(e.type==='pointerup'&&start&&e.timeStamp>=point.stamp&&e.timeStamp-start.stamp<=240){
      if(previous&&start.stamp>=previous.stamp&&start.stamp-previous.stamp<=300&&
        Math.hypot(start.x-previous.x,start.y-previous.y)<=28)reset();
      else gesture.previous={x:point.x,y:point.y,stamp:e.timeStamp};
    }
    contacts.delete(e.pointerId);
    release?.(e.pointerId);
  }

  return <div ref={surface} className={className} aria-label={label} aria-hidden={label?undefined:true}
    onContextMenu={event=>event.preventDefault()}
    onPointerDown={e=>{
      if(e.button!==0||contacts.has(e.pointerId))return;
      if(contacts.size)cancelTaps();
      if(contacts.size>=(zoom?2:1)||!Number.isFinite(e.clientX)||!Number.isFinite(e.clientY))return;
      const {pointerId:id,clientX:x,clientY:y,timeStamp:stamp}=e;
      if(claim&&!claim(id,x,y))return;
      e.preventDefault();
      if(!captureCityPointer(e.currentTarget,id,()=>{cancelTaps();release?.(id);}))return;
      if(!contacts.size){
        measure();
        gesture.start={x,y,stamp};
      }
      contacts.set(id,{x,y,stamp,rebase:false});
    }}
    onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}/>;
}

// Career and Royale keep their existing speed and camera settings in StreetInput.
export function StreetLook({input,mode,reset}:{input:StreetInput;mode:string;reset:()=>void}){
  const release=useMemo(()=> (id:number)=>input.pointerUp(id),[input]);
  return <CameraSurface owner={input} mode={mode} className="tsc-look" label="Drag to look"
    claim={(id,x,y)=>input.pointerDown(id,'look',x,y)} release={release} reset={reset}
    drag={(e,from)=>input.pointerMove(e.pointerId,e.clientX,e.clientY,from.rebase)}/>;
}
