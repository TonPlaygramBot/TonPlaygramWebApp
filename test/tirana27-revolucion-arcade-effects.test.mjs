import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from '../webapp/node_modules/three/build/three.module.js';
import { createInkArc } from '../webapp/src/games/tiranastreets-november/revolucion/inkArc.ts';
import { createArcadeEffects } from '../webapp/src/games/tiranastreets-november/revolucion/arcadeEffects.ts';
import { gripPoint, kits, startArcade } from '../webapp/src/games/tiranastreets-november/revolucion/arcade.mjs';
import { MarchAudio, spatialCue } from '../webapp/src/games/tiranastreets-november/revolucion/sound.ts';

function game() {
  const origin = { x: 2, y: 1, z: -5, age: .15 };
  const hit = { ...origin, kind: 'ink', id: 7, material: 'shield', result: 'blocked', dx: .6, dz: -.8 };
  return {
    player: {x:0, z:0},
    duel: {
      player: { facing: 0, selected: "pad" }, actors: [],
      shots: ['chalk','ink','bloom'].map(kind => ({...origin, kind, vx:1, vy:.5, vz:-4})),
      zones: [{...origin, y:0, life:2, radius:1.25}],
      effects: [hit],
      walls: ['wall','glass'].map(material => ({
        minX:1, maxX:2, minY:0, maxY:3, minZ:-6, maxZ:-5.75, material
      })),
      sounds: [hit]
    }
  };
}

test('arcade graphics pool every item and retain their paused poses without mutating gameplay', () => {
  const fx = createArcadeEffects(), state = game(), before = structuredClone(state);
  fx.update(state,false);
  const pool = [...fx.group.children];
  assert.ok(pool.every(mesh => mesh.visible && mesh.isInstancedMesh));
  const matrices = pool.map(mesh => mesh.instanceMatrix.array.slice());
  fx.update(state,false);
  assert.deepEqual(state,before);
  for (let i=0; i<pool.length; i++) {
    const mesh = fx.group.children[i];
    assert.equal(mesh,pool[i]);
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
    assert.deepEqual(mesh.instanceMatrix.array,matrices[i]);
  }
  const normal = pool.reduce((sum,mesh) => sum+mesh.count, 0);
  fx.update(state,true);
  const calm = pool.reduce((sum,mesh) => sum+mesh.count, 0);
  assert.ok(calm < normal && calm > 0);
  fx.update({duel:null},false);
  assert.equal(fx.group.visible,false);
  assert.ok(pool.every(mesh => mesh.count === 0));
  fx.dispose();
});

test('lasting paint follows the marked actors and clears on a fresh run independently of particles', () => {
  const officer = {x:2,z:-4,yaw:0,unit:'fnsh',faction:'police',shield:1};
  const duel = startArcade(null, {officers:[officer],support:[],followers:[]});
  const frame = {duel,player:{x:0,z:0}};
  const fx = createArcadeEffects();
  officer.duel.painted = true;
  Object.assign(duel.drone, {active:true,painted:true,x:-2,y:4,z:-5,yaw:0});
  fx.update(frame,false);
  const pigment = fx.group.getObjectByName('Arcade · pigment');
  assert.equal(pigment.count,4);
  const transforms = pigment.instanceMatrix.array;
  const chestX = transforms[12], droneX = transforms[28];
  officer.x++;
  duel.drone.x--;
  fx.update(frame,true);
  assert.equal(transforms[12],chestX+1);
  assert.equal(transforms[28],droneX-1);
  assert.equal(duel.effects.length,0);
  officer.hidden = true;
  fx.update(frame,false);
  assert.equal(pigment.count,3);
  officer.hidden = false;
  duel.drone.active = false;
  fx.update(frame,false);
  assert.equal(pigment.count,1);
  frame.duel = startArcade(null,{officers:[officer],support:[],followers:[]});
  fx.update(frame,false);
  assert.equal(pigment.count,0);
  fx.dispose();
});

test('held equipment shares the rig position and only one copy exists after release', () => {
  const duel = startArcade(null, { followers:[], officers:[], support:[] });
  const state = { player:{x:1,z:-5}, duel };
  const fx = createArcadeEffects();
  fx.update(state,false);
  assert.equal(fx.group.visible,false);
  const bubble = fx.group.children.find(mesh => mesh.geometry.type === 'SphereGeometry');
  duel.player.facing = Math.PI/3;
  duel.player.selected = 'ink';
  duel.player.action = { kind:'ink', ...kits.ink, age:.15, charge:.75, spent:false };
  fx.update(state,false);
  const hand = gripPoint(state.player,duel.player);
  const xyz = bubble.instanceMatrix.array.slice(12,15);
  assert.equal(bubble.count,1);
  assert.ok(Math.hypot(xyz[0]-hand.x,xyz[1]-hand.y,xyz[2]-hand.z) < 1e-5);
  duel.player.action.spent = true;
  duel.shots.push({kind:'ink',...hand,age:0,vx:0,vy:0,vz:-1});
  fx.update(state,false);
  assert.equal(bubble.count,1);
  duel.shots.length = 0;
  duel.player.action = null;
  duel.player.ammo.ink = 0;
  fx.update(state,false);
  assert.equal(fx.group.visible,false);
  fx.dispose();
});

test('a carry transition moves only the held orb and its ribbon in the street frame',()=>{
  const fx=createArcadeEffects(), arc=createInkArc();
  const duel=startArcade(null,{followers:[],officers:[],support:[]});
  const state={player:{x:3,z:-8},duel,elapsed:1.2};
  const p=duel.player, offset=new Vector3(.16,-.21,.06);
  p.selected='ink';
  p.facing=-1.27;
  const grip=gripPoint(state.player,p);
  const target=new Vector3(grip.x,grip.y,grip.z);
  const bubble=fx.group.children.find(mesh=>mesh.geometry.type==='SphereGeometry');
  const orb=()=>new Vector3().fromArray(bubble.instanceMatrix.array,12);
  try {
    fx.carry(state.player,p,false,false,offset);
    assert.ok(orb().sub(offset).distanceTo(target)<1e-5);
    fx.update(state,false,offset);
    arc.update(state,false,offset);
    const strip=arc.group.children[0], points=strip.geometry.attributes.position;
    const near=new Vector3(), center=orb();
    assert.ok(strip.geometry.index.array.subarray(0,strip.geometry.drawRange.count)
      .some(i=>strip.localToWorld(near.fromBufferAttribute(points,i)).distanceTo(center)<1e-5));
    assert.deepEqual(gripPoint(state.player,p),grip);
    duel.player.selected=null;
    duel.shots.push({kind:'ink',...grip,age:0,vx:0,vy:0,vz:-1});
    fx.update(state,false,offset);
    assert.ok(orb().distanceTo(target)<1e-5);
  } finally { arc.dispose();fx.dispose(); }
});

test('maximum arcade effects use bounded buffers and release all shared geometry and materials once', () => {
  const fx = createArcadeEffects(), state = game();
  const {shots, zones, effects} = state.duel;
  shots.push(...Array(5).fill(shots[0]));
  zones.push(...Array(2).fill(zones[0]));
  effects.push(...Array(15).fill(effects[0]));
  fx.update(state,false);
  const resources = new Set();
  for (const mesh of fx.group.children) {
    assert.ok(mesh.count <= mesh.instanceMatrix.count);
    resources.add(mesh);
    resources.add(mesh.geometry);
    resources.add(mesh.material);
  }
  for (const item of resources) item.addEventListener('dispose', () => assert.ok(resources.delete(item)));
  fx.dispose();
  assert.equal(resources.size,0);
  assert.equal(fx.group.children.length,0);
});

test('positioned arcade cues rotate with the active view, attenuate and stay finite at the listener', () => {
  const camera = {x:0,z:0};
  assert.deepEqual(spatialCue(camera,0,camera), {pan:0,volume:1});
  const right = {x:2,z:0};
  assert.ok(spatialCue(camera,0,right).pan > 0);
  assert.ok(spatialCue(camera,Math.PI,right).pan < 0);
  assert.ok(spatialCue(camera,Math.PI/2,{x:0,z:2}).pan > 0);
  assert.ok(spatialCue(camera,0,{x:10,z:0}).volume < spatialCue(camera,0,right).volume);
});

test('Flaka plays a cached burst and a distinct surface cue with a finite fading tail', () => {
  const audio = new MarchAudio(), frame = game(), played = [];
  const buffer = (_,length) => {
    const data = new Float32Array(length);
    return {getChannelData:()=>data};
  };
  const node = {connect() {},disconnect() {},stop() {}};
  Object.assign(audio, {
    enabled:true, master:node, noise:buffer(1,8000),
    ctx:{
      state:'running', sampleRate:8000, createBuffer:buffer,
      createBufferSource:()=>({...node, start() { played.push(this.buffer); }}),
      createGain:()=>({...node,gain:{}}), close:async()=>{}
    }
  });
  const contact = frame.duel.sounds[0];
  contact.kind = 'flare';
  audio.arcade(frame);
  assert.equal(played.length,2);
  assert.notEqual(played[0],played[1]);
  const burst = played[1].getChannelData(0);
  assert.ok(burst.every(v=>Number.isFinite(v) && Math.abs(v)<=1));
  assert.ok(burst.subarray(0,800).some(v=>Math.abs(v)>.2));
  assert.ok(burst.subarray(4480).some(v=>Math.abs(v)>.003));
  assert.equal(Math.abs(burst.at(-1)),0);
  frame.duel.sounds.push({...contact,material:'metal'});
  audio.arcade(frame);
  assert.notEqual(played[2],played[0]);
  assert.equal(played[3],played[1]);
  audio.dispose();
});

test('muted and interrupted events drain, playback is bounded and previous attempts stop on retry', () => {
  const audio = new MarchAudio(), muted = game();
  audio.arcade(muted);
  assert.deepEqual(muted.duel.sounds,[]);
  let started=0, stopped=0;
  const node = {
    connect(target) { return target; }, disconnect() {},
    start() { started++; }, stop() { stopped++; }
  };
  const buffer = (channels, size) => {
    const samples = new Float32Array(size);
    return {getChannelData: () => samples};
  };
  Object.assign(audio, {
    enabled:true, master:node, noise:buffer(1,8000),
    ctx:{
      state:'running', sampleRate:8000, createBuffer:buffer,
      createBufferSource:()=>({...node}), createGain:()=>({...node,gain:{}}),
      createStereoPanner:()=>({...node,pan:{}}), close:async()=>{}
    }
  });
  const current = game();
  const event = current.duel.sounds[0];
  current.duel.sounds[0] = {...event,result:'interrupted'};
  audio.arcade(current);
  assert.equal(started,0);
  current.duel.sounds.push(...Array(50).fill(event));
  audio.arcade(current);
  assert.ok(started>0 && started<=12);
  assert.deepEqual(current.duel.sounds,[]);
  const first = started;
  audio.arcade(game());
  assert.equal(stopped,first);
  audio.dispose();
  assert.equal(stopped,started);
});

test('Flaka plays the recorded impact once at contact and releases it on pause', async t => {
  const {bombSound} = await import('../webapp/src/assets/coreSoundData.js');
  const recording = {duration:10.704};
  const played = [];
  const node = {
    connect(target) { return target; }, disconnect() {},
    stop() { this.stopped = true; },
    start(...args) { if (this.buffer === recording) played.push({source:this, args}); }
  };
  const original = globalThis.AudioContext;
  const audio = new MarchAudio();
  t.after(() => {
    audio.dispose();
    if (original) globalThis.AudioContext = original;
    else delete globalThis.AudioContext;
  });
  globalThis.AudioContext = class {
    state = 'running';
    sampleRate = 8000;
    currentTime = 7;
    createBuffer(_,length) {
      const data = new Float32Array(length);
      return { getChannelData:()=>data };
    }
    createGain() { return {...node,gain:{}}; }
    createBufferSource() { return {...node}; }
    createBiquadFilter() { return {...node,frequency:{}}; }
    async resume() {}
    async suspend() {}
    async close() {}
  };
  t.mock.method(audio,'loadRecording',async (ctx,signal,url)=>url===bombSound ? recording : undefined);
  audio.enable(true);
  await Promise.resolve();
  const frame = game(), event = {...frame.duel.sounds.pop(),kind:'flare',author:-1};
  frame.duel.sounds.push({...event,material:'',result:'miss'});
  audio.arcade(frame);
  assert.equal(played.length,0);
  frame.duel.sounds.push(event, {...event});
  audio.arcade(frame);
  assert.equal(played.length,1);
  assert.deepEqual(played[0].args,[7,.095,3.2]);
  audio.enable(false);
  assert.ok(played[0].source.stopped);
  assert.equal(audio.arcadeVoices.size,0);
});
