import {useMemo,useState} from 'react';
import type {RoyaleAlly,RoyaleMatch3D} from './royaleMatch3D.mjs';
import {RoyaleMiniMap,type RoyaleMapProps} from './RoyaleMiniMap';
import './royale-duo.css';

type Signal=NonNullable<ReturnType<RoyaleMatch3D['snapshot']>['allyCue']>;
type Position={x:number;z:number;y:number};

function activity(ally:RoyaleAlly,signal:Signal){
 if(ally.intent==='zone')return 'Returning to zone';
 if(ally.pulse)return 'Recovered HP';
 if(ally.aid==='sharing')return 'Sharing relay';
 if(ally.aid==='ready')return 'Ready at relay';
 if(ally.blocked||ally.navigation==='route')return 'Finding a route';
 if(ally.navigation==='detour')return 'Taking a detour';
 if(ally.navigation==='yield'||ally.navigation==='pass')return 'Making room';
 if(ally.aid==='joining')return 'Joining relay';
 if(ally.aid==='inside')return 'Meet inside ring';
 if(ally.navigation==='trail')return 'Following trail';
 if(ally.navigation==='pace')return 'Keeping pace';
 if(ally.intent==='recover'||ally.effort==='recover')return 'Catching breath';
 if(ally.intent==='buddy'||ally.intent==='regroup'){
  if(ally.effort==='rest')return 'Standing by';
  return ally.intent==='regroup'?'Regrouping':'Following';
 }
 if(signal.active)return 'Call received';
 if(ally.intent==='pickup')return 'Collecting gear';
 if(ally.intent==='retreat')return 'Moving away';
 return ally.intent==='roam'?'Exploring':'Busy';
}

const compass=['N','NE','E','SE','S','SW','W','NW'];
export function RoyaleDuo({ally,signal,player,call}:{ally:RoyaleAlly;signal:Signal;player:Position;call?:()=>void}){
 if(!(ally.health>0)||!Number.isFinite(ally.x)||!Number.isFinite(ally.z)||
   !Number.isFinite(ally.y)||!Number.isFinite(player.x)||!Number.isFinite(player.z))return null;
 const dx=ally.x-player.x,dz=ally.z-player.z;
 const distance=Math.hypot(dx,dz),angle=Math.atan2(dx,-dz)*180/Math.PI;
 const level=ally.y-player.y;
 const bearing=compass[(Math.round(angle/45)+8)%8];
 const status=activity(ally,signal);
 const height=Math.abs(level)>=1.2?(level>0?'Above':'Below'):'';
 const label=signal.active?'CALLED':signal.cooldown>0?'COME HERE · '+Math.ceil(signal.cooldown)+'s':
   !signal.canCall?'MOVE INWARD':'COME HERE';
 return <section className="tsc-duo-link" aria-label="Duo teammate">
  <div className="tsc-duo-line">
   <svg viewBox="-10 -10 20 20" aria-hidden="true">
    <circle r="9" stroke="currentColor" strokeWidth=".85" fill="none" />
    {distance<.5?<circle r="3" fill="currentColor"/>:<path transform={'rotate('+angle+')'} d="M0-7 5 4 0 2-5 4Z" fill="currentColor"/>}
   </svg>
   <strong>{distance<.5?(height?Math.round(Math.abs(level))+' m':'Here'):Math.round(distance)+' m · '+bearing}</strong>
   {height&&<span>{' '+height}</span>}
  </div>
  <span>{status}</span>
  <meter min="0" max="100" value={ally.stamina} aria-label="Ally stamina"/>
  {call&&<button type="button" className="tsc-royale-buddy-cue"
    aria-label={label} disabled={!signal.canCall} onClick={call}>{label}</button>}
 </section>;
}

// Search finite segments once per pause. Never assign a player a street name
// from the opposite side of a large square, an overpass or an underground road.
export function nearestStreet(roads:RoyaleMapProps['roads'],x:number,z:number){
 let best=35,name='';
 for(const {a,b,name:label,tunnel,bridge} of roads){
  if(!label||tunnel||bridge)continue;
  const dx=b[0]-a[0],dz=b[1]-a[1];
  const t=Math.max(0,Math.min(1,((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1)));
  const gap=Math.hypot(x-a[0]-dx*t,z-a[1]-dz*t);
  if(gap<best){best=gap;name=label;}
 }
 return name;
}

export function RoyaleMapBreak({map,ally,signal,y,resume}:{
 map:RoyaleMapProps;ally?:RoyaleAlly|null;signal?:Signal|null;y:number;resume:()=>void;
}){
 const [close,setClose]=useState(false);
 const {x,z}=map.player;
 const street=useMemo(()=>nearestStreet(map.roads,x,z),[map.roads,x,z]);
 return <section className="tsc-map-break" aria-label="Paused round">
  <div className="tsc-map-sheet">
   <div className="tsc-map-heading">
    <small>PAUSED · NORTH UP</small>
    <strong>{street?'Near '+street:'Tirana · Round map'}</strong>
   </div>
   <RoyaleMiniMap {...map} playerY={y} scale={close?'street':'round'}/>
   <div className="tsc-map-options">
    <div className="tsc-map-scales" role="group" aria-label="Map scale">
     <button type="button" aria-pressed={!close} onClick={()=>setClose(false)}>Round</button>
     <button type="button" aria-pressed={close} onClick={()=>setClose(true)}>Street</button>
    </div>
    <div className="tsc-map-key">
     <span>▲ Turi</span>
     {ally&&ally.health>0&&<span style={{color:'#91e7ff'}}>● Ally</span>}
     {map.relay&&!map.relay.claimed&&<span style={{color:'#69ffe0'}}>⌄ Relay</span>}
     {map.supply&&<span style={{color:'#ffdc96'}}>◆ Supply</span>}
    </div>
    {ally&&signal&&<RoyaleDuo ally={ally} signal={signal} player={{x,z,y}}/>}
    <small>Double-tap the scenery to level the camera.</small>
    <button type="button" className="tsc-map-resume" onClick={resume}>Resume</button>
   </div>
  </div>
 </section>;
}
