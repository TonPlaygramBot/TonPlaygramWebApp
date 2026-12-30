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

test('paint tin is shared and both droplets and splashes fit their pools at peak load', t=>{
  const {duel,mesh,update,puffs}=fixture(t);
  const can=mesh('LatheGeometry');
  const map=can.material.map;
  assert.ok(map.isDataTexture && map.generateMipmaps);
  assert.equal(can.name,'Kanaçe boje');
  const profile=can.geometry.parameters.points;
  assert.ok(profile[0].x===0 && profile.at(-1).x===0);
  assert.ok(profile[4].x>profile[7].x && profile.at(-2).y<profile.at(-5).y);
  let released=0;
  map.addEventListener('dispose',()=>released++);
  t.after(()=>assert.equal(released,1));
  duel.shots=Array.from({length:8},()=>({...cue,vx:1,vy:.5,vz:2}));
  duel.effects=Array.from({length:16},(_,id)=>({...cue,id}));
  update();
  assert.equal(can.count,8);
  for (const batch of [puffs,mesh('OctahedronGeometry')]) {
    assert.equal(batch.count,batch.instanceMatrix.count);
    assert.ok(batch.instanceMatrix.array.every(Number.isFinite));
    assert.ok(new Set(batch.instanceColor.array).size>=5);
    const paused=batch.instanceMatrix.array.slice();
    update();
    assert.deepEqual(batch.instanceMatrix.array,paused);
  }
});

test('stone blur stops at the launch point and only the street shadow follows a rebound',t=>{
  const {duel,puffs,mesh,update}=fixture(t);
  const shot={...cue,kind:'chalk',age:.013,life:2,vx:11,vy:2,vz:-7,gravity:6};
  duel.shots.push(shot);
  const initial={...shot};
  update();
  assert.deepEqual(shot,initial);
  const m=puffs.instanceMatrix.array;
  assert.equal(puffs.count,2);
  assert.equal(m[8],2);
  assert.equal(m[24],1);
  assert.ok(Math.abs(m[16]-(shot.x-shot.vx*shot.age))<1e-5);
  assert.ok(Math.abs(m[17]-(shot.y-shot.vy*shot.age-.5*shot.gravity*shot.age**2))<1e-5);
  assert.ok(Math.abs(m[18]-(shot.z-shot.vz*shot.age))<1e-5);
  const opacity=m[10], shadowY=m[13];
  Object.assign(shot,{age:.28,y:kits.chalk.radius,resting:true});
  update();
  assert.equal(puffs.count,1);
  assert.equal(m[13],shadowY);
  assert.ok(m[10]>opacity);
  assert.equal(mesh('OctahedronGeometry').count,0);
  update(true);
  assert.equal(puffs.count,0);
  shot.age=shot.life;
  update();
  assert.equal(mesh('IcosahedronGeometry').count,0);
  assert.equal(puffs.count,0);
});

test('street grit settles after a short skip and dry dust drifts with the incoming stone',t=>{
  const {duel,mesh,puffs,update}=fixture(t);
  const hit={...cue,kind:'chalk',y:kits.chalk.radius,material:'asphalt',age:.08};
  duel.effects.push(hit);
  update();
  const bits=mesh('OctahedronGeometry');
  const m=bits.instanceMatrix.array;
  const first=m[13];
  const downwind=puffs.instanceMatrix.array[14];
  hit.dz=1;
  update();
  assert.ok(puffs.instanceMatrix.array[14]>downwind);
  hit.age=.192;
  update();
  const landed=m[13];
  assert.ok(landed<first);
  hit.age=.229;
  update();
  assert.ok(m[13]>landed);
  hit.age=.36;
  update();
  const stop=m.slice(12,15);
  hit.age=.53;
  update();
  assert.equal(m[12],stop[0]);
  assert.equal(m[14],stop[2]);
  assert.ok(m[13]<=stop[1]);
  hit.age=.7;
  update();
  assert.equal(bits.count,0);
  assert.equal(puffs.count,0);
});

test('paint can leaves one patch with a compact shield splash and a quiet single cloud under reduced motion', t=>{
  const {duel,fx,mesh,update,puffs}=fixture(t);
  const flecks=mesh('OctahedronGeometry');
  const hit={...cue};
  duel.effects.push(hit);
  update();
  const full=flecks.count, size=puffs.instanceMatrix.array[0];
  const pigment=fx.group.getObjectByName('Arcade · pigment');
  assert.equal(pigment.count,1);
  assert.equal(pigment.instanceMatrix.array[12],hit.x);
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
