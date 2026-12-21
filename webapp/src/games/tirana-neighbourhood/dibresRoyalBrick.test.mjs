import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NEIGHBOURHOOD} from './data.mjs';
import {reviewedFrontage} from './reviewedFrontage.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';

const source=NEIGHBOURHOOD.buildings.find(b=>b.id==='1243582165');
const building=reviewedBuildingHeight(source);
const rows=Array.from({length:3},(_,i)=>({y:(i+.52)*3.2}));

test('adds clay relief only to the photographed upper corner on Dibrës',()=>{
 const edges=facadeEdges(building.p);
 const clayCount=[];
 for(const edge of edges){
  const before=reviewedFrontage(building,edge,rows);
  const after=reviewedFrontage(building,edge,rows,true);
  const clay=after.filter(part=>part.surface===1);
  clayCount.push(clay.length);
  assert.ok(clay.every(p=>p.y-p.h/2>3.2));
  assert.deepEqual(after.map(({surface,...part})=>part),before);
 }
 assert.deepEqual(clayCount,[0,2,2,0]);
});

test('explicit finish, changed footprint, or removed photo provenance cancels the relief',()=>{
 const stale=[
  {...building,tags:{...building.tags,'facade:material':'metal'}},
  {...building,visualHeightSource:'archived'},
  {...building,p:building.p.map(([x,z],i)=>[x+(i===3?.11:0),z])}
 ];
 for(const b of stale){
  const edges=facadeEdges(b.p);
  assert.ok(edges.flatMap(e=>reviewedFrontage(b,e,rows,true)).every(p=>p.surface!==1));
 }
});
