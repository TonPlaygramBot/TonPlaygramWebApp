import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import {clone} from 'three/examples/jsm/utils/SkeletonUtils.js';
import {buildCartoonHuman,cartoonHumanProfile} from './cartoonHuman.mjs';
import {inspectHumanoidRig,HumanoidLegPose,headBoneIndices,humanoidBones} from './humanoidRig.mjs';

const roster=['royale-adrian','royale-maya','royale-operator','royale-tactical','royale-polish'];
test('the five Royale archetypes have distinct procedural cloth and silhouette',()=>{
  assert.equal(new Set(roster.map(id=>cartoonHumanProfile(id).top)).size,roster.length);
  assert.equal(new Set(roster.map(id=>cartoonHumanProfile(id).style)).size,roster.length);
  const normal=cartoonHumanProfile('local-player','civilian',true);
  for(const outfit of ['navy','olive','stone','royale-ember']){
    const alternate=cartoonHumanProfile('local-player','civilian',true,outfit);
    assert.notEqual(alternate.top,normal.top);
    assert.equal(alternate.skin,normal.skin);
    assert.equal(alternate.hair,normal.hair);
  }
});
test('cartoon avatars use one textureless animated skin and stable gameplay scale',()=>{
  for(const [i,id] of ['turi',...roster].entries()){
    const root=buildCartoonHuman(id,'civilian',i===0);
    const check=inspectHumanoidRig(root);
    assert.ok(check.valid);
    assert.equal(check.skinCount,1);
    const body=root.getObjectByName('procedural-cartoon-skin');
    assert.ok(body.geometry.index.count/3<2000);
    assert.equal(body.material.map,null);
    assert.equal(body.material.vertexColors,true);
    const bounds=new T.Box3().setFromObject(root);
    assert.ok(bounds.min.y>-.03&&bounds.min.y<.025);
    assert.ok(bounds.max.y>1.74&&bounds.max.y<1.83);
    const head=headBoneIndices(body.skeleton),skinIndex=body.geometry.getAttribute('skinIndex');
    let hasHead=false,hasBody=false;
    for(let v=0;v<skinIndex.count;v++){if(head.has(skinIndex.getX(v)))hasHead=true;else hasBody=true;}
    assert.ok(hasHead&&hasBody);
    const duplicate=clone(root),bones=humanoidBones(duplicate);
    const gait=new HumanoidLegPose(duplicate,bones);
    const before=bones.get('leftfoot').getWorldPosition(new T.Vector3());
    gait.update(1.2,4);
    assert.ok(bones.get('leftfoot').getWorldPosition(new T.Vector3()).distanceTo(before)>.04);
    assert.ok(check.bones.get('leftfoot').getWorldPosition(new T.Vector3()).distanceTo(before)<1e-6);
    duplicate.getObjectByName('procedural-cartoon-skin').skeleton.dispose();
    body.skeleton.dispose();body.geometry.dispose();body.material.dispose();
  }
});
