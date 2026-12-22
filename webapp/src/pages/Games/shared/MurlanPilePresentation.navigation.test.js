import { describe, it, expect } from 'vitest';
import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createTurnSeatFocus } from './turnSeatFocus.js';
import { createMurlanHand, murlanFanShape } from './murlanHand.js';
import { murlanSeatGrip } from './murlanSeatGrip.js';
import { murlanPileLayout, murlanUnderlay, MURLAN_LAND_READ_MS, murlanCameraBlend } from './murlanPresentation.js';
const model=.75,width=.4*model*1.04,height=.56*model*1.04,depth=.01*model*1.04,publicScale=1.14;
const felt=.72;

describe('Murlan physical card presentation',()=>{
 it('supports every collected card on the felt without interpenetration or a floating stack',()=>{
  const layout=murlanPileLayout(width,height,depth,publicScale,model);
  const geometry=new RoundedBoxGeometry(width,height,depth,14,depth*.45);
  const material=new T.MeshBasicMaterial(),mesh=new T.Mesh(geometry,material),box=new T.Box3();
  mesh.scale.set(1,1,layout.depthScale);let previous=felt;
  for(let i=0;i<54;i++){
   mesh.position.set(0,felt+layout.height(i),0);
   // Scatter only around the local card normal, not a tilted world axis.
   mesh.rotation.set(-Math.PI/2,0,Math.sin(i)*.017);mesh.updateMatrixWorld(true);box.setFromObject(mesh);
   expect(box.min.y).toBeGreaterThanOrEqual(previous-1e-7);
   expect(box.min.y-previous).toBeLessThan(.0003);previous=box.max.y;
  }
  expect(previous-felt).toBeLessThan(.09);geometry.dispose();material.dispose();
 });
 it('keeps both ancillary piles separate from any public combo regardless of the number of cards',()=>{
  const layout=murlanPileLayout(width,height,depth,publicScale,model);
  const scatterZ=height*.02,scatterX=width*.025,rotatedGrowth=Math.max(width,height)*.017/2;
  expect(layout.setback-height*(publicScale+1)*.5-scatterZ-rotatedGrowth).toBeGreaterThan(.04);
  expect(layout.side*2-width-2*scatterX-2*rotatedGrowth).toBeGreaterThan(.15);
 });
 it('keeps the existing underlay cap and next-seat hold across an ordinary play and pass',()=>{
  const old=[{id:'a'},{id:'b'}],latest=[{id:'c'}],discard=[...old];
  const previous={lastActionId:1,tableCards:old},state={lastActionId:2,lastAction:{type:'PLAY'},tableCards:latest,discardPile:discard};
  expect(murlanUnderlay(previous,state,[])).toEqual(old);
  expect(murlanUnderlay(state,{...state,lastActionId:3,lastAction:{type:'PASS'}},old)).toEqual(old);
  expect(murlanUnderlay(state,{...state,lastActionId:4,tableCards:[]},old)).toEqual([]);
  const focus=createTurnSeatFocus({matches:false}),until=960+MURLAN_LAND_READ_MS;
  focus.hold(2,until);expect(focus.step(3,until-1).seat).toBe(2);expect(focus.step(3,until).seat).toBe(3);
  expect(murlanCameraBlend(0,10000,false)).toBeLessThan(.34);
 });
 it('retains the same fully visible, ordered human fan under portrait and shifted landscape camera lenses',()=>{
  const geometry=new T.BoxGeometry(width,height,depth);const material=new T.MeshBasicMaterial();
  for(const [w,h] of [[360,844],[390,844],[430,844],[844,390],[932,430]]){
   const cam=new T.PerspectiveCamera(52,w/h,.1,5000);cam.position.set(0,3,5);cam.lookAt(0,.72,0);cam.updateProjectionMatrix();
   if(w>h){cam.zoom=.86;cam.setViewOffset(w,h,0,h*.19,w,h);}else{cam.zoom=1.06;cam.updateProjectionMatrix();}
   const parent=new T.Group(),fan=createMurlanHand(width,height,1.08,{matches:true});fan.resize(w,h);const cards=[];
   for(let i=0;i<27;i++){const card=new T.Mesh(geometry,material);parent.add(card);fan.add(card,i===4,false,0,0);cards.push(card);}expect(fan.update(cam,parent,100)).toBe(true);parent.updateMatrixWorld(true);
   for(let i=0;i<cards.length;i++){
    const p=cards[i].position.clone().project(cam);expect(Math.abs(p.x)).toBeLessThan(1);expect(Math.abs(p.y)).toBeLessThan(1);
    if(i)expect(p.x).toBeGreaterThan(cards[i-1].position.clone().project(cam).x);
   }
   expect(murlanFanShape(13,27).crown).toBeGreaterThan(murlanFanShape(0,27).crown);
   expect(murlanSeatGrip.slot(13,27).y).toBeGreaterThan(murlanSeatGrip.slot(0,27).y);
  }
  geometry.dispose();material.dispose();
 });
});
