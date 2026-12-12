import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {createArcadePose} from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import {kits} from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import {startContact, resistRepeat} from '../webapp/src/games/tiranastreets-november/revolucion/contact.mjs';

for (const unit of ['fnsh','shqiponja']) test(unit+' blends NPC gestures in its own coordinate frame',async()=>{
  const path = '../webapp/public/assets/tirana-streets/albanian-forces/glb/'+unit+'_officer.glb';
  const bytes = await readFile(new URL(path,import.meta.url));
  const loader = new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const {scene} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const parent = new T.Group(), actor = new T.Group();
  parent.rotation.y = 1.27;
  parent.position.set(-52,.6,343);
  actor.rotation.y = -.77;
  parent.add(actor);
  actor.add(scene);
  scene.rotation.y = Math.PI;
  const panel = unit==='fnsh' ? new T.Group() : undefined;
  if (panel) {actor.add(panel);panel.position.set(0,.97,-.34);}
  parent.updateMatrixWorld(true);
  const rig = createArcadePose(actor,scene,'police',panel);
  const read = name=>actor.worldToLocal(scene.getObjectByName(name).getWorldPosition(new T.Vector3()));
  const base = ['wristR','footR','head','finger3-2R'].map(read);
  const tag = (variant,calm=false)=>{
    const action = {kind:'pad',variant,...kits.pad,age:kits.pad.wind+kits.pad.active*.5};
    rig.arcade({action},calm);
    return read('wristR');
  };
  const press = tag('press'), jab = tag('jab'), mist = tag('mist');
  assert.ok(press.distanceTo(jab)>.08);
  assert.ok(mist.distanceTo(jab)>.09);
  assert.ok(mist.distanceTo(tag('mist'))<1e-8);
  tag('feint');
  assert.ok(read('footR').y>base[1].y+.18);
  tag('feint',true);
  assert.ok(read('footR').distanceTo(base[1])<1e-8);
  const contact = startContact(0,{z:-4});
  Object.assign(contact,{ownerId:3,risk:.26});
  rig.arcade({},false,contact,1);
  assert.ok(read('wristR').distanceTo(base[0])<1e-8,'unrelated officer stays at rest');
  rig.arcade({},false,contact,3);
  assert.ok(read('wristR').y>base[0].y+.24);
  rig.arcade({reach:1},false,contact,3);
  const held = read('wristR');
  Object.assign(contact,{resistance:.81,pressAge:resistRepeat*.5});
  rig.arcade({reach:1},false,contact,3);
  assert.ok(read('wristR').distanceTo(held)>.08);
  Object.assign(contact,{ownerId:-1,releasedId:3,respite:.84,risk:0,resistance:0});
  rig.arcade({},false,contact,3);
  assert.ok(read('wristR').z>held.z+.13);
  contact.respite=.14;
  rig.arcade({},false,contact,3);
  for (const [i,name] of ['wristR','footR','head','finger3-2R'].entries()) {
    assert.ok(read(name).distanceTo(base[i])<1e-8,'release restores '+name);
  }
  if(panel) assert.deepEqual(panel.position.toArray(),[0,.97,-.34]);
});
