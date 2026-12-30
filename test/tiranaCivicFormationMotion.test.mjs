import test from 'node:test';
import assert from 'node:assert/strict';
import {WORLD} from '../webapp/src/games/tiranastreets-november/shared/world.mjs';
import {StreetWorld} from '../webapp/src/games/tiranastreets-november/street-career/spatialCore.mjs';
import {groundHeight} from '../webapp/src/games/tirana-east/terrainCore.mjs';
import {squareCivicCastPlan,squareCastAnchors,squareCastSelection} from '../webapp/src/games/tiranastreets-november/street-career/city/squareCivicCastPolicy.mjs';
import {guestVisit} from '../webapp/src/games/tiranastreets-november/street-career/city/venueGuestPolicy.mjs';
import {findCivicFormationWalk,offsetCivicFormation,createCivicWalkState,advanceCivicWalk} from '../webapp/src/games/tiranastreets-november/street-career/city/civicFormationMotion.mjs';
const tiny=[{id:'a',seed:0,center:{x:1,z:0},anchors:[{x:1,z:0}]},{id:'b',seed:1,center:{x:-1,z:0},anchors:[{x:-1,z:0},{x:-3.4,z:0}]}];
const walk=findCivicFormationWalk(tiny,()=>true);
test('walk preflight includes every anchor and fails closed when no shared path fits',()=>{
 assert.ok(walk);assert.equal(walk.length,2.5);
 assert.equal(findCivicFormationWalk(tiny,p=>tiny.flatMap(g=>g.anchors).some(a=>a.x===p.x&&a.z===p.z)),null);
 assert.equal(findCivicFormationWalk([],()=>true),null);
});
test('single shared cursor stops all guests if any anchor blocked and resumes without catch-up',()=>{
 const state=createCivicWalkState();
 for(let i=0;i<90;i++)advanceCivicWalk(state,walk,i/60,false,()=>true);
 assert.ok(state.position>0);const held=state.position;const travelled=state.travelled;
 const blocked=(distance)=>offsetCivicFormation(tiny,walk,distance).flatMap(g=>g.anchors).every(p=>p.x>-.5||p.z>.5);
 for(let i=90;i<300;i++){
  const frame=advanceCivicWalk(state,walk,i/60,false,blocked);
  assert.equal(frame.position,held);assert.equal(frame.speed,0);assert.equal(frame.blocked,true);
 }
 assert.equal(state.travelled,travelled);
 const resume=advanceCivicWalk(state,walk,120,false,()=>true);
 assert.ok(resume.position>held);assert.ok(resume.position-held<=.07200000001);
 const frozen=resume.position;
 for(let i=1;i<120;i++)assert.equal(advanceCivicWalk(state,walk,120+i/60,true,()=>true).position,frozen);
 assert.equal(advanceCivicWalk(state,walk,2,false,()=>true).position,frozen);
});
test('out-and-back turns only at endpoints and respects bounded walking speed',()=>{
 const state=createCivicWalkState();
 let turn=false,held=false,reverse=false,last=0;
 for(let i=0;i<1200;i++){
  const frame=advanceCivicWalk(state,walk,i/60,false,()=>true);
  assert.ok(frame.position>=0&&frame.position<=walk.length);
  assert.ok(frame.speed<=.72000000001);
  if(frame.position===walk.length)turn=true;
  if(turn&&frame.position===walk.length&&frame.speed===0)held=true;
  if(turn&&frame.position<last)reverse=true;
  last=frame.position;
 }
 assert.ok(turn&&held&&reverse);
});
test('actual Career plaza has a compact all-16 group and whole path stays clear with invariant spacing',()=>{
 const world=new StreetWorld(undefined,true,'solo');
 const staticClear=a=>!!squareCastAnchors({anchors:[a]},world,groundHeight,()=>true);
 const plan=squareCivicCastPlan(WORLD,staticClear),ids=plan.flatMap(g=>guestVisit(g.seed).map(a=>a.id));
 assert.equal(plan.length,13);assert.equal(new Set(ids).size,16);
 const route=plan[0].walk;
 assert.ok(route&&route.length>=1.5);
 assert.ok(plan.every(g=>g.walk===route));
 const base=plan.flatMap(g=>g.anchors),span=Math.max(...base.flatMap(a=>base.map(b=>Math.hypot(a.x-b.x,a.z-b.z))));
 assert.ok(span<=23,'compact cinematic cast');
 const distances=base.flatMap((a,i)=>base.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.z-b.z)));
 assert.ok(Math.min(...distances)>2);
 for(let d=0;d<=route.length;d+=.0625){
  const moving=offsetCivicFormation(plan,route,d);
  assert.ok(moving.every(g=>squareCastAnchors(g,world,groundHeight,()=>true)));
  const anchors=moving.flatMap(g=>g.anchors);
  const next=anchors.flatMap((a,i)=>anchors.slice(i+1).map(b=>Math.hypot(a.x-b.x,a.z-b.z)));
  next.forEach((v,i)=>assert.ok(Math.abs(v-distances[i])<1e-8));
  for(const cap of [2,4]){
   const selected=squareCastSelection(moving,moving[0].center,cap);
   assert.ok(selected.reduce((n,g)=>n+g.anchors.length,0)<=cap);
   assert.ok(selected.every(g=>g.anchors.length===guestVisit(g.seed).length));
  }
 }
});
