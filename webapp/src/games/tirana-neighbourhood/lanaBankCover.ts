import {refineSurface} from '../tirana-east/refineSurface';
import {cutChannels,surfaceGeometry} from '../tirana-environment/riverGeometry';

// These two ~650 m park strips surround the timber footbridge. A single
// corner-to-corner triangle takes its terrain height from the far banks,
// interpolating through both approaches. Match the local terrain grid only
// here, keeping the ordinary neighbourhood polygon budget unchanged.
const longBanks=new Set(['way/248993239','way/248993243']);
export function neighbourhoodCover(id:string,outline:number[][],holes:number[][][],height:number){
  return cutChannels(outline,holes).map(rings=>{
    const geometry=surfaceGeometry(rings,height);
    return longBanks.has(id)?refineSurface(geometry,15):geometry;
  });
}
