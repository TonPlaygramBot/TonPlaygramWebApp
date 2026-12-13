import {useMemo} from 'react';
import type {RoyaleZoneBrief} from './royaleMatch3D.mjs';
import type {RoyaleSupplyView} from './royaleSupply.mjs';
import type {RoyaleRelayView} from './royaleRelay.mjs';
import {buildRoyaleMiniMapRoads,projectRoyaleMiniMap,royaleMapFrame} from './royaleMiniMap.mjs';

type Props={
 zone:{x:number;z:number;radius:number;anchorX?:number;anchorZ?:number};
 supply?:RoyaleSupplyView;
 brief?:RoyaleZoneBrief;
 relay?:RoyaleRelayView|null;
 ally?:{x:number;z:number;health:number}|null;
 player:{x:number;z:number;heading:number};
 roads:Parameters<typeof buildRoyaleMiniMapRoads>[0];
};

export function RoyaleMiniMap({zone,player,roads,supply,ally,brief,relay}:Props){
 const x=zone.anchorX??zone.x,z=zone.anchorZ??zone.z;
 // The road layer depends only on the match anchor, not player or zone animation.
 const paths=useMemo(()=>buildRoyaleMiniMapRoads(roads,{x,z}),[roads,x,z]);
 const frame=royaleMapFrame(zone);
 const marker=projectRoyaleMiniMap(player,zone,frame);
 const beacon=relay&&!relay.claimed?projectRoyaleMiniMap({...relay,heading:0},zone,frame):null;
 const cutoff=brief?.cutoff;
 const planned=brief&&brief.phase!=='final'&&!(brief.phase==='showdown'&&!brief.seconds)?projectRoyaleMiniMap(player,brief.final,frame):undefined;
 const status=marker.outside?'OUTSIDE ZONE':cutoff?`EDGE IN ${cutoff}s`:brief?.phase==='waiting'?`CLOSES IN ${brief.seconds}s`:brief?.phase==='closing'?`CLOSING · ${brief.seconds}s`:brief?.phase==='showdown-wait'?`FINAL CLOSE · ${brief.seconds}s`:brief?.phase==='showdown'&&brief.seconds>0?`FINAL CLOSE · ${brief.seconds}s`:
  brief?.phase==='final'||brief?.phase==='showdown'?'FINAL ZONE':'SAFE ZONE';
 const cache=supply?projectRoyaleMiniMap({...supply,heading:0},zone,frame):undefined;
 const cacheTint=supply?.kind==='bonus'?'#82f0d6':'#ffc251';
 const teammate=ally&&ally.health>0?projectRoyaleMiniMap({...ally,heading:0},zone,frame):undefined;
 return <aside className={'tsc-royale-minimap'+(marker.outside||cutoff?' is-outside':'')}
  aria-label={marker.outside?'Mini-map · outside safe zone':'Mini-map · inside safe zone'}>
  <svg viewBox="0 0 120 120" aria-hidden="true">
   <rect width="120" height="120" fill="#13272c"/>
   <g transform={`translate(${frame.roadX} ${frame.roadY}) scale(${frame.zoom})`}>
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
   {cache&&<path transform={`translate(${cache.x} ${cache.y})`} d="M0-5 5 0 0 5-5 0Z" fill={supply?.status==='ready'?cacheTint:'#27383d'} stroke={cacheTint} strokeWidth="1.4"/>}
   {teammate&&<circle cx={teammate.x} cy={teammate.y} r="3.5" fill="#91e7ff" stroke="#153d55" strokeWidth="1"/>}
   <g transform={`translate(${marker.x} ${marker.y}) rotate(${marker.heading})`}>
    <path d="M0-5 4 4 0 2-4 4Z" fill={marker.offMap?'#ffbc72':'#fff'} stroke="#0d2026" strokeWidth="1"/>
   </g>
   <text x="5" y="13" fill="#fff" fontSize="10" fontWeight="700">N</text>
  </svg>
  <span>{status}</span>
 </aside>;
}
