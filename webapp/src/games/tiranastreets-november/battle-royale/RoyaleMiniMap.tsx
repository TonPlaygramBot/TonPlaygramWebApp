import {useMemo} from 'react';
import type {RoyaleZoneBrief} from './royaleMatch3D.mjs';
import type {RoyaleSupplyView} from './royaleSupply.mjs';
import type {RoyaleRelayView} from './royaleRelay.mjs';
import {buildRoyaleMiniMapRoads,projectDuoMarker,projectRoyaleMiniMap,royaleMapFrame} from './royaleMiniMap.mjs';

const compass=['N','NE','E','SE','S','SW','W','NW'];
const bearing=(degrees:number)=>compass[(Math.round(degrees/45)+8)%8];
export type RoyaleMapProps={
 scale?:'street'|'round';
 zone:{x:number;z:number;radius:number;anchorX?:number;anchorZ?:number};
 supply?:RoyaleSupplyView;
 brief?:RoyaleZoneBrief;
 relay?:RoyaleRelayView|null;
 ally?:{x:number;z:number;y?:number;health:number}|null;
 playerY?:number;
 player:{x:number;z:number;heading:number};
 roads:readonly (Parameters<typeof buildRoyaleMiniMapRoads>[0][number]&{name?:string;bridge?:boolean})[];
};

export function RoyaleMiniMap({zone,player,playerY,roads,supply,ally,brief,relay,scale}:RoyaleMapProps){
 const street=scale==='street';
 const x=street?player.x:zone.anchorX??zone.x,z=street?player.z:zone.anchorZ??zone.z;
 // Manual scales live only in pause. Rebuild cached paths around Turi for
 // street view, even when the player walked beyond the touchdown map.
 const expanded=!!scale;
 const paths=useMemo(()=>buildRoyaleMiniMapRoads(roads,{x,z},146,expanded),[roads,x,z,expanded]);
 const zoom=street?4:1;
 const frame=scale?{x,z,zoom,roadX:60*(1-zoom),roadY:60*(1-zoom)}:royaleMapFrame(zone,player);
 const marker=projectRoyaleMiniMap(player,zone,frame);
 const beacon=relay&&!relay.claimed?projectRoyaleMiniMap({...relay,heading:0},zone,frame):null;
 const cutoff=brief?.cutoff;
 const walk=marker.outside||cutoff?brief?.walk:null;
 const direction=walk?bearing(walk.degrees):'';
 const trail=walk?.trail;
 const route=(!marker.offMap&&trail?trail.points:[]).map(p=>projectRoyaleMiniMap({...p,heading:0},zone,frame));
 const endpoint=route[route.length-1];
 const path=endpoint?`M${marker.x} ${marker.y}`+route.map(p=>`L${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(''):'';
 const distance=Math.ceil(Math.max(0,Math.hypot(zone.x-player.x,zone.z-player.z)-zone.radius));
 const finalTime=brief?.roundSeconds;
 const planned=brief&&brief.phase!=='final'&&!(brief.phase==='showdown'&&!brief.seconds)?projectRoyaleMiniMap(player,brief.final,frame):undefined;
 const status=marker.outside?'OUTSIDE ZONE':cutoff?`EDGE IN ${cutoff}s`:brief?.phase==='waiting'?`CLOSES IN ${brief.seconds}s`:brief?.phase==='closing'?`CLOSING · ${brief.seconds}s`:brief?.phase==='showdown-wait'?`FINAL CLOSE · ${brief.seconds}s`:brief?.phase==='showdown'&&brief.seconds>0?`FINAL CLOSE · ${brief.seconds}s`:
  brief?.phase==='final'||brief?.phase==='showdown'?'FINAL ZONE':'SAFE ZONE';
 const cache=supply?projectRoyaleMiniMap({...supply,heading:0},zone,frame):undefined;
 const cacheTint=supply?.kind==='bonus'?'#82f0d6':'#ffc251';
 const teammate=projectDuoMarker(player,playerY,ally,zone,frame,marker);
 return <aside className={'tsc-royale-minimap'+(marker.outside||cutoff?' is-outside':'')}
  aria-label={marker.outside?'Mini-map · outside safe zone':'Mini-map · inside safe zone'}>
  <svg viewBox="0 0 120 120" aria-hidden="true">
   <rect width="120" height="120" fill="#13272c"/>
   <g transform={`translate(${frame.roadX} ${frame.roadY}) scale(${frame.zoom})`}>
   {paths.footpaths&&<path vectorEffect="non-scaling-stroke" d={paths.footpaths} stroke="#618071" strokeWidth=".7" strokeDasharray="2 2" fill="none"/>}
   <path vectorEffect="non-scaling-stroke" d={paths.local} stroke="#547077" strokeWidth=".8" fill="none"/>
   <path vectorEffect="non-scaling-stroke" d={paths.major} stroke="#8ca8a6" strokeWidth="1.3" fill="none"/>
   </g>
   {planned&&<circle cx={planned.ringX} cy={planned.ringY} r={planned.radius} fill="none" stroke="#f6d683" strokeDasharray="2 2" strokeWidth="1.35"/>}
   <circle cx={marker.ringX} cy={marker.ringY} r={marker.radius} fill="#94ddaf14" stroke="#b3f4cd" strokeWidth="1.5"/>
   <path transform={`translate(${marker.ringX-60} ${marker.ringY-60})`} d="M57 60h6m-3-3v6" stroke="#b3f4cd" opacity=".8"/>
   {beacon&&<g stroke="#69ffe0" strokeWidth="1.7" fill="none">
    <line x1={marker.x} y1={marker.y} x2={beacon.x} y2={beacon.y} strokeDasharray="2 3" opacity=".72"/>
    <path transform={`translate(${beacon.x} ${beacon.y})`} d="M-4-3 0 0 4-3M-4 1 0 4 4 1"/>
   </g>}
   {endpoint&&<g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} stroke="#18232e" strokeWidth="5"/>
    <path d={path} stroke="#ffb05f" strokeWidth="2.6"/>
    {!endpoint.offMap&&<circle cx={endpoint.x} cy={endpoint.y} r="3.4" fill="#19232a" stroke="#ffce88" strokeWidth="1.6"/>}
   </g>}
   {cache&&<path transform={`translate(${cache.x} ${cache.y})`} d="M0-5 5 0 0 5-5 0Z" fill={supply?.status==='ready'?cacheTint:'#27383d'} stroke={cacheTint} strokeWidth="1.4"/>}
   {teammate&&<g data-ally={teammate.kind} transform={`translate(${teammate.x} ${teammate.y})`}>
    {teammate.kind==='near'?<circle r="6.1" fill="none" stroke="#91e7ff" strokeWidth="1.4"/>:
     teammate.kind==='dot'?<circle r="3.5" fill="#91e7ff" stroke="#153d55" strokeWidth="1"/>:
     <g transform={`rotate(${teammate.angle})`}>
      <circle r="5.3" fill="#153d55" stroke="#91e7ff" strokeWidth="1"/>
      {teammate.kind==='bearing'?<path d="M0-4 3 3 0 1-3 3Z" fill="#91e7ff"/>:
       <path d="M-2.5-.6 0-3 2.5-.6M-2.5 2.6 0 .2 2.5 2.6" fill="none" stroke="#91e7ff" strokeWidth="1.4"/>}
     </g>}
   </g>}
   {expanded&&<g transform="translate(3 103)" fill="#effdf8">
    <rect width="30" height="15" rx="1.5" fill="#10232e" opacity=".9"/>
    <path d={'M2 10v2h'+(60/146*zoom*(street?15:60))+'v-2'} stroke="#fff" strokeWidth=".7" fill="none"/>
    <text x="15" y="8" textAnchor="middle" fontSize="5.5">{street?'15 m':'60 m'}</text>
   </g>}
   <g transform={`translate(${marker.x} ${marker.y}) rotate(${marker.heading})`}>
    <path d="M0-5 4 4 0 2-4 4Z" fill={marker.offMap?'#ffbc72':'#fff'} stroke="#0d2026" strokeWidth="1"/>
   </g>
   {walk&&<path transform={`translate(${marker.x} ${marker.y}) rotate(${walk.degrees})`}
     d="M-6-9 0-16 6-9 3-8 0-11-3-8Z" fill="#ffb05f" stroke="#231c14" strokeWidth="1.15"/>}
   {finalTime!=null&&finalTime<=25&&<g transform={marker.y<31&&marker.x>63?'translate(-58 0)':undefined}>
    <rect x="77" y="2" width="41" height="16" rx="4" fill="#09161d" opacity=".95"/>
    <text x="97" y="14" textAnchor="middle" fontSize="12" fontWeight="700" fill="#fff">{`0:${String(finalTime).padStart(2,'0')}`}</text>
   </g>}
   <text x="5" y="13" fill="#fff" fontSize="10" fontWeight="700">N</text>
  </svg>
  <span>{status}</span>
  {(walk||marker.outside)&&<strong className="tsc-royale-return">
   {walk&&<b>{walk.detour?'TURN':'GO'} {direction}</b>}
   {trail&&<small className="tsc-royale-leg">{trail.next
    ?`Next ${bearing(trail.next.degrees)} in ${trail.next.meters} m`
    :`Path · ${trail.meters} m`}</small>}
   {marker.outside&&<small>{distance} m to edge</small>}
  </strong>}
  {finalTime!=null&&finalTime<=25&&<span className="tsc-royale-clock-label">Round ends in {finalTime} seconds</span>}
 </aside>;
}
