import assert from 'node:assert/strict';
import {test} from 'node:test';
import clipping from 'polygon-clipping';
import {footprintIndex} from '../tirana-city-source/footprintIndex.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';

// Check the entire projected strip, including the space between the balconies.
// Sample the wall every 4 m or less. A 4 m index margin covers the distance
// to the nearest sample (2 m) plus the maximum allowed projection (1.4 m).
const nearby=footprintIndex(NEIGHBOURHOOD.buildings,80,4);
function checkNeighbours(source,edge,parts){
 const {a,b,nx,nz,length,ux,uz}=edge;
 const depth=Math.max(...parts.map(p=>p.z+p.d/2));
 const offset=([x,z])=>[x+nx*depth,z+nz*depth];
 const strip=[[a,b,offset(b),offset(a)]];
 const steps=Math.ceil(length/4),others=new Set();
 for(let i=0;i<=steps;i++){
  const u=length*i/steps;
  for(const neighbour of nearby(a[0]+ux*u,a[1]+uz*u))others.add(neighbour);
 }
 for(const other of others){
  if(source===other)continue;
  const footprint=[other.p,...(other.holes??[])];
  assert.deepEqual(clipping.intersection(strip,footprint),[],source.id+' wall intersects '+other.id);
 }
}

const examples=[
 {id:'173614256',edges:[5],levels:2,limit:160},
 {id:'463111206',edges:[0],levels:2,limit:30},
 {id:'454115131',edges:[9],levels:6,limit:160},
 {id:'289794187',edges:[2],levels:5,limit:200},
 {id:'1175780292',edges:[5],levels:7,limit:650},
 {id:'1312988322',edges:[0,1],levels:12,limit:520},
 {id:'1175486093',edges:[0,1],levels:5,limit:470},
 {id:'713118668',edges:[9,13],levels:5,limit:175},
 {id:'713118669',edges:[9,11,15,17],levels:5,limit:235},
 {id:'1313225222',edges:[2,3,4,5],levels:6,limit:310},
 {id:'1115505114',edges:[0,1],levels:6,limit:255},
 {id:'725886387',edges:[0],levels:3,limit:230},
 {id:'725694958',edges:[4,5],levels:8,limit:480},
 {id:'1313105622',edges:[5,6],levels:7,limit:355},
 {id:'725919733',edges:[0],levels:6,limit:290},
 {id:'1313105632',edges:[16,18,19,20],levels:7,limit:540},
 {id:'1222377840',edges:[1],levels:5,limit:420},
 {id:'1222377843',edges:[12],levels:8,limit:440},
 {id:'1290356267',edges:[1],levels:6,limit:330},
 {id:'1177347031',edges:[3],levels:5,limit:260},
 {id:'479939690',edges:[1],levels:3,limit:60},
 {id:'732730001',edges:[0,3],levels:3,limit:90},
 {id:'424832544',edges:[10,11],levels:6,limit:700},
 {id:'1268839477',edges:[1],levels:4,limit:300},
 {id:'1210708944',edges:[3],levels:4,limit:400},
 {id:'1185063314',edges:[4],levels:4,limit:450},
 {id:'1176728866',edges:[3],levels:9,limit:200},
 {id:'1176728867',edges:[2],levels:9,limit:150},
 {id:'1303992485',edges:[7],levels:3,limit:70},
 {id:'1290434628',edges:[20],levels:7,limit:100},
 ...['1300707933','1300707934','1300707929'].map(id=>({id,edges:[3],levels:3,limit:135})),
 {id:'1184338118',edges:[1],levels:5,limit:360},
 {id:'1539134582',edges:[5],levels:6,limit:100},
 {id:'380042288',edges:[0],levels:3,limit:20},
 {id:'480743939',edges:[0,3],levels:2,limit:100},
 {id:'1267688573',edges:[6],levels:4,limit:70},
 {id:'449530204',edges:[2],levels:8,limit:300},
 {id:'1307773703',edges:[2],levels:4,limit:130},
 {id:'1232994921',edges:[0],levels:7,limit:290},
 {id:'1317722127',edges:[4],levels:4,limit:300},
];
for(const {id,edges,levels,limit} of examples){
 const source=NEIGHBOURHOOD.buildings.find(b=>b.id===id);
 const feature=reviewedBuildingHeight(source);
 const rows=Array.from({length:levels},(_,i)=>({y:(i+.52)*3.2}));
 test(id+' authors only the observed edges above the shop zone',()=>{
  assert.strictEqual(feature.p,source.p);
  assert.deepEqual([feature.reviewedElevation].flat(),edges);
  assert.equal(feature.visualLevels,levels);
  assert.ok(Math.abs(feature.h-levels*3.2)<1e-8);
  let count=0;
  for(const edge of facadeEdges(feature.p)){
   const selected=edges.includes(feature.p.indexOf(edge.a));
   const parts=reviewedFrontage(feature,edge,rows);
   assert.equal(parts.length>0,selected);
   if(!selected)continue;
   const unglazed=id==='725886387'||id==='1312988322'&&edge.a===feature.p[0];
   assert.equal(parts.some(p=>p.bay),!unglazed);
   const visibleRows=new Set(parts.filter(p=>p.bay).map(p=>Math.floor(p.y/3.2)));
   if(unglazed){
    assert.equal(visibleRows.size,0);
    if(id==='725886387'){
     const bays=parts.filter(p=>p.color===0x343637);
     for(const row of [1,2])assert.equal(bays.filter(p=>Math.floor(p.y/3.2)===row).length,5);
    }
   }else if(id==='479939690'){
    // The nine upper panels on the Sauk frontage are opaque during both day and night.
    assert.deepEqual([...visibleRows],[1]);
    assert.equal(parts.filter(p=>p.color===0xe8c355&&p.y>6.4&&!p.bay).length,9);
   }else for(let i=1;i<levels;i++)assert.ok(visibleRows.has(i),id+' missing glazing on level '+i);
   for(const p of parts){
    assert.ok(p.w>0&&p.h>0&&p.d>0);
    assert.ok(p.u-p.w/2>=-1e-8&&p.u+p.w/2<=edge.length+1e-8);
    assert.ok(p.y-p.h/2>=3.24-1e-8&&p.y+p.h/2<=feature.h+1e-8);
    assert.ok(p.z+p.d/2<1.4);
   }
   checkNeighbours(source,edge,parts);
   count+=parts.length;
   assert.deepEqual(reviewedFrontage(feature,edge,rows.slice(1)),[]);
  }
  assert.ok(count<limit);
 });
 test(id+' keeps newer explicit metadata authoritative',()=>{
  for(const tags of [{'building:material':'brick'},{'building:colour':'pink'}]){
   const variant=reviewedBuildingHeight({...source,tags:{...source.tags,...tags}});
   assert.equal(variant.visualLevels,levels);
   assert.equal(variant.reviewedWall,undefined);
   assert.equal(variant.reviewedElevation,undefined);
  }
  const p=source.p.map((v,i)=>i===1?[v[0]+.03,v[1]]:v);
  const moved={...source,p};
  assert.strictEqual(reviewedBuildingHeight(moved),moved);
  for(const tag of ['height','building:levels','roof:height']){
   const tagged={...source,tags:{...source.tags,[tag]:'2'}};
   assert.strictEqual(reviewedBuildingHeight(tagged),tagged);
  }
 });
}
