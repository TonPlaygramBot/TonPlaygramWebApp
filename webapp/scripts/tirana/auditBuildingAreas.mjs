// Offline only. A disagreement is a review lead, never a building to insert.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import clipping from 'polygon-clipping';
import {WORLD as streets} from '../../src/games/tiranastreets/shared/world.mjs';
import {WORLD as november} from '../../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../../src/games/kartroyale/racingWorld.mjs';
import {bounds,signedArea} from '../../src/games/tirana-environment/roadSurfaceCore.mjs';

const source=JSON.parse(readFileSync(process.argv[2],'utf8'));
const rings=b=>[b.p,...b.holes??[]];
const area=polygon=>polygon.reduce((s,ring,i)=>s+(i?-1:1)*Math.abs(signedArea(ring)),0);
const [left,top,right,bottom]=streets.bounds;
const current=new Map(streets.buildings.map(b=>[String(b.id),b]));
assert.equal(current.size,streets.buildings.length);
for(const world of [november,racing]){
 assert.equal(current.size,world.buildings.length);
 for(const b of world.buildings){
  const other=current.get(String(b.id));
  assert.ok(other,b.id);
  assert.deepEqual(rings(b),rings(other),b.id);
 }
}

// The order of OSM inner rings, winding direction and initial vertex may
// change between assemblers. Never compare unordered bags of coordinates.
function key(ring){
 const vs=ring.map(p=>p.join(','));
 let min=0;
 for(let i=1;i<vs.length;i++)if(vs[i]<vs[min])min=i;
 const reordered=[...vs.slice(min),...vs.slice(0,min)];
 const a=reordered.join(';'),b=[reordered[0],...reordered.slice(1).reverse()].join(';');
 return a<b?a:b;
}
const shape=([outer,...holes])=>[key(outer),...holes.map(key).sort()].join('|');
const bins=new Map();
function *cells(p){
 const [x,z,u,v]=bounds(p);
 for(let i=Math.floor(x/100);i<=Math.floor(u/100);i++){
  for(let j=Math.floor(z/100);j<=Math.floor(v/100);j++)yield i+','+j;
 }
}
for(const b of current.values())for(const cell of cells(b.p)){
 if(!bins.has(cell))bins.set(cell,[]);
 bins.get(cell).push(b);
}
function classify(polygon){
 const nearby=new Set();
 for(const cell of cells(polygon[0]))for(const b of bins.get(cell)??[])nearby.add(b);
 for(const b of nearby){
  const overlap=clipping.intersection(polygon,rings(b)).reduce((s,part)=>s+area(part),0);
  if(overlap>.05)return 'overlap';
 }
 return 'separate';
}

const stats=()=>({exact:0,changed:0,overlap:0,separate:0});
const counts={ways:stats(),relations:stats()},confirmed=[],queue=[];
for(const [id,[tags,components,version]] of Object.entries(source)){
 for(const [index,polygon] of components.entries()){
  if(!polygon[0].every(([x,z])=>x>=left&&z>=top&&x<=right&&z<=bottom))continue;
  const component=components.length>1?id+'/'+index:id;
  const b=current.get(component);
  const result=b?(shape(polygon)===shape(rings(b))?'exact':'changed'):classify(polygon);
  counts[id.startsWith('relation/')?'relations':'ways'][result]++;
  if(b?.reviewedCentralRelation){
   assert.equal(result,'exact',component);
   assert.equal(version,b.sourceVersion);
   for(const k of ['building','building:levels','height'])assert.equal(b.tags[k],tags[k],component);
   confirmed.push(component);
  }else if(result!=='exact'){
   queue.push({component,result,version,squareMetres:Math.round(area(polygon)),tags});
  }
 }
}
assert.equal(confirmed.length,4);
console.log(JSON.stringify({buildings:current.size,counts,confirmed,queue},null,2));
