// Compare the indexed road strips and near sidewalk polygons with and without
// the street-edge fit. No writes, external resources or scene startup.
import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const source=new URL('../../src/games/tirana-environment/',import.meta.url);
const bundle=await build({
  stdin:{resolveDir:fileURLToPath(source),contents:`
    export {WORLD} from '../tiranastreets/shared/world.mjs';
    export {urbanDistance} from '../tirana-east/terrainCore.mjs';
    export {mappedPerimeterCells} from './mappedPerimeterPlan.mjs';
    export {staticRoadBends,splitRoadCells,roadRing,generatedPavingRing,signedArea,
      junctionCutSteps,cutJunctionStrip} from './roadSurfaceCore.mjs';
    export {appendStreetStrip,compactStreetIndices} from '../tirana-neighbourhood/streetSampling';
    export {PavingMasks} from './pavingPartition';
    export {carriagewayEdgeCuts,footingsForCell} from './streetEdgeFit';
    export {pavingCell,groundFootprints} from './roadSurfaceRegistry';
  `},platform:'node',format:'cjs',bundle:true,write:false,define:{'import.meta.env.BASE_URL':'"/"'}
});
const mod={exports:{}};
new Function('module',bundle.outputFiles[0].text)(mod);
const {WORLD,urbanDistance,mappedPerimeterCells,staticRoadBends,splitRoadCells,roadRing,
  generatedPavingRing,signedArea,junctionCutSteps,cutJunctionStrip,appendStreetStrip,
  compactStreetIndices,PavingMasks,carriagewayEdgeCuts,footingsForCell,pavingCell,groundFootprints}=mod.exports;
function complete(gen){
  for(let item=gen.next();;item=gen.next())if(item.done)return item.value;
}
const bends=staticRoadBends(WORLD.roads),ground=complete(groundFootprints());
const flat=([x,z])=>urbanDistance(x,z)===0;
const area=r=>Math.abs(signedArea(r));
const polygonArea=([outer,...holes])=>holes.reduce((s,h)=>s-area(h),area(outer));
const areaOf=parts=>parts.reduce((s,p)=>s+polygonArea(p),0);
const districts=new Map();
for(const r of WORLD.roads){
  if(r.tunnel||!Number.isFinite(r.w)||r.w<=0)continue;
  const key=Math.floor((r.a[0]+r.b[0])/1920)+':'+Math.floor((r.a[1]+r.b[1])/1920);
  if(!districts.has(key))districts.set(key,[]);
  districts.get(key).push(r);
}
const road={segments:0,affected:0,districts:0,trianglesBefore:0,trianglesAfter:0,removed:0,remaining:0,outer:0};
const streets=new Set();
let examples=0;
for(const rows of districts.values()){
  const joins=complete(junctionCutSteps(rows,bends,flat));
  let changed=false;
  for(const r of rows){
    if(r.walk||r.bridge)continue;
    const ring=roadRing(r,r.w,.06,bends);
    if(!ring)continue;
    road.segments++;
    const clips=carriagewayEdgeCuts(r,ring,ground);
    if(!clips)continue;
    if(!ring.every(flat)){road.outer++;continue;}
    const strip={positions:[],indices:[],styles:[]};
    appendStreetStrip(strip,ring,r.w,.09,5);
    // Independently subtract the selected edge footprints from the result.
    // Even if the total area fell, a remaining face could still cross a wall.
    const occupied=new PavingMasks();
    for(const clip of clips)occupied.add([clip]);
    const faces=(masks,verify=false)=>{
      const batch={positions:strip.positions.slice(),indices:strip.indices.slice(),styles:strip.styles.slice()};
      if(masks.length){
        cutJunctionStrip(batch,0,masks,.09,5);
        compactStreetIndices(batch,0);
      }
      const {indices,positions}=batch;
      let sum=0;
      for(let i=0;i<indices.length;i+=3){
        const tri=indices.slice(i,i+3).map(j=>[positions[3*j],positions[3*j+2]]);
        sum+=area(tri);
        if(verify)road.remaining+=Math.max(0,area(tri)-areaOf(occupied.cut([tri])));
      }
      return {sum,count:indices.length/3};
    };
    const other=joins.get(r)??[],before=faces(other),after=faces([...other,...clips],true);
    const delta=before.sum-after.sum;
    assert.ok(delta>=-1e-6&&after.sum>=0,JSON.stringify({r,delta}));
    if(delta<1e-6)continue;
    if(examples<4&&r.name&&delta>2){console.log('street',r.name,r.a,r.b,delta);examples++;}
    if(r.name)streets.add(r.name);
    changed=true;
    road.affected++;road.removed+=delta;
    road.trianglesBefore+=before.count;road.trianglesAfter+=after.count;
  }
  if(changed)road.districts++;
}
console.log('Road strip results',road,'named streets',streets.size);
const grid=mappedPerimeterCells(WORLD);
const paving={cells:0,affected:0,raised:0,aprons:0,remaining:0};
const names=new Set();
for(const cell of splitRoadCells(WORLD.roads,240,bends).values()){
  const pads=footingsForCell(grid,cell.bounds);
  if(!pads||!cell.roads.some(r=>{
    const ring=!r.walk&&generatedPavingRing(r,bends);
    return ring&&area(ring)-areaOf(pads.cut([ring]))>1e-7;
  }))continue;
  paving.cells++;
  let diff=0;
  for(const item of pavingCell(cell,bends)){
    if(!item||item.r.walk)continue;
    const {polygon,raised}=item;
    const delta=polygonArea(polygon)-areaOf(pads.cut(polygon));
    if(delta>1e-7){
      if(item.r.name)names.add(item.r.name);
      diff+=delta;
      paving[raised?'raised':'aprons']+=delta;
    }
  }
  if(diff<1e-7)continue;
  if(paving.affected<4)console.log('paving',cell.key,diff);
  paving.affected++;
  for(const item of pavingCell(cell,bends,pads)){
    if(!item||item.r.walk)continue;
    paving.remaining+=Math.max(0,polygonArea(item.polygon)-areaOf(pads.cut(item.polygon)));
  }
}
console.log('Paving results',paving,[...names].sort());
assert.ok(road.affected>0&&road.remaining<.001&&paving.affected>0&&paving.remaining<.001);
