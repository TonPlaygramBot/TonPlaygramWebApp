// Run with node webapp/scripts/tirana/auditStreetJoins.mjs from the repository root.
// Pairwise planar comparison, before buildings, water, third streets or terrain.
import {writeFileSync} from 'node:fs';
import clipping from 'polygon-clipping';
import {spatialIndex,bounds} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {shopPavingMasks} from '../../src/games/tirana-street-life/barrikadaPaving.mjs';
import {occupiedCorners} from '../../src/games/tirana-environment/occupiedCorners.mjs';
import {WORLD} from '../../src/games/tiranastreets/shared/world.mjs';
import {WORLD as NOVEMBER} from '../../src/games/tiranastreets-november/shared/world.mjs';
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
if(WORLD.roads.length!==NOVEMBER.roads.length||WORLD.roads.some((r,i)=>r!==NOVEMBER.roads[i])){
  throw Error('The two road lists no longer share the same records in the same order. Audit separately.');
}
const local=r=>['residential','service','living_street'].includes(r.highway);
// Resolve the exceptions offline. Do not load every building and shop in the
// road module on mobile or assume the missing outer wedge is unoccupied.
const proposed=roadBendCaps(WORLD.roads,empty),skipped={building:0,shop:0};
for(let i=1;i<WORLD.roads.length;i++){
  const a=WORLD.roads[i-1],b=WORLD.roads[i];
  // Local joins only trim existing strips. Check that invariant below.
  if(local(a)||!(proposed.get(a)?.[2]&2))continue;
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
const group=()=>({pairs:0,classes:{},distinctNames:0,asphalt:summary(),mask:summary(),paving:summary()});
const arterial=group(),neighbourhood=group();
const nodes=new Set(),cells=new Set();
const caps=roadBendCaps(WORLD.roads,excluded),names=new Set(),localNames=new Set(),centralExamples=[];
for(let i=1;i<WORLD.roads.length;i++){
  const a=WORLD.roads[i-1],b=WORLD.roads[i];
  if(!(caps.get(a)?.[2]&2))continue;
  const results=local(a)?neighbourhood:arterial;
  if(local(a)){
    nodes.add(a.nodeB);
    cells.add(a.b.map(v=>Math.floor(v/500)).join(':'));
  }
  const type=a.highway??'archived';
  results.pairs++;
  results.classes[type]=(results.classes[type]||0)+1;
  if(a.name)(local(a)?localNames:names).add(a.name);
  // Isolate this end of each segment for the area delta. Also check that
  // both sides meet and remain convex with ALL ends enabled in the map.
  const isolated=roadBendCaps([a,b],excluded);
  // Prior local joins extended the outer corner without shortening the
  // inner one. At <= 6 cm the default extension already covers the turn.
  const turn=isolated.get(a)[1];
  const previous=local(a)?new Map([[a,[0,turn]],[b,[turn,0]]]):undefined;
  for(const [key,ring] of [
    ['asphalt',(r,c)=>roadRing(r,r.w,.06,c)],
    ['mask',(r,c)=>roadRing(r,r.w+.04,.1,c)],
    ['paving',generatedPavingRing]
  ]){
    const oldA=ring(a,previous),oldB=ring(b,previous),newA=ring(a,caps),newB=ring(b,caps);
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
arterial.distinctNames=names.size;
neighbourhood.distinctNames=localNames.size;
neighbourhood.distinctNodes=nodes.size;
neighbourhood.cells500m=cells.size;
if(process.argv.includes('--mesh')){
  // Node 24 can run the actual renderer's TypeScript sampler. Count flat
  // candidates before plaza cuts, district selection and GPU conversion.
  const {appendStreetStrip,STREET_EDGE}=await import('../../src/games/tirana-neighbourhood/streetSampling.ts');
  const {urbanDistance}=await import('../../src/games/tirana-east/terrainCore.mjs');
  const mesh={flat:0,triangles:0,longest:0,localStrips:0,localTriangles:0};
  const batch={positions:[],indices:[],styles:[]};
  const {positions:p,indices:idx}=batch;
  for(const r of WORLD.roads){
    if(r.tunnel)continue;
    const polygon=roadRing(r,r.w,.06,caps);
    if(!polygon?.every(([x,z])=>urbanDistance(x,z)===0))continue;
    p.length=idx.length=batch.styles.length=0;
    appendStreetStrip(batch,polygon,r.w,.09,0);
    mesh.flat++;
    mesh.triangles+=idx.length/3;
    if(local(r)&&caps.get(r)?.[2]){
      mesh.localStrips++;
      mesh.localTriangles+=idx.length/3;
    }
    let sum=0;
    for(let i=0;i<idx.length;i+=3){
      const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2];
      const twice=(p[b+2]-p[a+2])*(p[c]-p[a])-(p[b]-p[a])*(p[c+2]-p[a+2]);
      if(!(twice>0))throw Error('Folded or empty triangle on '+r.id);
      sum+=twice/2;
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        mesh.longest=Math.max(mesh.longest,Math.hypot(p[u]-p[v],p[u+2]-p[v+2]));
      }
    }
    if(Math.abs(sum-area(polygon))>1e-6||mesh.longest>STREET_EDGE+.001||idx.length>256*6)
      throw Error('Area, sampling or batch budget changed on '+r.id);
  }
  neighbourhood.mesh=mesh;
}
for(const results of [arterial,neighbourhood])for(const obj of [results.asphalt,results.mask,results.paving]){
  for(const key of Object.keys(obj))obj[key]=fixed(obj[key]);
  if(obj.badSeams||obj.afterOverlap>.001||(results===neighbourhood&&obj.outerGaps))process.exitCode=1;
}
console.log(JSON.stringify({skipped,...arterial,neighbourhood,centralExamples:centralExamples.sort((a,b)=>b.area-a.area).slice(0,8)},null,2));
