// Run with node webapp/scripts/tirana/auditStreetJoins.mjs from the repository root.
// Pairwise planar comparison, before buildings, water, third streets or terrain.
import {writeFileSync} from 'node:fs';
import clipping from 'polygon-clipping';
import {spatialIndex,bounds} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {shopPavingMasks} from '../../src/games/tirana-street-life/barrikadaPaving.mjs';
import {occupiedCorners} from '../../src/games/tirana-environment/occupiedCorners.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {
  roadBendCaps,roadRing,generatedPavingRing,signedArea,isConvex,subtractConvex
} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';

const area=ring=>Math.abs(signedArea(ring));
const total=rings=>rings.reduce((a,p)=>a+area(p),0);
const difference=(a,b)=>Math.max(0,area(a)-total(subtractConvex(a,b)));
const fixed=x=>Math.round(x*1000)/1000;
const summary=()=>({beforeOverlap:0,afterOverlap:0,outerGaps:0,newCoverage:0,badSeams:0});
const buildings=WORLD.buildings.filter(b=>!(b.minHeight>0||b.minY>0)).map(b=>[b.p,...b.holes??[]]);
const index=polys=>spatialIndex(polys,p=>bounds(p[0]),32);
const solids=index(buildings),shops=index(shopPavingMasks()),excluded=new Set(),empty=new Set();
const polyArea=p=>area(p[0])-total(p.slice(1));
const extra=(a,b,oldA,oldB)=>[a,b].flatMap(p=>subtractConvex(p,oldA)).flatMap(p=>subtractConvex(p,oldB));
// Resolve the exceptions offline. Do not load every building and shop in the
// road module on mobile or assume the missing outer wedge is unoccupied.
const proposed=roadBendCaps(WORLD.roads,empty),skipped={building:0,shop:0};
for(let i=1;i<WORLD.roads.length;i++){
  const a=WORLD.roads[i-1],b=WORLD.roads[i];
  if(!(proposed.get(a)?.[2]&2))continue;
  const isolated=roadBendCaps([a,b],empty);
  const wedges=extra(roadRing(a,a.w,.06,isolated),roadRing(b,b.w,.06,isolated),roadRing(a),roadRing(b));
  if(!wedges.length)continue;
  for(const [kind,near] of [['building',solids],['shop',shops]]){
    for(const polygon of near(...a.b,11)){
      const amount=wedges.reduce((sum,w)=>sum+clipping.intersection([w],polygon).reduce((s,p)=>s+polyArea(p),0),0);
      if(amount>1e-6){excluded.add(a.b.join(':'));skipped[kind]++;break;}
    }
  }
}
if(process.argv.includes('--refresh')){
  const data=[...excluded].sort().map(p=>"  '"+p+"'").join(',\n');
  writeFileSync(new URL('../../src/games/tirana-environment/occupiedCorners.mjs',import.meta.url),
    '// © OpenStreetMap contributors, ODbL. Projected X:Z nodes where a new asphalt\n'+
    '// corner would cross a building or a shop threshold. Regenerate with\n'+
    '// node webapp/scripts/tirana/auditStreetJoins.mjs --refresh\n'+
    'export const occupiedCorners=new Set([\n'+data+'\n]);\n');
}else if(excluded.size!==occupiedCorners.size||[...excluded].some(p=>!occupiedCorners.has(p))){
  throw Error('Stale building or shop mask. Inspect changed footprints and run with --refresh.');
}
const results={skipped,pairs:0,classes:{},distinctNames:0,asphalt:summary(),mask:summary(),paving:summary()};
const caps=roadBendCaps(WORLD.roads,excluded),names=new Set(),centralExamples=[];
for(let i=1;i<WORLD.roads.length;i++){
  const a=WORLD.roads[i-1],b=WORLD.roads[i];
  if(!(caps.get(a)?.[2]&2))continue;
  const type=a.highway??'archived';
  results.pairs++;
  results.classes[type]=(results.classes[type]||0)+1;
  if(a.name)names.add(a.name);
  // Isolate this end of each segment for the area delta. Also check that
  // both sides meet and remain convex with ALL ends enabled in the map.
  const isolated=roadBendCaps([a,b],excluded);
  for(const [key,ring] of [
    ['asphalt',(r,c)=>roadRing(r,r.w,.06,c)],
    ['mask',(r,c)=>roadRing(r,r.w+.04,.1,c)],
    ['paving',generatedPavingRing]
  ]){
    const oldA=ring(a),oldB=ring(b),newA=ring(a,caps),newB=ring(b,caps);
    const stats=results[key];
    stats.beforeOverlap+=difference(oldA,oldB);
    stats.afterOverlap+=difference(newA,newB);
    const gap=total(extra(ring(a,isolated),ring(b,isolated),oldA,oldB));
    if(gap>1e-5){
      stats.outerGaps++;stats.newCoverage+=gap;
      if(key==='asphalt'&&Math.hypot(...a.b)<850)centralExamples.push({
        name:a.name,a:a.a,node:a.b,b:b.b,area:fixed(gap)
      });
    }
    if(!isConvex(newA)||!isConvex(newB)||signedArea(newA)>=0||signedArea(newB)>=0||
      [0,1].some(k=>Math.abs(newA[1][k]-newB[0][k])>1e-7||Math.abs(newA[2][k]-newB[3][k])>1e-7)){
      stats.badSeams++;
    }
  }
}
results.distinctNames=names.size;
for(const obj of [results.asphalt,results.mask,results.paving]){
  for(const key of Object.keys(obj))obj[key]=fixed(obj[key]);
  if(obj.badSeams||obj.afterOverlap>.001)process.exitCode=1;
}
console.log(JSON.stringify({...results,centralExamples:centralExamples.sort((a,b)=>b.area-a.area).slice(0,8)},null,2));
