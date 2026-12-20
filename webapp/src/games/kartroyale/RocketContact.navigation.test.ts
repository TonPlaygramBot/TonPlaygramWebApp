// @vitest-environment node
import {test} from 'vitest';
import assert from 'node:assert/strict';
import {Color, Group, InstancedMesh, Matrix4, Vector3} from 'three';
import {RaceItemEffects} from './RaceItemEffects';
import {equipRush, stepRush} from './rocketRush.mjs';
import type {Racer, Track} from './simulation.mjs';

const track={length:400,points:[{x:0,z:0},{x:0,z:100},{x:100,z:100},{x:100,z:0}]} as Track;
const hit={id:3,at:1,x:2,y:.65,z:7,yaw:Math.PI/2};
const kart=(id='racer')=>({id,x:12,z:7,yaw:0,groundY:0,itemShield:0} as Racer);
function layer(effects:RaceItemEffects,name:string){
  const mesh=effects.group.getObjectByName(name);
  assert.ok(mesh instanceof InstancedMesh);
  return mesh;
}
function matrix(mesh:InstancedMesh,index=0){
  const pose=new Matrix4();
  mesh.getMatrixAt(index,pose);
  return pose;
}
function colour(mesh:InstancedMesh){
  const value=new Color();
  mesh.getColorAt(0,value);
  return value;
}

test('counter ripples originate at contact and sparks rebound against the incoming direction',()=>{
  const scene=new RaceItemEffects();
  const me=kart();
  me.itemDeflect=hit;
  const initial=structuredClone(me);
  const wave=layer(scene,'Race contact waves'),sparks=layer(scene,'Rocket contact sparks');
  scene.update([me],me,track,1.055);
  assert.equal(wave.count,2);
  assert.ok(colour(wave).g>colour(wave).r*2);
  const origin=new Vector3(hit.x,hit.y,hit.z);
  const first=matrix(wave);
  assert.ok(new Vector3().setFromMatrixPosition(first).distanceTo(origin)<1e-5);
  assert.ok(Math.abs(new Vector3(0,0,1).transformDirection(matrix(wave,1)).x)>.999);
  assert.ok(sparks.count>6);
  for(let i=0;i<sparks.count;i++){
    const pose=matrix(sparks,i);
    assert.ok(new Vector3().setFromMatrixPosition(pose).x<hit.x);
    assert.ok(new Vector3(0,0,1).transformDirection(pose).x<0);
  }
  const frozen=matrix(sparks);
  scene.update([me],me,track,1.055);
  assert.deepEqual(matrix(sparks),frozen);
  assert.deepEqual(me,initial);
  me.x+=5;
  scene.update([me],me,track,1.17);
  assert.ok(new Vector3().setFromMatrixPosition(matrix(wave)).distanceTo(origin)<1e-5);
  assert.ok(new Vector3().setFromMatrixScale(matrix(wave)).x>new Vector3().setFromMatrixScale(first).x);
  scene.update([me],me,track,1.5);
  assert.equal(wave.count,0);
  assert.equal(sparks.count,0);
  scene.dispose();
});

test('a late render uses the stored contact even after a second kart event and never plays the blast twice',()=>{
  const detonations:Vector3[]=[];
  const scene=new RaceItemEffects(()=>({
    spawn(p){detonations.push(new Vector3(p.x,p.y,p.z));},update(){},reset(){},dispose(){}
  }));
  const me=kart();
  Object.assign(me,{itemImpact:hit,itemEventKind:'pickup',hitFlash:0});
  scene.update([me],me,track,1.18);
  scene.update([me],me,track,1.19);
  assert.deepEqual(detonations,[new Vector3(hit.x,hit.y,hit.z)]);
  const wave=layer(scene,'Race contact waves');
  assert.equal(wave.count,1);
  assert.ok(colour(wave).r>colour(wave).g);
  scene.update([me],me,track,1.2,true);
  assert.equal(layer(scene,'Rocket contact sparks').count,0);
  assert.equal(layer(scene,'Race impact flash').count,0);
  assert.equal(wave.count,1);
  scene.update([me],me,track,1.22);
  assert.equal(detonations.length,1);
  scene.update([me],me,track,0);
  assert.equal(wave.count,0);
  scene.update([me],me,track,1);
  assert.equal(detonations.length,2);
  scene.dispose();
});

test('Rush only shows live equipment, and its shield distinguishes timed and ordinary blocks',()=>{
  const scene=new RaceItemEffects();
  const me=kart();
  me.tireHazard={x:1,z:1,y:0,index:0,expiresAt:10};
  scene.update([me],me,track,0);
  const names=['Race pickup boxes','Race pickup rings','Tire trap arcade markers'];
  for(const name of names)assert.ok(layer(scene,name).count>0);
  equipRush([me]);
  me.input={shield:true} as Racer['input'];
  stepRush([me],1/60);
  scene.update([me],me,track,.02);
  for(const name of names)assert.equal(layer(scene,name).count,0);
  const shield=layer(scene,'Race item shields');
  assert.equal(shield.count,1);
  const timed=colour(shield);
  for(let i=0;i<27;i++)stepRush([me],1/60);
  scene.update([me],me,track,.47);
  assert.equal(shield.count,1);
  assert.ok(colour(shield).g<timed.g);
  scene.dispose();
});

test('two simultaneous contacts per kart fit the fixed pool and disposal releases all layers',()=>{
  const scene=new RaceItemEffects(),world=new Group();
  world.add(scene.group);
  const field=Array.from({length:12},(_,i)=>({...kart(String(i)),itemImpact:hit,itemDeflect:hit}));
  const layers=scene.group.children.slice() as InstancedMesh[];
  let disposed=0;
  for(const layer of layers){
    assert.ok(!Array.isArray(layer.material));
    layer.geometry.addEventListener('dispose',()=>disposed++);
    layer.material.addEventListener('dispose',()=>disposed++);
    layer.addEventListener('dispose',()=>disposed++);
  }
  scene.update(field,field[0],track,1.02);
  assert.equal(layer(scene,'Race contact waves').count,field.length*3);
  assert.equal(layer(scene,'Race impact flash').count,field.length*2);
  const sparks=layer(scene,'Rocket contact sparks');
  assert.equal(sparks.count,sparks.instanceMatrix.count);
  for(const layer of layers)assert.ok(layer.instanceMatrix.array.every(Number.isFinite));
  scene.dispose();
  assert.equal(disposed,3*layers.length);
  assert.equal(world.children.length,0);
  assert.equal(scene.group.children.length,0);
});

test('Rush prepares only the firing bumper, tracks the yaw and clears the cue on cancellation',()=>{
  const scene=new RaceItemEffects(),me=kart(),other=kart('ai');
  other.ai=true;other.bodyLength=2;other.yaw=Math.PI/2;
  const field=[me,other];
  equipRush(field);
  const rush=other.rush!;
  rush.aim='rear';rush.aimTime=.24;
  scene.update(field,me,track,2);
  const cue=layer(scene,'Race impact flash');
  assert.equal(cue.count,1);
  const first=matrix(cue);
  assert.ok(new Vector3().setFromMatrixPosition(first).x<other.x-1);
  rush.aimTime=.02;
  scene.update(field,me,track,2.22);
  assert.ok(new Vector3().setFromMatrixScale(matrix(cue)).x>new Vector3().setFromMatrixScale(first).x);
  other.yaw=0; rush.aim='front';
  scene.update(field,me,track,2.24,true);
  assert.ok(new Vector3().setFromMatrixPosition(matrix(cue)).z>other.z+1);
  rush.aim='';
  scene.update(field,me,track,2.25);
  assert.equal(cue.count,0);
  scene.dispose();
});
