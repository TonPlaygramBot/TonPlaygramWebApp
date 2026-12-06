import {useMemo} from 'react';
import type {RoyaleSupplyView} from './royaleSupply.mjs';
import {buildRoyaleMiniMapRoads,projectRoyaleMiniMap} from './royaleMiniMap.mjs';

type Props={
 zone:{x:number;z:number;radius:number;anchorX?:number;anchorZ?:number};
 supply?:RoyaleSupplyView;
 ally?:{x:number;z:number;health:number}|null;
 player:{x:number;z:number;heading:number};
 roads:Parameters<typeof buildRoyaleMiniMapRoads>[0];
};

export function RoyaleMiniMap({zone,player,roads,supply,ally}:Props){
 const x=zone.anchorX??zone.x,z=zone.anchorZ??zone.z;
 // The road layer depends only on the match anchor, not player or zone animation.
 const paths=useMemo(()=>buildRoyaleMiniMapRoads(roads,{x,z}),[roads,x,z]);
 const marker=projectRoyaleMiniMap(player,zone);
 const cache=supply?projectRoyaleMiniMap({...supply,heading:0},zone):undefined;
 const cacheTint=supply?.kind==='bonus'?'#82f0d6':'#ffc251';
 const teammate=ally&&ally.health>0?projectRoyaleMiniMap({...ally,heading:0},zone):undefined;
 return <aside className={'tsc-royale-minimap'+(marker.outside?' is-outside':'')}
  aria-label={marker.outside?'Mini-map · outside safe zone':'Mini-map · inside safe zone'}>
  <svg viewBox="0 0 120 120" aria-hidden="true">
   <rect width="120" height="120" fill="#13272c"/>
   <path d={paths.local} stroke="#547077" strokeWidth=".8" fill="none"/>
   <path d={paths.major} stroke="#8ca8a6" strokeWidth="1.3" fill="none"/>
   <circle cx={marker.ringX} cy={marker.ringY} r={marker.radius} fill="#94ddaf14" stroke="#b3f4cd" strokeWidth="1.5"/>
   <path transform={`translate(${marker.ringX-60} ${marker.ringY-60})`} d="M57 60h6m-3-3v6" stroke="#b3f4cd" opacity=".8"/>
   {cache&&<path transform={`translate(${cache.x} ${cache.y})`} d="M0-5 5 0 0 5-5 0Z" fill={supply?.status==='ready'?cacheTint:'#27383d'} stroke={cacheTint} strokeWidth="1.4"/>}
   {teammate&&<circle cx={teammate.x} cy={teammate.y} r="3.5" fill="#91e7ff" stroke="#153d55" strokeWidth="1"/>}
   <g transform={`translate(${marker.x} ${marker.y}) rotate(${marker.heading})`}>
    <path d="M0-5 4 4 0 2-4 4Z" fill={marker.offMap?'#ffbc72':'#fff'} stroke="#0d2026" strokeWidth="1"/>
   </g>
   <text x="5" y="13" fill="#fff" fontSize="10" fontWeight="700">N</text>
  </svg>
  <span>{marker.outside?'OUTSIDE ZONE':'SAFE ZONE'}</span>
 </aside>;
}
