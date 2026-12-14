import {useEffect,useMemo,useState} from 'react';
import {touchAction} from '../touchActions';
import {buildRoyaleMiniMapRoads} from './royaleMiniMap.mjs';
import {SECOND_WIND,STRIDE_METERS,type RoyaleTrailView,type TrailFrame} from './royaleTrail.mjs';
import './royale-trail.css';

type Roads=Parameters<typeof buildRoyaleMiniMapRoads>[0];
type SprintProps={
 trail:RoyaleTrailView;stamina:number;active:boolean;enabled:boolean;toggle:()=>void;
};
export function RoyaleSprint({trail,stamina,active,enabled,toggle}:SprintProps){
 const status=trail.reserve==='ready'?'Boost ready':trail.reserve==='boosted'?'+'+SECOND_WIND+' stamina':
  trail.reserve==='spent'?'Boost used':trail.meters+' / '+STRIDE_METERS+' m';
 return <button type="button" className="tsc-royale-sprint" data-reserve={trail.reserve}
  disabled={!enabled} aria-label="Toggle sprint" aria-pressed={active}
  aria-description={'Stamina '+Math.ceil(stamina)+'%. Second wind: '+status} {...touchAction(toggle,enabled)}>
  <b>SPRINT {active?'ON':'OFF'}</b>
  <i><i style={{width:Math.max(0,Math.min(100,stamina))+'%'}}/></i>
  <small>{status}</small>
 </button>;
}

const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0');

function replayMap(roads:Roads,frames:readonly TrailFrame[]){
 const anchor={x:frames[0].ringX,z:frames[0].ringZ};
 // Include the starting circle, later shifts and any run beyond the mini-map.
 let extent=1;
 for(const f of frames)extent=Math.max(extent,Math.abs(f.x-anchor.x),Math.abs(f.z-anchor.z),
  f.partner?.health?Math.max(Math.abs(f.partner.x-anchor.x),Math.abs(f.partner.z-anchor.z)):0,
  Math.abs(f.ringX-anchor.x)+f.radius,Math.abs(f.ringZ-anchor.z)+f.radius);
 const range=extent*1.08,scale=60/range;
 const x=(v:number)=>60+scale*(v-anchor.x),z=(v:number)=>60+scale*(v-anchor.z);
 const points=frames.map(f=>x(f.x).toFixed(2)+' '+z(f.z).toFixed(2));
 const partner=frames.map(f=>f.partner?.health?x(f.partner.x).toFixed(2)+' '+z(f.partner.z).toFixed(2):'');
 const track=points.map((p,i)=>(!i||frames[i].breakBefore?'M':'L')+p).join('');
 return {roads:buildRoyaleMiniMapRoads(roads,anchor,range,true),x,z,scale,track,points,partner};
}

function RoutePlayer({frames,roads}:{frames:readonly TrailFrame[];roads:Roads}){
 const last=frames.length-1;
 const [index,seek]=useState(last);
 const [startedAt,setStart]=useState<number|null>(null);
 const running=startedAt!==null;
 const map=useMemo(()=>replayMap(roads,frames),[frames,roads]);
 const frame=frames[index];
 const time=frame.time;
 const duration=frames[last].time;
 useEffect(()=>{
  if(startedAt===null)return;
  const start=performance.now();
  const timer=window.setInterval(()=>{
   const cursor=startedAt+(performance.now()-start)*.004;
   seek(current=>{
    while(current<last&&frames[current+1].time<=cursor)current++;
    return current;
   });
   if(cursor>=duration)setStart(null);
  },64);
  return ()=>window.clearInterval(timer);
  // A tick changes the selected frame. Only a play press establishes the clock.
 },[startedAt,frames,last,duration]);
 const jump=(i:number)=>{setStart(null);seek(i);};
 const milestone=(step:number)=>{
  let i=index+step;
  while(i>0&&i<last&&!frames[i].event)i+=step;
  jump(i);
 };
 const segments={inside:'',outside:'',driving:''};
 for(let i=1;i<=index;i++){
  const f=frames[i];
  if(f.breakBefore)continue;
  const key=f.outside?'outside':f.vehicle?'driving':'inside';
  segments[key]+='M'+map.points[i-1]+'L'+map.points[i];
 }
 let paired='';
 const ally=frame.partner;
 if(ally)for(let i=1;i<=index;i++){
  if(!map.partner[i-1]||!map.partner[i]||frames[i].partner?.breakBefore)continue;
  paired+='M'+map.partner[i-1]+'L'+map.partner[i];
 }
 const current=frame.event||(frame.outside?'Outside zone':frame.vehicle?'Driving':'In zone');
 return <div className="tsc-trail-player">
  <div className="tsc-trail-view">
   <svg viewBox="0 0 120 120" role="img" aria-label="Your route and the safe zone, north up">
    <path d={map.roads.footpaths} stroke="#28424b" strokeWidth=".6" strokeDasharray=".9 .6"/>
    <path d={map.roads.local} stroke="#223b45" strokeWidth="1.6"/>
    <path d={map.roads.major} stroke="#36525b" strokeWidth="3"/>
    <circle cx={map.x(frame.ringX)} cy={map.z(frame.ringZ)} r={map.scale*frame.radius}
     fill="#73bda818" stroke="#aee9d1" strokeWidth=".8"/>
    <path d={map.track} fill="none" stroke="#94abb5" strokeWidth="1" strokeDasharray="1.2 2"/>
    <g fill="none" strokeWidth="1.8" strokeLinecap="round">
     {paired&&<path d={paired} stroke="#91e7ff" strokeDasharray="1.5 1.7"/>}
     <path d={segments.inside} stroke="#62efc7"/>
     <path d={segments.driving} stroke="#ffcf76"/>
     <path d={segments.outside} stroke="#ff8f80"/>
    </g>
    <rect x={map.x(frames[0].x)-2} y={map.z(frames[0].z)-2} width="4" height="4" fill="#d5f1f4" stroke="#112630"/>
    {ally&&ally.health>0&&<circle cx={map.x(ally.x)} cy={map.z(ally.z)} r="4.8" fill="#91e7ff" stroke="#12384d" strokeWidth=".7"/>}
    <circle cx={map.x(frame.x)} cy={map.z(frame.z)} r="3" fill={frame.outside?'#ff8979':'#28f8bf'} stroke="#fff" strokeWidth="1.4"/>
    <g fill="#d4e9e8" fontSize="5" fontWeight="700">
     <text x="5" y="9">N</text>
     <text x="5" y="111">50 m</text>
     <path d={'M5 112v2h'+(50*map.scale)+'v-2'} fill="none" stroke="#d4e9e8" strokeWidth=".9"/>
    </g>
   </svg>
   <div className="tsc-trail-stats">
    <b>{clock(time)}</b>
    <strong>{current}</strong>
    <span>{frame.health} HP</span><span>{frame.distance} m</span>
    {ally&&<span className="tsc-trail-partner">{ally.health?'Ally · '+ally.health+' HP':'Ally out'}<br/>{frame.togetherSeconds}s together</span>}
    <small>● In zone</small><small>● Outside</small><small>● Driving</small>
   </div>
  </div>
  <input type="range" min={0} max={last} step={1} value={index} aria-label="Round timeline"
   aria-valuetext={clock(time)+', '+current+', '+frame.health+' HP'+(ally?', ally '+ally.health+' HP, '+frame.togetherSeconds+' seconds together':'')} onChange={e=>jump(Number(e.target.value))}/>
  <div className="tsc-trail-controls">
   <button type="button" disabled={!index} onClick={()=>milestone(-1)} aria-label="Previous event">‹ Prev</button>
   <button type="button" disabled={!duration} onClick={()=>{if(index===last)seek(0);setStart(running?null:index===last?0:time);}}>{running?'Pause':'Play 4×'}</button>
   <button type="button" disabled={index===last} onClick={()=>milestone(1)} aria-label="Next event">Next ›</button>
  </div>
 </div>;
}
export function RoyaleTrailReview({trail,roads}:{trail:RoyaleTrailView;roads:Roads}){
 const [open,setOpen]=useState(false);
 if(!trail.frames||trail.frames.length<2)return null;
 return <section className="tsc-trail" aria-label="Round route">
  <button type="button" aria-expanded={open} onClick={()=>setOpen(!open)}>
   <b>{open?'Hide route':'Review route'}</b>
   <span>{trail.distance} m · {trail.outsideSeconds}s outside</span>
  </button>
  {open&&<RoutePlayer frames={trail.frames} roads={roads}/>}
 </section>;
}
