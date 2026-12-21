import clipping,{type Polygon,type MultiPolygon} from 'polygon-clipping';
import {clipParkSurfaces} from './parkClip.mjs';
import {roadCorridor} from './surfaceCore.mjs';
import {SKENDERBEJ_GREEN_RINGS} from './skenderbejGardenData.mjs';

type Ring=number[][];
type World={origin?:number[];water?:any[];buildings?:{p:Ring}[];roads?:any[]};
const europaIds=new Set([624093777,624093780,624093782,624093784,624093787,624093788]);
export function squareWaterCuts(world:World):Ring[]{
  return (world.water||[]).flatMap(w=>Array.isArray(w)?[w]:(w.line||[])
    .slice(1).map((b:number[],i:number)=>roadCorridor({a:w.line[i],b,w:w.width},.5)).filter(Boolean));
}
function inSquarePatch(p:Ring){
  if(!p.length)return false;
  const xs=p.map(v=>v[0]),zs=p.map(v=>v[1]);
  return Math.min(...xs)<=42&&Math.max(...xs)>=-52&&Math.min(...zs)<=70&&Math.max(...zs)>=-44;
}
export function squareGreenSurfaces(world:World,racingCuts:Ring[]=[],europaOnly=false,waterCuts=squareWaterCuts(world)){
  if(world.origin?.[0]!==41.3275||world.origin?.[1]!==19.8188)return {polygons:[],failures:[],retries:0};
  const ordinaryCuts=[...waterCuts,...(world.buildings||[]).map(b=>b.p),...(world.roads||[])
    .filter(r=>!r.tunnel&&!r.bridge&&!r.layer&&inSquarePatch([r.a,r.b]))
    .map(r=>roadCorridor(r,r.walk?.2:1)).filter(Boolean)].filter(inSquarePatch);
  const beds=SKENDERBEJ_GREEN_RINGS.filter(([id])=>!europaOnly||europaIds.has(id)).map(([,ring])=>ring);
  return clipParkSurfaces(beds,[...ordinaryCuts,...racingCuts]);
}

/** Cut only the emitted Europa grass: its real walking gaps remain stone.
 * Invalid input must leave original paving rather than punching out terrain. */
export function parkuEuropaStoneMask(world:World){
  const {polygons}=squareGreenSurfaces(world,[],true);
  const lawn=polygons as MultiPolygon;
  return (paving:number[][][]):number[][][][]=>{
    if(!lawn.length)return [paving];
    try{return clipping.difference(paving as Polygon,lawn);}
    catch{return [paving];}
  };
}

// Exclusive-area cuts for the Skënderbej stone presentation. Use the actual
// mapped green output, not a broad rectangular carve or the narrow Europa
// subset: planting on the east approach has the same ownership as Europa.
export function skenderbejStoneMask(world:World){
  if(world.origin?.[0]!==41.3275||world.origin?.[1]!==19.8188)
    return (paving:number[][][]):number[][][][]=>[paving];
  const green=squareGreenSurfaces(world).polygons as MultiPolygon;
  const limits=(ring:Ring)=>ring.reduce<[number,number,number,number]>(([a,b,c,d],[x,z])=>
    [Math.min(x,a),Math.min(z,b),Math.max(x,c),Math.max(z,d)],
    [Infinity,Infinity,-Infinity,-Infinity]);
  const overlaps=([a,b,c,d]:number[],[x,z,u,v]:number[])=>a<u&&c>x&&b<v&&d>z;
  const buildings=(world.buildings||[]).filter(b=>b.p.length>=3)
    .map(b=>({ring:b.p,bounds:limits(b.p)}));
  return (paving:number[][][]):number[][][][]=>{
    if(!paving[0]?.length)return [paving];
    const box=limits(paving[0]);
    const cuts=[
      ...green.filter(p=>overlaps(limits(p[0]),box)),
      ...buildings.filter(b=>overlaps(b.bounds,box)).map(b=>[b.ring] as Polygon)
    ];
    if(!cuts.length)return [paving];
    try{return clipping.difference(paving as Polygon,...cuts);}
    catch{
      // One coincident boundary must not reintroduce all the other overlaps.
      let parts:MultiPolygon=[paving as Polygon];
      for(const cut of cuts){
        if(!parts.length)break;
        try{parts=clipping.difference(parts,cut);}catch{/* keep this one surface */}
      }
      return parts;
    }
  };
}
