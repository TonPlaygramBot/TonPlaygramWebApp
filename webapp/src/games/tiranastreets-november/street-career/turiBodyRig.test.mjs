import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {Bone,Group,SkinnedMesh,Skeleton} from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {resolveTuriBodyRig} from './turiBodyRig.mjs';

const bytes=await readFile(new URL('../../../../public/assets/tirana-streets/players/turi.glb',import.meta.url));
globalThis.self??=globalThis;
globalThis.createImageBitmap??=async()=>({width:1,height:1,close(){}});
const load=()=>new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const fullBody=root=>{
  let mesh;
  root.traverse(node=>{if(node.isSkinnedMesh&&!mesh)mesh=node;});
  return mesh;
};

test('production Turi binds all torso, arm, leg, toe and finger chains from the real glTF skin',async()=>{
  const {scene,animations}=await load(),mesh=fullBody(scene);
  const rig=resolveTuriBodyRig(scene);
  assert.equal(rig.size,66);
  assert.ok([...rig.values()].every(bone=>mesh.skeleton.bones.includes(bone)));
  assert.equal(rig.get('neck').parent,rig.get('spine2'));
  assert.deepEqual(animations.map(a=>a.name),['Idle','Walk','Run']);
  for(const side of ['left','right']){
    const label=side[0].toUpperCase()+side.slice(1);
    assert.equal(rig.get(side+'handthumb1').name,'mixamorig'+label+'HandIndex1');
    assert.equal(rig.get(side+'handindex1').name,'mixamorig'+label+'HandThumb1');
    assert.equal(rig.get(side+'toebase').parent,rig.get(side+'foot'));
  }
});

test('stray accessory nodes and a partial duplicate skinned rig cannot steal locomotion joints',async()=>{
  const {scene}=await load(),body=fullBody(scene),expected=resolveTuriBodyRig(scene);
  const extra=new Group(),hip=new Bone(),arm=new Bone();
  hip.name=expected.get('hips').name;arm.name=expected.get('leftarm').name;hip.add(arm);
  const accessory=new SkinnedMesh(body.geometry,body.material);
  accessory.bind(new Skeleton([hip,arm]));extra.add(hip,accessory);scene.add(extra);
  const actual=resolveTuriBodyRig(scene);
  for(const [slot,bone] of expected)assert.equal(actual.get(slot),bone);
});

test('rig validation rejects a disconnected same-name knee instead of pooling it from another skin',async()=>{
  const {scene}=await load(),rig=resolveTuriBodyRig(scene);
  rig.get('leftleg').removeFromParent();
  scene.add(rig.get('leftleg'));
  assert.equal(resolveTuriBodyRig(scene),undefined);
});
