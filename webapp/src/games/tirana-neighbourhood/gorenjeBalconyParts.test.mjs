import assert from 'node:assert/strict';
import {test} from 'node:test';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {petroGorenjeUpperParts} from '../tirana-tabakeve/petroGorenjeUpperParts.mjs';
import {gorenjeBalconyParts} from './gorenjeBalconyParts.mjs';
test('only the existing Gorenje upper frontage receives detailed projecting balconies',()=>{
 const [part]=petroGorenjeUpperParts(NEIGHBOURHOOD.buildings);
 const floors=Array.from({length:8},(_,i)=>({y:3.2+(i+.52)*3.2,height:1.65}));
 const edges=facadeEdges(part.p);
 assert.ok(edges.some(e=>e.nz<=-.9&&e.length>=9));
 for(const edge of edges){
  const detail=gorenjeBalconyParts(part,edge,floors);
  if(edge.nz>-.9||edge.length<9){assert.equal(detail.length,0);continue;}
  assert.equal(detail.filter(d=>d.d===.92).length,16);
  assert.ok(detail.some(d=>d.color===0x547183));
  assert.ok(detail.some(d=>d.color===0x4d5148));
  assert.ok(detail.every(({u,y,z,w,h,d})=>u-w/2>0&&u+w/2<edge.length&&y-h/2>part.minHeight&&y+h/2<part.h&&z-d/2>=0));
  assert.deepEqual(gorenjeBalconyParts({...part,sourceBuildingId:'other'},edge,floors),[]);
 }
});
