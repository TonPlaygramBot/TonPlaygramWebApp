import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as streets} from '../tiranastreets/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {CORNER_GLASS,qemalCornerDetails,qemalReturn} from './QemalStafaCorner';

const id='682795211';
test('Qemal Stafa glass stays above ground shops and on the same two recorded corner walls in each world',()=>{
 assert.equal(REFERENCE_BUILDINGS[id].streetLifeCompatible,true);
 assert.equal(REFERENCE_BUILDINGS[id].photo,null);
 for(const world of [streets,november,racing]){
  const b=world.buildings.find((entry:{id:string})=>entry.id===id)!;
  assert.ok(b);
  const edges=facadeEdges(b.p);
  const covered=new Set<string|null>();
  qemalCornerDetails(b,edges,(e,colour,u,y,w,h)=>{
   if(colour!==CORNER_GLASS)return;
   const face=qemalReturn(e);
   assert.ok(face);
   covered.add(face);
   assert.ok(y-h/2>3.7&&y+h/2<9.55);
   assert.ok(u-w/2>=0&&u+w/2<=e.length);
  });
  assert.deepEqual([...covered].sort(),['south','west']);
  const layer=new ReferenceFacades(world,new Set([id]));
  try{
   assert.equal(layer.group.children.length,1);
   const root=layer.group.children[0];
   assert.equal(root.userData.osmWay,id);
   const glass=root.children.find(c=>c instanceof T.Mesh&&c.material.color.getHex()===CORNER_GLASS) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
   assert.ok(glass);
   assert.ok(!glass.material.userData.environmentWindow);
   glass.geometry.computeBoundingBox();
   assert.ok(glass.geometry.boundingBox!.min.y>3.7);
   assert.ok(glass.geometry.boundingBox!.max.y<9.55);
   assert.equal(new T.Box3().setFromObject(root).max.y,32);
   assert.ok(root.children.length<=5);
  }finally{layer.dispose();}
 }
});
test('a moved junction invalidates the glass band instead of extending it to a neighbour',()=>{
 const b=streets.buildings.find(b=>b.id===id)!;
 const shifted=b.p.map(([x,z])=>[x+.5,z]);
 let tagged=0;
 qemalCornerDetails(b,facadeEdges(shifted),(_,colour)=>{if(colour===CORNER_GLASS)tagged++;});
 assert.equal(tagged,0);
});
