import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from '../webapp/node_modules/three/examples/jsm/libs/meshopt_decoder.module.js';
import { normalizePlayableHuman, humanoidBones } from '../webapp/src/games/tiranastreets-november/street-career/humanoidRig.mjs';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { createInkArc } from '../webapp/src/games/tiranastreets-november/revolucion/inkArc.ts';
import { gripPoint, kits, novaPulses, pose } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { arcadeGrip, inkGesture, novaPulse } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeGrip.mjs';
import { pulseInterval } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

test('a single ink strip follows the paint orb, holds with the simulation, and releases its buffers',()=>{
  const p=pose(Math.PI*.37);
  const s={duel:{player:p},player:{x:8,z:-3},elapsed:1};
  const arc=createInkArc();
  arc.update(s,false);
  assert.equal(arc.group.visible,false);
  p.selected='ink';
  const initial=inkGesture(p);
  p.action={kind:'ink',...kits.ink,age:kits.ink.wind,charge:1};
  const active=inkGesture(p);
  assert.ok(active.anchor.forward>initial.anchor.forward);
  assert.ok(active.orb.forward<initial.orb.forward);
  assert.ok(active.anchor.right<active.orb.right);
  const before=structuredClone(s);
  arc.update(s,false);
  assert.equal(arc.group.visible,true);
  assert.equal(arc.group.children.length,1);
  const {geometry,material}=arc.group.children[0];
  const {position}=geometry.attributes;
  const frozen=position.array.slice();
  const expected=gripPoint(s.player,p);
  const target=new THREE.Vector3(expected.x,expected.y,expected.z);
  const near=new THREE.Vector3();
  const indices=geometry.index.array.subarray(0,geometry.drawRange.count);
  assert.ok(indices.every(i=>i<position.count));
  assert.ok(indices.some(i=>arc.group.localToWorld(near.fromBufferAttribute(position,i)).distanceTo(target)<1e-6));
  arc.update(s,false);
  assert.deepEqual(before,s);
  assert.deepEqual(frozen,position.array);
  arc.update(s,true);
  const still=position.array.slice();
  s.elapsed+=1;
  arc.update(s,true);
  assert.deepEqual(still,position.array);
  p.action.spent=true;
  p.action.age+=kits.ink.active;
  arc.update(s,false);
  assert.notDeepEqual(position.array,frozen);
  p.action=null;
  for (const key of ['reach','fall','guard']) {
    p[key]=1;
    arc.update(s,false);
    assert.equal(arc.group.visible,false);
    p[key]=0;
  }
  p.ammo.ink=0;
  arc.update(s,false);
  assert.equal(arc.group.visible,false);
  let disposed=0;
  for(const resource of [material,geometry]) resource.addEventListener('dispose',()=>disposed++);
  arc.dispose();
  assert.equal(disposed,2);
  assert.equal(arc.group.children.length,0);
});

test('chalk and flare have separate arcs, nova follows each accepted pulse, all return to carry',()=>{
  for(const kind of ['chalk','flare','nova']) {
    const action={...kits[kind],kind,age:0};
    const held=arcadeGrip({selected:kind});
    const read=age=>arcadeGrip({action:{...action,age}});
    assert.deepEqual(read(0),held);
    const arc=read(action.wind*.44);
    if(kind==='chalk') assert.ok(arc.height<held.height-.15);
    if(kind==='flare') assert.ok(arc.height>held.height+.15);
    const restored=read(action.wind+action.active+action.follow+action.recovery);
    for(const key of Object.keys(held)) assert.ok(Math.abs(restored[key]-held[key])<1e-6);
  }
  assert.equal(novaPulses,12);
  assert.equal(kits.nova.active, novaPulses*pulseInterval);
  assert.ok(kits.nova.active >= 2);
  for(let i=0;i<novaPulses;i++) {
    const action={...kits.nova,kind:'nova',age:kits.nova.wind+i*pulseInterval,pulses:i+1};
    assert.ok(novaPulse(action)<1e-8);
    const height=arcadeGrip({action}).height;
    action.age+=.045;
    assert.ok(arcadeGrip({action}).height>height+.035);
  }
});

for (const skin of ['turi.glb','turi-b-hija-c99d2b79.glb']) {
  test(skin+' keeps both palms on the ink effect and returns to walk after the new moves',async()=>{
    const bytes=await readFile(new URL('../webapp/public/assets/tirana-streets/players/'+skin,import.meta.url));
    const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    loader.register(()=>({name:'EXT_texture_webp',loadTexture:async()=>new THREE.Texture()}));
    const {scene,animations}=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
    const body=new THREE.Group(),model=normalizePlayableHuman(scene);
    model.rotation.y=Math.PI;
    body.add(model);
    body.rotation.y=-.53;
    const rig=createArcadePose(body,model,'turi');
    const bones=humanoidBones(model), mixer=new THREE.AnimationMixer(model);
    mixer.clipAction(THREE.AnimationClip.findByName(animations,'Walk')).play();
    mixer.setTime(.61);
    const wrist=side=>body.worldToLocal(bones.get(side+'hand').getWorldPosition(new THREE.Vector3()));
    const before=wrist('right');
    const gap=(side,g)=>wrist(side).distanceTo(new THREE.Vector3(g.right,g.height,-g.forward));
    for(const kind of ['ink','chalk','flare','nova']) {
      const action={kind,...kits[kind],age:kits[kind].wind,charge:1};
      const player={selected:kind,action};
      rig.arcade(player,false);
      assert.ok(gap('right',arcadeGrip(player))<.21,kind+' right palm');
      if(kind==='ink') {
        assert.ok(gap('left',inkGesture(player).anchor)<.21);
        assert.ok(wrist('left').z<wrist('right').z-.11);
      }
      for(const t of [.1,.3,.81,1]) {
        action.age=action.wind+action.active*t;
        rig.arcade(player,false);
        assert.ok(wrist('right').toArray().every(Number.isFinite));
      }
      rig.restore();
      assert.ok(wrist('right').distanceTo(before)<1e-8);
    }
    mixer.stopAllAction();
    mixer.uncacheRoot(model);
  });
}
