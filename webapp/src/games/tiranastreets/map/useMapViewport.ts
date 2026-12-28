import {useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {constrainView, fitView, inBounds, panView, screenPoint, zoomView, type Point, type View} from './mapCore.mjs';

import type {BusJourney} from './busConnections';
import {mapDirections, type RouteStep} from './navigationGuidance.mjs';

type Trip = {fitRouteOnOpen?:boolean; player?:Point & {speed?:number;carId?:string|null;aircraftId?:string|null}; destination?:Point|null; route:Point[]};
type Pixel = {x:number; y:number};
type Browse = {view:View; mode:'local'|'city'|'route'|'follow'};
type BusFrame={view:View; mode:'bus'; journey:BusJourney; index:number; previous:Browse};
type Frame = Browse | BusFrame | {view:View; mode:'step'; step:RouteStep; goal:Point; previous:Browse};
const samePoint = (a:Point,b?:Point|null)=>a.x===b?.x && a.z===b?.z;
type Gesture = {view:View; start:Pixel[]; dragged:boolean; label?:string};
type Contact = PointerEvent<SVGSVGElement>;
type Size = {width:number; height:number};
const centre = (v:View)=>({x:v.x+v.w/2,z:v.z+v.h/2});
const middle = ([a,b]:Pixel[])=>({x:(a.x+b.x)/2,y:(a.y+b.y)/2});
const span = ([a,b]:Pixel[])=>Math.hypot(a.x-b.x,a.y-b.y);

// Fit every bend, not just the endpoints. Leave CSS-pixel space for the
// compass, zoom buttons, scale and marker radii in either orientation.
export function routeView({route,player,destination}:Trip,{width,height}:Size,bounds:readonly number[]){
  if(!route.length || width<=0 || height<=0)return;
  let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  const add=(p?:Point|null)=>{
    if(!p||!inBounds(p,bounds))return;
    left=Math.min(left,p.x);right=Math.max(right,p.x);
    top=Math.min(top,p.z);bottom=Math.max(bottom,p.z);
  };
  for(const point of route)add(point);
  if(left===Infinity)return;
  add(player);add(destination);
  const padLeft=Math.min(20,width*.12),padRight=Math.min(70,width*.3);
  const padTop=Math.min(50,height*.2),padBottom=Math.min(64,height*.28);
  const scale=Math.max(90/width,(right-left)/(width-padLeft-padRight),(bottom-top)/(height-padTop-padBottom));
  return {
    x:(left+right-(width+padLeft-padRight)*scale)/2,
    z:(top+bottom-(height+padTop-padBottom)*scale)/2,
    w:width*scale,h:height*scale
  };
}

// Fit verified platforms only. This uses the route framing margins without
// turning the gaps between bus stops into inferred street geometry.
function busView({start,target,stops}:BusJourney,index:number,size:Size,bounds:readonly number[]){
  if(index<0)return routeView({player:start,destination:target,route:stops},size,bounds);
  const point=stops[index];
  if(!point||!inBounds(point,bounds))return;
  const w=180,h=w*size.height/size.width;
  return constrainView({x:point.x-w/2,z:point.z-h/2,w,h},bounds);
}

function visibleStops({journey:{stops},index}:BusFrame,scale:number){
  // Short distances between stops can hide a number. Prioritize the focused
  // stop and both ends. Every platform stays available in the ordered list.
  const visible:number[]=[];
  for(const i of new Set([index,0,stops.length-1,...stops.keys()])){
    if(i<0)continue;
    const p=stops[i];
    if(!visible.some(j=>Math.hypot(stops[j].x-p.x,stops[j].z-p.z)<scale*31))visible.push(i);
  }
  return visible;
}

export function useMapViewport(bounds:readonly number[],trip:Trip){
  const {player,destination,route}=trip;
  const {guidance,steps}=useMemo(()=>mapDirections(route,player,player?.aircraftId?null:destination,player?.carId?'drive':'walk'),
    [route,player?.x,player?.z,player?.speed,player?.aircraftId,player?.carId,destination?.x,destination?.z]);
  const svg=useRef<SVGSVGElement>(null);
  const [frame,setFrame]=useState<Frame>(()=>{
    const preview=trip.fitRouteOnOpen && routeView(trip,{width:390,height:390},bounds);
    if(preview)return {mode:'route',view:preview};
    return player
      ? {mode:'local',view:{x:player.x-450,z:player.z-450,w:900,h:900}}
      : {mode:'city',view:fitView(bounds,1)};
  });
  const live=useRef(frame);
  const [width,setWidth]=useState(390);
  const size=useRef<Size>({width:390,height:390});
  const localWidth=useRef(900);
  const pointers=useRef(new Map<number,Pixel>()).current;
  const gesture=useRef<Gesture|null>(null);
  const latest=useRef(trip);
  latest.current=trip;
  const index=frame.mode==='step' && samePoint(frame.goal,destination)
    ? steps.findIndex(s=>samePoint(s.point,frame.step.point)&&s.direction===frame.step.direction&&s.instruction===frame.step.instruction)
    : -1;
  function change(next:View,kind:Browse['mode']='local'){
    if(kind==='local'||kind==='follow')localWidth.current=Math.min(900,next.w);
    live.current={mode:kind,view:next};
    setFrame(live.current);
  }
  function cancel(el=svg.current){
    gesture.current=null;
    for(const id of pointers.keys()){
      pointers.delete(id);
      if(el?.hasPointerCapture?.(id))el.releasePointerCapture(id);
    }
  }
  function fit(extent:readonly number[]){
    cancel();
    change(fitView(extent,size.current.width/size.current.height),'city');
  }
  function showRoute(){
    const next=routeView(latest.current,size.current,bounds);
    if(!next)return;
    cancel();
    change(next,'route');
  }
  function focus(point:Point,w:number,mode:'local'|'follow'='local'){
    if(!inBounds(point,bounds))return;
    cancel();
    const h=w*size.current.height/size.current.width;
    change(constrainView({x:point.x-w/2,z:point.z-h/2,w,h},bounds),mode);
  }
  function toggleFollow(){
    if(live.current.mode==='follow')change(live.current.view);
    else if(player)focus(player,Math.min(localWidth.current,360),'follow');
  }
  // Derive the frame from the same snapshot as the arrow. This avoids a
  // paint with a stale centre and a second city render for every update.
  const following=frame.mode==='follow'&&!!player&&inBounds(player,bounds);
  const trackedView=useMemo(()=>{
    if(!following||!player)return frame.view;
    const {w,h}=frame.view;
    return constrainView({x:player.x-w/2,z:player.z-h/2,w,h},bounds);
  },[following,player?.x,player?.z,frame.view,bounds]);
  // Freeze the coordinate system between pointer down and up. A moving
  // snapshot must never take over a drag or move the road under a tap.
  const view=following&&pointers.size?live.current.view:trackedView;
  useLayoutEffect(()=>{
    if(live.current.mode!=='follow')return;
    if(!following)change(live.current.view);
    else live.current={mode:'follow',view};
  },[following,view]);
  // Inspecting a turn is temporary. Keep the active destination, task pin
  // and player's local zoom independent from the inspected route vertex.
  function showStep(i:number){
    const step=steps[i];
    if(!step||!destination||!inBounds(step.point,bounds))return;
    cancel();
    const current=live.current;
    const previous='previous' in current?current.previous:current;
    const w=180,h=w*size.current.height/size.current.width;
    const view=constrainView({x:step.point.x-w/2,z:step.point.z-h/2,w,h},bounds);
    live.current={mode:'step',goal:destination,step,view,previous};
    setFrame(live.current);
  }
  function showBus(journey:BusJourney,index=-1){
    const view=busView(journey,index,size.current,bounds);
    if(!view)return;
    cancel();
    const current=live.current;
    const previous='previous' in current?current.previous:current;
    live.current={mode:'bus',journey,index,view,previous};
    setFrame(live.current);
  }
  function exitPreview(){
    const current=live.current;
    if(!('previous' in current))return;
    if(current.previous.mode==='follow'&&player&&inBounds(player,bounds))
      return focus(player,current.previous.view.w,'follow');
    if(current.previous.mode==='route'&&route.length)return showRoute();
    if(current.previous.mode==='city')return fit(bounds);
    focus(centre(current.previous.view),current.previous.view.w);
  }
  // If the player passes the previewed junction or a new route removes it,
  // don't leave them looking at a stale turn in a different neighbourhood.
  useEffect(()=>{
    if(frame.mode==='step'&&index<0){
      if(frame.previous.mode==='follow')exitPreview();
      else if(player)focus(player,localWidth.current);
      else fit(bounds);
    }
  },[frame.mode,index]);
  function zoom(factor:number,anchor?:Point){
    cancel();
    const current=live.current;
    const next=zoomView(current.view,factor,anchor??centre(current.view),bounds);
    if(!anchor&&current.mode==='follow'&&player)return focus(player,next.w,'follow');
    change(next);
  }
  useEffect(()=>{
    if(live.current.mode!=='route'||pointers.size)return;
    if(trip.route.length)showRoute();
    else if(player)focus(player,localWidth.current);
    else fit(bounds);
  },[trip.route,trip.destination?.x,trip.destination?.z]);

  useEffect(()=>{
    const el=svg.current;
    if(!el)return;
    function resize(){
      if(!el)return;
      const {width,height}=el.getBoundingClientRect();
      if(!width||!height)return cancel(el);
      if(width===size.current.width&&height===size.current.height)return;
      cancel(el);
      size.current={width,height};
      setWidth(width);
      if(live.current.mode==='follow'&&latest.current.player)
        return focus(latest.current.player,live.current.view.w,'follow');
      if(live.current.mode==='city')return fit(bounds);
      if(live.current.mode==='route')return showRoute();
      if(live.current.mode==='bus')return showBus(live.current.journey,live.current.index);
      if(live.current.mode==='step'){
        const {step,view:{w}}=live.current,h=w*height/width;
        live.current={...live.current,view:constrainView({x:step.point.x-w/2,z:step.point.z-h/2,w,h},bounds)};
        setFrame(live.current);
        return;
      }
      const current=live.current.view;
      const h=current.w*height/width;
      change(constrainView({...current,z:current.z+(current.h-h)/2,h},bounds));
    }
    function wheel(e:WheelEvent){
      if(!el)return;
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height)return;
      e.preventDefault();
      const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?r.height:1);
      zoom(Math.exp(-Math.max(-100,Math.min(100,delta))*.006),
        screenPoint(live.current.view,{x:e.clientX,y:e.clientY},r));
    }
    const stop=()=>cancel(el);
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(resize);
    resize();
    observer?.observe(el);
    if(!observer)window.addEventListener('resize',resize);
    el.addEventListener('wheel',wheel,{passive:false});
    window.addEventListener('blur',stop);
    window.addEventListener('pagehide',stop);
    document.addEventListener('visibilitychange',stop);
    return ()=>{
      stop();
      observer?.disconnect();
      window.removeEventListener('resize',resize);
      el.removeEventListener('wheel',wheel);
      window.removeEventListener('blur',stop);
      window.removeEventListener('pagehide',stop);
      document.removeEventListener('visibilitychange',stop);
    };
  },[bounds,pointers]);

  function down(e:Contact){
    if(e.button!==0||pointers.size>=2||pointers.has(e.pointerId))return;
    e.preventDefault();
    try{e.currentTarget.setPointerCapture(e.pointerId);}
    catch{return;}
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    gesture.current={view:live.current.view,start:[...pointers.values()],dragged:pointers.size>1,
      label:e.target instanceof Element?e.target.getAttribute('data-street')??undefined:undefined};
  }
  function move(e:Contact){
    const g=gesture.current, previous=pointers.get(e.pointerId);
    if(!g||!previous||(previous.x===e.clientX&&previous.y===e.clientY))return;
    const r=e.currentTarget.getBoundingClientRect();
    if(!r.width||!r.height)return cancel();
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
    if(pointers.size===1){
      const dx=e.clientX-g.start[0].x,dy=e.clientY-g.start[0].y;
      if(!g.dragged&&Math.hypot(dx,dy)<=5)return;
      g.dragged=true;
      change(panView(g.view,dx,dy,r.width,r.height,bounds));
    }else{
      const now=[...pointers.values()],before=middle(g.start),after=middle(now);
      const zoomed=zoomView(g.view,span(now)/Math.max(1,span(g.start)),screenPoint(g.view,before,r),bounds);
      change(panView(zoomed,after.x-before.x,after.y-before.y,r.width,r.height,bounds));
    }
  }
  function finish(e:Contact){
    if(!pointers.has(e.pointerId))return;
    // A quick swipe on a slow frame may have no intermediate move event.
    if(e.type==='pointerup')move(e);
    const g=gesture.current;
    pointers.delete(e.pointerId);
    // Rebase the remaining finger. A pinch can continue panning but cannot
    // turn into a tap on a street label as either finger lifts.
    gesture.current=pointers.size?{view:live.current.view,start:[...pointers.values()],dragged:true}:null;
    if(!g||g.dragged||e.type!=='pointerup'){
      if(!pointers.size&&live.current.mode==='follow'&&player)focus(player,live.current.view.w,'follow');
      return;
    }
    const r=e.currentTarget.getBoundingClientRect();
    if(!r.width||!r.height||e.clientX<r.left||e.clientY<r.top||
      e.clientX>r.left+r.width||e.clientY>r.top+r.height)return;
    const point=screenPoint(live.current.view,{x:e.clientX,y:e.clientY},r);
    if(!inBounds(point,bounds))return;
    if(live.current.mode==='bus'){
      const frame=live.current,scale=frame.view.w/r.width;
      const {stops}=frame.journey;
      const distance=(i:number)=>Math.hypot(point.x-stops[i].x,point.z-stops[i].z);
      const hit=visibleStops(frame,scale).sort((a,b)=>distance(a)-distance(b))[0];
      if(distance(hit)<=21*scale){
        showBus(frame.journey,frame.index===hit?-1:hit);
        return;
      }
    }
    if('previous' in live.current||live.current.mode==='follow')change(live.current.view);
    return {point,label:g.label,scale:live.current.view.w/r.width};
  }
  function key(e:KeyboardEvent<SVGSVGElement>){
    if(e.key==='+'||e.key==='=')zoom(1.4);
    else if(e.key==='-')zoom(1/1.4);
    else if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
      cancel();
      const dx=e.key==='ArrowLeft'?-60:e.key==='ArrowRight'?60:0;
      const dy=e.key==='ArrowUp'?-60:e.key==='ArrowDown'?60:0;
      change(panView(live.current.view,dx,dy,size.current.width,size.current.height,bounds));
    }else return;
    e.preventDefault();
  }
  const preview={guidance,steps,index,step:steps[index],showStep,exitPreview};
  // Bus choices can be far down a scrolling phone panel. Bring the map
  // back into view once per chosen line, without jumping on stop taps.
  const journey=frame.mode==='bus'?frame.journey:null;
  useEffect(()=>{
    if(journey)svg.current?.parentElement?.scrollIntoView?.({block:'start'});
  },[journey]);
  const busPreview=frame.mode==='bus'?{
    journey:frame.journey,index:frame.index,visible:visibleStops(frame,frame.view.w/width),showBus,exitPreview
  }:null;
  return {preview,busPreview,showBus,following,toggleFollow,view,width,svg,zoom,fit,showRoute,returnToPlayer:frame.mode==='route'&&!!player,
    centrePlayer:()=>{if(player)focus(player,localWidth.current,following?'follow':'local');},
    selectPoint:(p:Point)=>focus(p,Math.min(live.current.view.w,360)),
    finish,events:{onPointerDown:down,onPointerMove:move,onPointerCancel:finish,onLostPointerCapture:finish,onKeyDown:key}};
}
