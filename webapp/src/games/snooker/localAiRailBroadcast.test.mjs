import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {snookerLocalAiRailScope,snookerLocalAiRailAllowed,snookerDisplayedCamera,snookerRailFrameDue,snookerAutomaticStrokeRail} from './localAiRailBroadcast.mjs';

test('normal free local AI scope excludes all other modes, stakes and table IDs',()=>{
 for(const mode of ['ai','online','career','tournament',undefined])for(const playType of ['regular','training','tournament',undefined])
 for(const career of [false,true])for(const tournament of [false,true])for(const tableId of ['',null,'remote'])
 for(const stakeAmount of [0,1,-1,undefined,NaN])for(const hasStakeParam of [false,true]){
  assert.equal(snookerLocalAiRailScope({mode,playType,career,tournament,tableId,stakeAmount,hasStakeParam}),
   mode==='ai'&&playType==='regular'&&!career&&!tournament&&!tableId&&stakeAmount===0&&!hasStakeParam);
 }
});
test('all render owners are exclusive, and both authoritative seats must agree',()=>{
 const good={scope:true,isAiTurn:true,aiEnabled:true,online:false,hudTurn:1,hudOver:false,framePlayer:'B',localSeat:'A',
 frameOver:false,cueVisible:true,replay:false,activeShot:false,pocket:false,remote:false,top:false,look:false,gallery:false,inHand:false};
 const keys=['scope','isAiTurn','aiEnabled','online','hudOver','frameOver','cueVisible','replay','activeShot','pocket','remote','top','look','gallery','inHand'];
 for(let mask=0;mask<2**keys.length;mask++){
  const state={...good};keys.forEach((key,i)=>{if(mask>>i&1)state[key]=!good[key]});
  assert.equal(snookerLocalAiRailAllowed(state),mask===0);
 }
 for(const framePlayer of ['A','B',null,undefined])for(const localSeat of ['A','B',null,undefined])for(const hudTurn of [0,1,undefined]){
  assert.equal(snookerLocalAiRailAllowed({...good,framePlayer,localSeat,hudTurn}),
   hudTurn===1&&['A','B'].includes(framePlayer)&&['A','B'].includes(localSeat)&&framePlayer!==localSeat);
 }
});
test('only stale rail handoff forces an extra render',()=>{
 for(const paced of [false,true])for(const was of [false,true])for(const allowed of [false,true]){
  assert.equal(snookerRailFrameDue(paced,was,allowed),paced||(was&&!allowed));
 }
});
test('pointer projections follow the image actually rendered; original camera unchanged on return',()=>{
 const make=(x,y,z,aspect)=>{const camera=new THREE.PerspectiveCamera(40,aspect,.01,100);camera.position.set(x,y,z);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);return camera};
 const target=new THREE.Vector3(.12,0,.36),ray=new THREE.Raycaster();
 for(const aspect of [360/800,390/844,430/932,844/390]){
  const base=make(.4,1.5,2.3,aspect),spectator=make(0,4,-5,aspect),fallback=make(-1,2,3,aspect);
  const baseMatrix=base.matrixWorld.toArray(),baseProjection=base.projectionMatrix.toArray();
  for(const was of [false,true])for(const active of [base,null,undefined]){
   const shown=snookerDisplayedCamera(was,spectator,active,fallback);
   const expected=was?spectator:(active??fallback);
   assert.equal(shown,expected);
   const ndc=target.clone().project(expected);
   ray.setFromCamera(new THREE.Vector2(ndc.x,ndc.y),shown);
   assert.ok(ray.ray.distanceToPoint(target)<1e-8);
  }
  assert.deepEqual(base.matrixWorld.toArray(),baseMatrix);
  assert.deepEqual(base.projectionMatrix.toArray(),baseProjection);
 }
});

test('timed auto rail is not an explicit player choice during an actual visible AI stroke',()=>{
 for(const shooting of [false,true])for(const cueAnimating of [false,true])for(const visible of [false,true])for(const preShotTop of [false,true])for(const manualTop of [false,true])for(const variant of ['rail','top',undefined]){
  assert.equal(snookerAutomaticStrokeRail({shooting,cueAnimating,visible,preShotTop,manualTop,variant}),shooting&&cueAnimating&&visible&&!preShotTop&&!manualTop&&variant==='rail');
 }
 const good={scope:true,isAiTurn:true,aiEnabled:true,online:false,hudTurn:1,framePlayer:'B',localSeat:'A',cueVisible:true};
 for(const top of [false,true])for(const manualTop of [false,true])for(const autoStrokeRail of [false,true])for(const activeShot of [false,true])for(const pocket of [false,true])for(const cueVisible of [false,true]){
  assert.equal(snookerLocalAiRailAllowed({...good,top,manualTop,autoStrokeRail,activeShot,pocket,cueVisible}),cueVisible&&!activeShot&&!pocket&&!manualTop&&(!top||autoStrokeRail));
 }
});
