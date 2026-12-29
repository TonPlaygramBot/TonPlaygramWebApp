import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {NEUTRAL_DETAIL_PROFILES,NeutralDetailReservation,neutralCivilianPose} from '../webapp/src/games/tiranastreets-november/street-career/neutralDetailRoster.mjs';
import {stableActorHash} from '../webapp/src/games/tiranastreets-november/street-career/humanRoster.mjs';

const ids=Array.from({length:200},(_,i)=>'ordinary-'+i).filter(id=>[1,5].includes(stableActorHash(id)%7));
const npc=(id,extra={})=>({id,kind:'civilian',health:100,motion:'walk',anim:'walk',speed:1.4,...extra});
const baseAsset={id:'tirana-citizen-0',url:'/existing.glb',roles:['civilian']};
test('one already pinned model may be shown after ordinary natural reentry, without a second claim',()=>{
 for(let k=0;k<15;k++){
  const reserve=new NeutralDetailReservation(),id=ids[k],n=npc(id);
  assert.equal(reserve.reopenAfterOffscreenCull(id),false);
  reserve.markOriginal(id);const profile=reserve.selectProfile(true,k);
  assert.equal(profile,NEUTRAL_DETAIL_PROFILES[k]);
  assert.equal(reserve.choose(n,baseAsset,true,true,stableActorHash(id)),false);
  assert.equal(reserve.reopenAfterOffscreenCull(id),true);
  assert.equal(reserve.choose(n,baseAsset,true,true,stableActorHash(id)),true);
  assert.equal(reserve.reopenAfterOffscreenCull(id),false);
  assert.equal(reserve.choose(npc(id,{motion:'run'}),baseAsset,true,true,stableActorHash(id)),false);
  assert.equal(reserve.choose(n,baseAsset,false,true,stableActorHash(id)),true);
  assert.equal(reserve.choose(npc(ids[k+1]),baseAsset,true,true,1),false);
  assert.equal(reserve.asset(baseAsset).url,profile.asset.url);
  reserve.endScope();assert.equal(reserve.reopenAfterOffscreenCull(id),false);
 }
});

const src=fs.readFileSync(new URL('../webapp/src/games/tiranastreets-november/street-career/SharedHumans.ts',import.meta.url),'utf8');
const start=src.indexOf('    const readyForReturn=');
// Stop before the separate march-reservation and appearance selection code.
const end=src.indexOf('    const poolForCity=',start);
assert.ok(start>=0&&end>start);
// Execute the actual host eviction loop (not a duplicate helper). All
// coordinates are arbitrary local fixtures, not the city or a real street.
const evict=new Function('npcs','viewer','camera','neutralSoloScope','detailAllowed','battery','keep','stableActorHash','neutralCivilianPose',src.slice(start,end));
const camera=new T.PerspectiveCamera(58,.46,.1,150);
camera.position.set(0,1.6,0);camera.lookAt(0,1.6,10);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
const frustum=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
const fixture=(opts={})=>{
 const id=ids[16],reserve=new NeutralDetailReservation(),profile=reserve.selectProfile(true,3);
 reserve.markOriginal(id);
 const root=new T.Group();root.position.set(opts.x??0,0,opts.z??-25);
 const a={placed:opts.placed??true,neutralDetail:opts.neutralDetail,role:opts.role??'civilian',asset:opts.asset??'tirana-citizen-0',root};
 const actors=new Map([[id,a]]),removed=[],sources=new Map(opts.ready===false?[]:[[profile.asset.url,{}]]);
 const context={autoPrimaryRetiring:!!opts.retiring,neutralDetailReservation:reserve,neutralReservations:[reserve],neutralPairBudget:true,neutralDetailOwner:new Map(),sources,bounds:new T.Sphere(new T.Vector3(),2.4),frustum,actors,
  remove(id){removed.push(id);actors.delete(id)}};
 const current=npc(id,opts.npc??{}),initialRoot=root.position.clone(),keep=new Set(opts.keep?[id]:[]);
 evict.call(context,opts.npcMissing?[]:[current],{x:0,z:0},opts.noCamera?null:camera,opts.scope!==false,opts.manual!==false||opts.autoAdmitted===true,!!opts.battery,keep,stableActorHash,neutralCivilianPose);
 assert.deepEqual(removed,opts.keep?[]:[id]);
 assert.ok(root.position.equals(initialRoot));
 return reserve.choose(current,baseAsset,true,true,stableActorHash(id));
};
test('actual host removal: only natural offscreen neutral cull may reopen the original identity',()=>{
 for(const [name,opts,expected] of [
  ['offscreen ordinary naturally evicted',{},true],['visible eviction',{z:25},false],
  ['near behind',{z:-3},false],['not evicted',{keep:true},false],['source not ready',{ready:false},false],
  ['battery',{battery:true},false],['automatic quality without admission',{manual:false},false],['admitted automatic ordinary offscreen',{manual:false,autoAdmitted:true},true],['retiring automatic profile',{manual:false,autoAdmitted:true,retiring:true},false],
  ['outside solo',{scope:false},false],['camera absent',{noCamera:true},false],
  ['unmounted actor',{placed:false},false],['already detailed',{neutralDetail:{}},false],
  ['non-neutral role',{role:'dealer',npc:{kind:'dealer'}},false],
  ['different base',{asset:'athlete-male'},false],['missing neutral NPC',{npcMissing:true},false],
  ['non-neutral motion',{npc:{motion:'run'}},false],['non-neutral kind',{npc:{kind:'dealer'}},false],['inactive',{npc:{health:0}},false]
 ])assert.equal(fixture(opts),expected,name);
});
