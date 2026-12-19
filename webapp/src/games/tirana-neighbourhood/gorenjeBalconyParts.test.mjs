import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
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

test('only the painted aprons change on both mapped Petro blocks',()=>{
 const floors=Array.from({length:8},(_,i)=>({y:3.2+(i+.52)*3.2,height:1.65}));
 const parts=petroGorenjeUpperParts(NEIGHBOURHOOD.buildings);
 assert.equal(parts.length,2);
 // Freeze the actual pre-edit boxes/order/other material roles for these
 // eight storeys. Normalize the new apron color back to its old value.
 const receipts={
  '98227869699':[405,144,'fdbbfdd11ac7c3f58d497531b24f1a9bf3aad16e443e51ec019a9b72ac06afd4'],
  '98227869700':[270,96,'24a8ee3a419aa2305597a64e5df4847eb0dc9ab8c9cefbde2951ea1e0d99c2cf']
 };
 for(const part of parts){
  const boxes=facadeEdges(part.p).flatMap(edge=>gorenjeBalconyParts(part,edge,floors,true));
  const shared=facadeEdges(part.p).flatMap(edge=>gorenjeBalconyParts(part,edge,floors));
  assert.deepEqual(shared,boxes.map(b=>b.color===0xc9ae7b?{...b,color:0xd8cbaa}:b));
  const [count,painted,before]=receipts[part.id];
  assert.equal(boxes.length,count);
  const ochre=boxes.filter(b=>b.color===0xc9ae7b);
  assert.equal(ochre.length,painted);
  assert.ok(ochre.every(b=>b.h===.63&&(b.d===.10||b.d===.86)));
  assert.ok(boxes.some(b=>b.color===0xd6cbb0&&b.d===.92));
  assert.equal(createHash('sha256').update(JSON.stringify(boxes.map(
   ({u,y,z,w,h,d,color})=>[u,y,z,w,h,d,color===0xc9ae7b?0xd8cbaa:color]
  ))).digest('hex'),before);
 }
});
