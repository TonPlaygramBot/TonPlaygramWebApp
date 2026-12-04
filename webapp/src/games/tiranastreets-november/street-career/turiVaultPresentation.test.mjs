import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Vector3} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {resolveTuriBodyRig} from './turiBodyRig.mjs';
import {sampleVaultLimb,TuriVaultPresentation,vaultPresentationWeight} from './turiVaultPresentation.mjs';
const action={kind:'vault',start:10,duration:.5};
test('vault blends only during the real vault action, with no pose leak on completion or cancel',()=>{
  assert.equal(vaultPresentationWeight(null,10.3),0);
  assert.equal(vaultPresentationWeight({...action,kind:'entering'},10.3),0);
  assert.equal(vaultPresentationWeight(action,9.99),0);
  assert.equal(vaultPresentationWeight(action,10),0);
  assert.ok(vaultPresentationWeight(action,10.03)<vaultPresentationWeight(action,10.27));
  assert.ok(vaultPresentationWeight(action,10.48)<vaultPresentationWeight(action,10.27));
  assert.equal(vaultPresentationWeight(action,10.5),0);
  assert.equal(vaultPresentationWeight({...action,duration:0},10.5),0);
});
test('CC0 climb maintains opposite-side hands, asymmetric stepping and bounded interpolation',()=>{
  const left=new Vector3(),right=new Vector3();
  for(let i=0;i<=200;i++){
    const time=i/200;
    assert.equal(sampleVaultLimb(time,'left',false,left),true);
    assert.equal(sampleVaultLimb(time,'right',false,right),true);
    assert.ok(left.x>0&&right.x<0&&left.length()<1&&right.length()<1);
  }
  sampleVaultLimb(.45,'left',true,left);
  sampleVaultLimb(.45,'right',true,right);
  assert.ok(left.distanceTo(right)>.35);
  assert.equal(sampleVaultLimb(NaN,'left',true,left),false);
});
test('actual Turi GLB retargets both arms and both legs, preserving root and skeleton lengths',async()=>{
  globalThis.self??=globalThis;
  globalThis.createImageBitmap??=async()=>({width:1,height:1,close(){}});
  const b=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.length),'');
  scene.position.set(25,1.55,-12);scene.rotation.y=1.2;scene.updateMatrixWorld(true);
  const bones=resolveTuriBodyRig(scene);
  const pose=new TuriVaultPresentation(scene,bones);
  const snapshot=[scene.position.clone(),scene.quaternion.clone()];
  const anchors=['lefthand','righthand','leftfoot','rightfoot'].map(key=>bones.get(key));
  const initial=anchors.map(bone=>bone.getWorldPosition(new Vector3()));
  const lengths=anchors.map(bone=>bone.position.length());
  assert.equal(pose.update(action,10.25),true);
  assert.ok(scene.position.equals(snapshot[0])&&scene.quaternion.equals(snapshot[1]));
  assert.ok(anchors.every((bone,i)=>bone.getWorldPosition(new Vector3()).distanceTo(initial[i])>.055));
  assert.deepEqual(anchors.map(bone=>bone.position.length()),lengths);
  assert.ok([...bones.values()].every(bone=>bone.quaternion.toArray().every(Number.isFinite)));
});
