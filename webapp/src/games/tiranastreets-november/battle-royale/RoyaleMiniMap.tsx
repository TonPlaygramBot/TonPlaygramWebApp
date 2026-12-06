import {useMemo} from 'react';
import {buildRoyaleMiniMapRoads,projectRoyaleMiniMap} from './royaleMiniMap.mjs';

type Props={
 zone:{x:number;z:number;radius:number};
 player:{x:number;z:number;heading:number};
 roads:Parameters<typeof buildRoyaleMiniMapRoads>[0];
};

export function RoyaleMiniMap({zone,player,roads}:Props){
 const {x,z}=zone;
 // The road layer depends only on the match anchor, not player or zone animation.
 const paths=useMemo(()=>buildRoyaleMiniMapRoads(roads,{x,z}),[roads,x,z]);
 const marker=projectRoyaleMiniMap(player,zone);
 return <aside className={'tsc-royale-minimap'+(marker.outside?' is-outside':'')}
  aria-label={marker.outside?'Mini-map · outside safe zone':'Mini-map · inside safe zone'}>
  <svg viewBox="0 0 120 120" aria-hidden="true">
   <rect width="120" height="120" fill="#13272c"/>
   <path d={paths.local} stroke="#547077" strokeWidth=".8" fill="none"/>
   <path d={paths.major} stroke="#8ca8a6" strokeWidth="1.3" fill="none"/>
   <circle cx="60" cy="60" r={marker.radius} fill="#94ddaf14" stroke="#b3f4cd" strokeWidth="1.5"/>
   <path d="M57 60h6m-3-3v6" stroke="#b3f4cd" opacity=".8"/>
   <g transform={`translate(${marker.x} ${marker.y}) rotate(${marker.heading})`}>
    <path d="M0-5 4 4 0 2-4 4Z" fill={marker.offMap?'#ffbc72':'#fff'} stroke="#0d2026" strokeWidth="1"/>
   </g>
   <text x="5" y="13" fill="#fff" fontSize="10" fontWeight="700">N</text>
  </svg>
  <span>{marker.outside?'OUTSIDE ZONE':'SAFE ZONE'}</span>
 </aside>;
}
