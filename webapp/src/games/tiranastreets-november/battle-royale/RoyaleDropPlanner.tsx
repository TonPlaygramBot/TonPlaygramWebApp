import {useRef,useState,type MouseEvent} from 'react';
import {captureCityPointer} from '../captureCityPointer';

type Point=readonly [number,number];
const arrows:Record<string,Point>={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const clamp=(n:number)=>Math.min(1,Math.max(0,n));

function point(e:MouseEvent<SVGSVGElement>):Point|null{
 const box=e.currentTarget.getBoundingClientRect();
 if(!box.width||!box.height)return null;
 const u=(e.clientX-box.left)/box.width,v=(e.clientY-box.top)/box.height;
 return u>=0&&u<=1&&v>=0&&v<=1?[u,v]:null;
}

// A drag or a keyboard cursor can cross unreachable rooftops. Only commit
// on release, so a rejected location never replaces a valid route.
export function RoyaleDropPlanner({roads,plane,pin,roof,ready,select}:{
 roads:string;plane:Point;pin:Point|null;roof:boolean;ready:boolean;select:(u:number,v:number)=>void;
}){
 const owner=useRef<number|null>(null);
 const [cursor,setCursor]=useState<Point|null>(null);
 function cancel(id:number){
  if(id!==owner.current)return;
  owner.current=null;
  setCursor(null);
 }
 return <svg className="tsc-drop-planner" viewBox="0 0 100 72" preserveAspectRatio="none" role="group"
   aria-label="Tirana landing map · drag to place a pin, or use arrows and Enter. Shift for finer steps."
   tabIndex={0}
   onPointerDown={e=>{
    if(e.button!==0||owner.current!==null)return;
    owner.current=e.pointerId;
    if(captureCityPointer(e.currentTarget,e.pointerId,cancel))setCursor(point(e));
   }}
   onPointerMove={e=>{if(e.pointerId===owner.current)setCursor(point(e));}}
   onPointerCancel={e=>cancel(e.pointerId)} onLostPointerCapture={e=>cancel(e.pointerId)}
   onPointerUp={e=>{
    if(e.pointerId!==owner.current)return;
    const uv=point(e);
    cancel(e.pointerId);
    if(uv)select(...uv);
   }}
   onClick={e=>{if(!window.PointerEvent){const uv=point(e);if(uv)select(...uv);}}}
   onBlur={()=>{if(owner.current===null)setCursor(null);}}
   onKeyDown={e=>{
    if(owner.current!==null)return;
    const [u,v]=cursor??pin??[.5,.5];
    if(e.key==='Enter'||e.key===' '){
     e.preventDefault();
     if(!e.repeat)select(u,v);
    }else if(e.key==='Escape')setCursor(null);
    else if(Object.hasOwn(arrows,e.key)){
     e.preventDefault();
     const [dx,dy]=arrows[e.key], step=e.shiftKey ? .005 : .05;
     setCursor([clamp(u+dx*step),clamp(v+dy*step)]);
    }
   }}>
   <ellipse cx="50" cy="36" rx="46.5" ry="33.48" fill="none" stroke="#a6c4cf" strokeDasharray="2 2"/>
   <path d={roads} stroke="#7e9ea7" opacity=".62" strokeWidth=".38" fill="none"/>
   <text x="2" y="7" fill="#eef5e8" fontSize="4">N ↑</text>
   {pin&&<line x1={100*plane[0]} y1={72*plane[1]} x2={100*pin[0]} y2={72*pin[1]}
    stroke={ready?'#71efbc':'#ffd79a'} strokeWidth="1" strokeDasharray={ready?undefined:'2 2'}/>}
   <circle cx={100*plane[0]} cy={72*plane[1]} r="3" fill="#fff"/>
   {pin&&(roof
    ?<rect x={100*pin[0]-3.5} y={72*pin[1]-3.5} width="7" height="7" rx="1" fill="#8fdbf0" stroke="#fff"/>
    :<circle cx={100*pin[0]} cy={72*pin[1]} r="4" fill="#fbac5c" stroke="#fff"/>)}
   {cursor&&<path transform={`translate(${100*cursor[0]} ${72*cursor[1]})`} d="M-8 0H-2M2 0H8M0-8V-2M0 2V8"
    stroke="#fff" strokeWidth="1.2"/>}
 </svg>;
}
