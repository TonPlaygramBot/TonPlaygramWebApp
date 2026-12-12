import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createPatrolCast } from '../webapp/src/games/tiranastreets-november/revolucion/patrolCast.ts';
import { createArcadePose } from '../webapp/src/games/tiranastreets-november/revolucion/arcadePose.ts';
import { createFoot } from '../webapp/src/games/tiranastreets-november/revolucion/patrolFoot.mjs';

async function actor(unit) {
  const file = unit === 'shqiponjat' ? 'shqiponja' : 'fnsh';
  const url = '../webapp/public/assets/tirana-streets/albanian-forces/glb/'+file+'_officer.glb';
  const bytes = await readFile(new URL(url,import.meta.url));
  const loader = new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
  const {scene,animations} = await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length),'');
  const group = new T.Group();
  group.add(scene);
  scene.rotation.y = Math.PI;
  const layer = createArcadePose(group,scene,'police'), mixer = new T.AnimationMixer(scene);
  const walk = mixer.clipAction(animations.find(c=>/walk/i.test(c.name))).play();
  const read = name=>group.worldToLocal(scene.getObjectByName(name).getWorldPosition(new T.Vector3()));
  return {group,unit,read,arcade:layer.arcade,animate(dt,stride){
    layer.restore();
    walk.setEffectiveWeight(stride);
    mixer.update(dt);
  }};
}

test('the street crew shares two rigs across arrivals, folds through the door, runs and returns',async()=>{
  const crew = createFoot(), car = {kind:'hatch',phase:'approach'};
  const s = {tour:{walking:true,traffic:{crew,car}}};
  const actors = await Promise.all(crew.map(a=>actor(a.unit)));
  let allocated = 0;
  const cast = createPatrolCast({officer(id,unit){
    allocated++;
    assert.equal(actors[id-100].unit,unit);
    return actors[id-100];
  }});
  const district = new T.Group();
  district.position.set(-64,2,301);
  district.rotation.y = 1.12;
  district.add(cast.group);
  const tick = (dt=1/60,calm=false)=>cast.update(s,dt,calm);
  tick();
  assert.equal(allocated,0);
  assert.equal(cast.group.visible,false);
  car.phase='exit';
  for (const a of crew) Object.assign(a,{visible:true,exit:.05,x:a.side*2,y:.3,z:-8,yaw:a.side*1.2});
  tick();
  const seated = actors.map(a=>a.read('head').y);
  for (const a of crew) a.exit=.56;
  tick();
  for (const [i,a] of actors.entries()) {
    const sign = crew[i].side;
    assert.ok((a.read('footL').y-a.read('footR').y)*sign>.07,'outside boot lands first');
    assert.deepEqual(a.group.position.toArray(),[sign*2,.3,-8]);
    assert.equal(a.group.rotation.y,sign*1.2);
  }
  for (const a of crew) a.exit=1;
  tick();
  for (const [i,a] of actors.entries()) assert.ok(a.read('head').y>seated[i]+.3);
  car.phase='pursuit';
  for (const a of crew) a.vz=-5.55;
  const steps = [[],[]];
  for (let n=0;n<44;n++) {
    tick();
    for (const [i,a] of actors.entries()) steps[i].push(a.read('footL').y-a.read('footR').y);
  }
  for (const cycle of steps) assert.ok(Math.min(...cycle)<-.19 && Math.max(...cycle)>.19);
  const foot = actors[0].read('footL');
  for (let n=0;n<5;n++) tick(0);
  assert.ok(foot.distanceTo(actors[0].read('footL'))<1e-6,'a paused pose must not accumulate');
  const hip = actors[0].read('root').y;
  tick(0,true);
  assert.ok(actors[0].read('root').y>hip+.06,'reduced motion omits the additional stride bounce');
  for (const a of crew) a.vz=0;
  for (let n=0;n<22;n++) tick();
  crew[0].duel.reach=1;
  tick();
  assert.ok(actors[0].read('wristR').z<actors[1].read('wristR').z-.2);
  car.phase='return';
  crew[0].duel.reach=0;
  for (const a of crew) a.exit=.05;
  tick();
  assert.ok(Math.abs(actors[0].read('head').y-seated[0])<.01);
  car.phase='depart';
  tick();
  assert.equal(cast.group.visible,false);
  s.tour.traffic.car={kind:'van',phase:'exit'};
  tick();
  assert.ok(actors[0].read('head').y>seated[0]+.1,'van seats are higher');
  assert.equal(allocated,2);
  s.tour.walking=false;
  tick();
  assert.equal(cast.group.visible,false);
  const shadow = cast.group.children.find(c=>c.isInstancedMesh);
  let released=0,badRelease=0;
  for (const owner of [shadow,shadow.geometry,shadow.material]) owner.addEventListener('dispose',()=>released++);
  for (const a of actors) a.group.traverse(c=>c.geometry?.addEventListener('dispose',()=>badRelease++));
  cast.dispose();
  cast.dispose();
  assert.equal(released,3);
  assert.equal(badRelease,0,'GLB resources remain owned by the police pool');
  assert.equal(district.children.length,0);
});

test('walking crew share the pressure response, freeze on pause and return cleanly after a car change',async()=>{
  const crew=createFoot();
  const traffic={crew,car:{kind:'van',phase:'pursuit'}};
  const s={elapsed:1,tour:{walking:true,traffic}};
  const actors=await Promise.all(crew.map(a=>actor(a.unit)));
  const cast=createPatrolCast({officer:id=>actors[id-100]});
  for (const a of crew) Object.assign(a,{visible:true,exit:1,x:a.side*2,y:.3,z:-8,yaw:a.side*1.2});
  cast.update(s,1/60,false);
  const normal=actors.map(a=>a.read('wristR'));
  const feet=actors.map(a=>a.read('footL'));
  for (const a of crew) a.duel.withdraw=2.4;
  for (let n=0;n<20;n++) cast.update(s,1/60,false);
  const paused=actors.map(a=>a.read('wristR'));
  cast.update(s,0,false);
  for (const [i,a] of actors.entries()) {
    assert.ok(paused[i].y>normal[i].y+.16);
    assert.ok(paused[i].distanceTo(a.read('wristR'))<1e-6);
    assert.ok(feet[i].distanceTo(a.read('footL'))<.02);
  }
  traffic.car={kind:'hatch',phase:'pursuit'};
  for (const a of crew) a.duel.withdraw=0;
  cast.update(s,0,false);
  for (const [i,a] of actors.entries()) assert.ok(normal[i].distanceTo(a.read('wristR'))<1e-6);
  cast.dispose();
});
