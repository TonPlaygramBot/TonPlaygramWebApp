import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {humanoidBones} from './humanoidRig.mjs';
import {mapTuriHandAnatomy} from './humanoidHands.mjs';
import {TuriVaultPresentation,vaultPresentationWeight} from './turiVaultPresentation.mjs';
import {StreetSimulation} from './StreetSimulation.mjs';
import {StreetWorld} from './spatialCore.mjs';
import {createState,FREE_ROAM} from '../shared/engine.mjs';

function fixture() {
 const state=createState([{id:'local',name:'Turi'}],FREE_ROAM.id,'royale-local-3d');
 const {x,z}=state.players.local;
 const fixtureWall={id:'vault-fixture',h:.69,baseY:0,p:[[x-2,z-.93],[x+2,z-.93],[x+2,z-.68],[x-2,z-.68]]};
 const sim=new StreetSimulation(state,new StreetWorld([fixtureWall],false,'royale-local-3d'),{civicWalk:false});
 sim.body.yaw=sim.intent.yaw=0;
 return sim;
}

test('local Royale exposes a contextual vault only on an eligible approach; the existing motor lands',()=>{
 const sim=fixture(),{x,z}=sim.player;
 const get=()=>sim.resolve().find(a=>a.id==='vault'&&a.visible);
 assert.equal(get().enabled,true);
 sim.body.grounded=false;
 assert.equal(get().enabled,false);
 assert.equal(sim.execute('vault'),false);
 sim.body.grounded=true;
 assert.equal(sim.execute('vault'),true);
 assert.equal(sim.body.action.kind,'vault');
 assert.equal(sim.body.action.duration,.5);
 assert.equal(get().enabled,false);
 for(let i=0;i<66;i++)sim.step(1/120);
 assert.ok(sim.body.grounded&&sim.body.action===null);
 assert.ok(Math.abs(sim.player.x-x)<1e-9&&Math.abs(sim.player.z-(z-1.85))<1e-9);
 assert.equal(get(),undefined);
});

test('the source pose fades in and out only within the accepted vault action',()=>{
 const sim=fixture();
 assert.equal(sim.execute('vault'),true);
 const a=sim.body.action;
 for(const [action,time] of [[null,.25],[{...a,kind:'jump'},.25],[a,-1],[a,0],[a,.5],[a,1]])assert.equal(vaultPresentationWeight(action,time),0);
 assert.ok(vaultPresentationWeight(a,.25)>vaultPresentationWeight(a,.02));
 assert.ok(vaultPresentationWeight(a,.25)>vaultPresentationWeight(a,.48));
});

test('original Turi uses four limbs hands-free or two legs with occupied hands; no movement or scale leaks',async()=>{
 globalThis.self??=globalThis;
 globalThis.createImageBitmap??=async()=>({width:1,height:1,close(){}});
 const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
 const sim=fixture();
 assert.equal(sim.execute('vault'),true);
 for(const handsFree of [true,false]){
  const {scene}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  scene.position.set(25,1.55,-12);scene.rotation.y=1.2;scene.updateMatrixWorld(true);
  const bones=mapTuriHandAnatomy(humanoidBones(scene));
  const pose=new TuriVaultPresentation(scene,bones);
  const endpoints=['lefthand','righthand','leftfoot','rightfoot'].map(k=>bones.get(k));
  const local=endpoints.map(o=>o.position.clone());
  const initial=endpoints.map(o=>o.getWorldPosition(new Vector3()));
  const pos=scene.position.clone(),q=scene.quaternion.clone();
  assert.equal(pose.update(sim.body.action,.25,handsFree),true);
  assert.ok(scene.position.equals(pos)&&scene.quaternion.equals(q));
  assert.ok(endpoints.every((o,i)=>o.position.equals(local[i])));
  const motion=endpoints.map((o,i)=>o.getWorldPosition(new Vector3()).distanceTo(initial[i]));
  if(handsFree)assert.ok(motion.every(d=>d>.055));
  else assert.ok(motion.slice(0,2).every(d=>d<1e-8)&&motion.slice(2).every(d=>d>.055));
  assert.ok([...bones.values()].every(b=>b.quaternion.toArray().every(Number.isFinite)));
 }
});
