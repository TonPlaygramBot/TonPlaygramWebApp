import { test } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';

const { outputFiles } = await build({stdin:{contents:`
  export { bindTuriAthlete, poseAthlete } from './tennis/athlete';
  export * from './tennis/engine';
  export * as T from 'three';
  export { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
`,resolveDir:new URL('../webapp/src/games/',import.meta.url).pathname},bundle:true,write:false,platform:'node',format:'esm'});
const {T,GLTFLoader,bindTuriAthlete,poseAthlete,createMatch,setInput,advance,neutralInput,side}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
const bytes=readFileSync(new URL('../webapp/public/assets/tirana-streets/players/turi.glb',import.meta.url));
const point=()=>new T.Vector3();
// Use the tracked original skinned mesh, including its exact vertex weights\n// and bind matrices. Texture decoding is unnecessary for physical contact.
async function fixture(seat){
  const loader=new GLTFLoader();
  loader.register(()=>({name:'TEST_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const model=(await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  const rig=bindTuriAthlete(model), root=new T.Group(), racket=new T.Group();
  const state=createMatch({ai:false});
  if(seat===1){const players=state.players.map(p=>({...p}));for(let n=0;n<2;n++){const p=players[1-n];Object.assign(state.players[n],p,{x:-p.x,z:-p.z,targetX:-p.targetX,targetZ:-p.targetZ});}Object.assign(state.ball,{x:-state.ball.x,z:-state.ball.z,last:1});state.score.server=1;}
  root.add(model,racket);root.position.set(state.players[seat].x,0,state.players[seat].z);root.rotation.y=seat===0?Math.PI:0;root.updateMatrixWorld(true);
  assert.ok(rig.boots);const profiles=rig.boots;
  const samples={l:[],r:[]}, p=point();
  const l=rig.bones.get('foot_l').getWorldPosition(point()),r=rig.bones.get('foot_r').getWorldPosition(point());
  // Independently check all lower skin vertices (5,000+) each frame. The\n  // runtime calibration is not used to choose this proof's samples.
  model.traverse(mesh=>{if(!mesh.isSkinnedMesh)return;for(let i=0;i<mesh.geometry.attributes.position.count;i++){mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld);if(p.y<.19){const k=Math.abs(p.x-l.x)<Math.abs(p.x-r.x)?'l':'r';samples[k].push([mesh,i]);}}});
  assert.ok(samples.l.length>2000&&samples.r.length>2000);
  function measure(profile,stride=0,across=0,ahead=0){
    const saved=structuredClone(state);rig.boots=profile;
    poseAthlete(rig,root,racket,state,seat,stride,across,ahead);root.updateMatrixWorld(true);
    assert.deepEqual(state,saved,'visual pose must not mutate engine state');
    const soles=Object.fromEntries(Object.entries(samples).map(([k,verts])=>[k,Math.min(...verts.map(([mesh,i])=>mesh.getVertexPosition(i,p).applyMatrix4(mesh.matrixWorld).y))]));
    const feet=Object.fromEntries(['l','r'].map(k=>[k,root.worldToLocal(rig.bones.get('foot_'+k).getWorldPosition(point()))]));
    return {soles,feet,root:root.position.clone(),racket:racket.position.clone(),rotation:racket.quaternion.clone(),wrist:rig.bones.get('hand_r').getWorldPosition(point()),palm:rig.servePalm?.center.clone()};
  }
  function compare(stride=0,across=0,ahead=0){const before=measure(undefined,stride,across,ahead),after=measure(profiles,stride,across,ahead);assert.ok(before.root.distanceTo(after.root)<1e-8);assert.ok(before.racket.distanceTo(after.racket)<1e-8);assert.ok(before.rotation.angleTo(after.rotation)<1e-7);assert.ok(before.wrist.distanceTo(after.wrist)<1e-8);if(before.palm)assert.ok(before.palm.distanceTo(after.palm)<1e-8);return {before,after};}
  return {state,root,rig,compare};
}
const planted = y=>assert.ok(y>=.008&&y<=.021,'boot within original court/surround surface band: '+y);
for(const seat of [0,1])test('Turi seat '+seat+' planted original boots, keeps wrist contact and real service leap',async()=>{
  const {state,compare}=await fixture(seat);
  const idle=compare(); for(const k of ['l','r']){assert.ok(idle.before.soles[k]<-.025);planted(idle.after.soles[k]);assert.ok(Math.hypot(idle.before.feet[k].x-idle.after.feet[k].x,idle.before.feet[k].z-idle.after.feet[k].z)<.002);}
  setInput(state,seat,{...neutralInput(),swing:1,power:.7,aim:.2});
  for(let i=0;i<35;i++){advance(state,.02);const {before,after}=compare();const age=state.time;if(age<=.44)for(const k of ['l','r'])planted(after.soles[k]);if(age>=.56&&age<=.64)for(const k of ['l','r']){assert.ok(after.soles[k]>.25);assert.ok(Math.abs(after.soles[k]-before.soles[k])<.01,'preserve existing intentional service leap');}}
  state.phase='rally';state.time=2;state.phaseAt=1;state.players[seat].swingAt=-100;state.ball.last=1-seat;
  for(const [across,ahead] of [[2,0],[-2,0],[0,3],[0,-3],[1,2]])for(let i=0;i<12;i++){
    const stride=i*Math.PI/6,{after}=compare(stride,across,ahead);
    const support=Math.cos(stride)>0?'r':'l';planted(after.soles[support]);
    assert.ok(Math.min(after.soles.l,after.soles.r)>=.007,'no supporting foot penetration');
  }
});

for(const seat of [0,1])test('Turi seat '+seat+' preserves contact reach, split step and airborne high return',async()=>{
  const {state,root,compare}=await fixture(seat);
  const sign=side(seat);state.phase='rally';state.phaseAt=1;
  // The established racket IK can move the body for wide/low shots. Keep
  // the sole in contact without moving the body or changing strike geometry.
  for(const [dx,y,dz] of [[.7,1.15,-1.66],[1.68,1.03,-.75],[-1.39,.64,-.87],[.44,.31,-1.14],[0,2.7,-.5]]){
    state.time+=1;state.players[seat].swingAt=state.time;
    Object.assign(state.ball,{x:root.position.x+dx*sign,y,z:root.position.z+dz*sign,last:seat,bounces:0,serve:false,spin:0,vx:0,vy:0,vz:0});
    const {before,after}=compare();
    if(y<2)for(const k of ['l','r'])planted(after.soles[k]);
    else for(const k of ['l','r'])assert.ok(Math.abs(after.soles[k]-before.soles[k])<.015,'retain existing airborne extreme reach');
  }
  state.players[seat].swingAt=-100;state.ball.last=1-seat;state.phaseAt=state.time-.14;
  const {after}=compare();for(const k of ['l','r'])assert.ok(after.soles[k]>.025,'intentional split-step still lifts both soles');
});
