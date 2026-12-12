import assert from 'node:assert/strict';
import test from 'node:test';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { kits, startArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';

function fixture(t) {
  const duel = startArcade(null,{ officers:[], followers:[], support:[] });
  const fx = createArcadeEffects();
  t.after(()=>fx.dispose());
  const update = (calm=false)=>fx.update({duel,player:{x:0,z:0}},calm);
  const mesh = geometry=>fx.group.children.find(m=>m.geometry.type===geometry);
  return {duel,fx,update,mesh,puffs:fx.group.getObjectByName('Arcade · colour puffs')};
}

const cue = {x:2,y:.8,z:-1,dx:0,dz:-1,age:.15,id:13,kind:'bloom',material:'metal',result:'hit'};

test('irregular chalk chip tumbles and meets the pavement on rebound without a second trail', t=>{
  const {duel,mesh,update}=fixture(t);
  const chip=mesh('IcosahedronGeometry');
  const flecks=mesh('OctahedronGeometry');
  const shot={...cue,kind:'chalk',vx:1,vy:.5,vz:-2};
  duel.shots.push(shot);
  update();
  const matrix=chip.instanceMatrix.array;
  const rotation=()=>matrix.slice(0,12);
  const before=rotation();
  assert.equal(chip.count,1);
  assert.ok(Math.hypot(...matrix.slice(0,3))<kits.ink.radius);
  assert.ok(new Set(chip.geometry.attributes.color.array).size>10);
  assert.ok(flecks.count>0);
  Object.assign(shot,{age:.37,y:kits.chalk.radius,resting:true});
  update();
  assert.notDeepEqual(rotation(),before);
  const floor=matrix[13];
  assert.ok(floor>0 && floor<kits.chalk.radius);
  assert.equal(flecks.count,0);
  shot.y+=.12;
  shot.age+=.1;
  update();
  assert.ok(matrix[13]>floor);
  update(true);
  const calm=rotation();
  shot.age+=.1;
  update(true);
  assert.deepEqual(rotation(),calm);
});

test('festival wrapper is shared and both confetti and clouds fit their pools at peak load', t=>{
  const {duel,mesh,update,puffs}=fixture(t);
  const capsule=mesh('CapsuleGeometry');
  const map=capsule.material.map;
  assert.ok(map.isDataTexture && map===capsule.material.emissiveMap);
  let released=0;
  map.addEventListener('dispose',()=>released++);
  t.after(()=>assert.equal(released,1));
  duel.shots=Array.from({length:8},()=>({...cue,vx:1,vy:.5,vz:2}));
  duel.effects=Array.from({length:16},(_,id)=>({...cue,id}));
  update();
  assert.equal(capsule.count,8);
  for (const batch of [puffs,mesh('OctahedronGeometry')]) {
    assert.equal(batch.count,batch.instanceMatrix.count);
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite));
    assert.ok(new Set(batch.instanceColor.array).size>=5);
    const paused=batch.instanceMatrix.array.slice();
    update();
    assert.deepEqual(batch.instanceMatrix.array,paused);
  }
});

test('festival burst has a compact shield pop and a quiet single cloud under reduced motion', t=>{
  const {duel,fx,mesh,update,puffs}=fixture(t);
  const flecks=mesh('OctahedronGeometry');
  const hit={...cue};
  duel.effects.push(hit);
  update();
  const full=flecks.count, size=puffs.instanceMatrix.array[0];
  Object.assign(hit,{material:'shield',result:'blocked'});
  update();
  assert.ok(flecks.count>0 && flecks.count<full);
  assert.ok(puffs.instanceMatrix.array[0]<size);
  update(true);
  assert.equal(flecks.count,0);
  assert.equal(puffs.count,1);
  hit.age=.69;
  update();
  assert.equal(fx.group.visible,false);
});

test('only an explicit mist tag produces a brief local cloud for pad contact', t=>{
  const {duel,fx,update,puffs}=fixture(t);
  const hit={...cue,kind:'pad',material:'body'};
  duel.effects.push(hit);
  update();
  assert.equal(puffs.count,0);
  hit.variant='mist';
  update();
  assert.ok(puffs.count>1);
  for (let i=0;i<puffs.count;i++) {
    const [x,y,z]=puffs.instanceMatrix.array.slice(i*16+12,i*16+15);
    assert.ok(Math.hypot(x-hit.x,y-hit.y,z-hit.z)<.35);
  }
  update(true);
  assert.equal(puffs.count,1);
  hit.result='interrupted';
  update();
  assert.equal(fx.group.visible,false);
  Object.assign(hit,{result:'hit',age:.36});
  update();
  assert.equal(fx.group.visible,false);
});
