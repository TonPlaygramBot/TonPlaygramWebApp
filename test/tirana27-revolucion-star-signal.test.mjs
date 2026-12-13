import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from '../webapp/node_modules/three/build/three.module.js';
import { begin } from '../webapp/src/games/tiranastreets-november/revolucion/campaign.mjs';
import { preset } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import { mistLifetime, mistRadius, sampleLight, stepLight } from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import { createStarMist } from '../webapp/src/games/tiranastreets-november/revolucion/starMistView.ts';
import { MarchAudio } from '../webapp/src/games/tiranastreets-november/revolucion/sound.ts';
import { markStreet } from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

const play = () => begin(0,false,preset('free'));

test('a falling drone loses its pending signal without erasing a star that has already departed',()=>{
  for (const departed of [false,true]) {
    const s=play(), light=s.duel.light;
    stepLight(s,{},8.4);
    if (departed) stepLight(s,{},.65);
    assert.ok(markStreet(s,{kind:'nova',author:-1},{drone:true}));
    if (departed) {
      assert.equal(light.phase,'arrive');
      stepLight(s,{},1.65);
      assert.equal(light.phase,'cloud');
    } else {
      assert.equal(light.phase,'idle');
      assert.equal(light.chime,null);
      stepLight(s,{},8.4);
      assert.equal(light.source,'fnsh');
    }
  }
});

test('the signal tracks a single visible source until departure and cancels if it disappears', () => {
  const s = play(), {light,drone,actors} = s.duel;
  s.session.camera.kind = 'spectator';
  stepLight(s,{},14);
  assert.equal(light.phase,'idle');
  assert.equal(light.chime,null);
  s.session.camera.kind = 'follow';
  stepLight(s,{},.02);
  assert.equal(light.phase,'signal');
  assert.equal(light.chime.kind,'starDrone');
  drone.x += .3;
  stepLight(s,{},.2);
  assert.equal(light.x,drone.x);
  drone.painted = true;
  stepLight(s,{},.01);
  assert.equal(light.phase,'idle');
  assert.equal(light.chime,null);
  const first = actors.find(a => a.unit==='fnsh');
  first.hidden = true;
  stepLight(s,{},8.5);
  const actor = actors[light.emitter];
  assert.equal(actor.unit,'fnsh');
  assert.notEqual(actor,first);
  assert.equal(light.chime.kind,'starCrown');
  first.hidden = false;
  actor.x += .4;
  stepLight(s,{},.1);
  assert.equal(light.x,actor.x);
  const frozen = structuredClone(light);
  stepLight(s,{use:true},0);
  assert.deepEqual(light,frozen);
  actor.dispersing = true;
  stepLight(s,{},.2);
  assert.equal(light.phase,'idle');
  assert.equal(light.source,'drone');
});

test('the star wake samples the real flight, reuses its meshes and retains the timer in reduced motion', () => {
  const s = play(), light = s.duel.light;
  const scene = new Group(), draw = createStarMist(scene);
  stepLight(s,{},8.4);
  draw(s,false,false);
  const star = scene.getObjectByName('Mist capsule');
  const glints = star.getObjectByName('Mist capsule · droplets');
  const fog = star.getObjectByName('Mist capsule · billows');
  const ring = star.getObjectByName('Mist capsule · time');
  assert.equal(glints.count,8);
  assert.ok(!fog.visible && !ring.visible);
  stepLight(s,{},.6);
  stepLight(s,{},1.1);
  draw(s,false,false);
  assert.equal(light.phase,'arrive');
  const past = {};
  sampleLight(light,light.age-.033,past);
  const [x,y,z] = fog.instanceMatrix.array.slice(12,15);
  assert.ok(Math.hypot(x+light.x-past.x,y+light.y-past.y,z+light.z-past.z)<1e-5);
  draw(s,true,false);
  assert.ok(!fog.visible && !glints.visible);
  stepLight(s,{},.6);
  draw(s,false,false);
  assert.equal(light.phase,'cloud');
  assert.ok(fog.visible && glints.visible && ring.visible);
  assert.equal(ring.geometry.parameters.outerRadius,mistRadius);
  const full = ring.geometry.drawRange.count, color = ring.material.color.getHex();
  s.starMist.glove.taken = true;
  draw(s,true,false);
  assert.notEqual(ring.material.color.getHex(),color);
  const stationary = fog.instanceMatrix.array.slice();
  stepLight(s,{},mistLifetime/2);
  draw(s,true,false);
  assert.deepEqual(fog.instanceMatrix.array,stationary);
  assert.ok(!glints.visible && fog.visible);
  assert.equal(ring.geometry.drawRange.count, full/2);
  stepLight(s,{},mistLifetime/2);
  draw(s,true,false);
  assert.equal(star.visible,false);
  stepLight(s,{},8.5);
  draw(s,false,false);
  assert.equal(star.getObjectByName(glints.name),glints);
  assert.equal(glints.count,3);
  assert.ok(!fog.visible && !ring.visible);
});

test('each source and arrival has one spatial sound, without contact events or muted replays', t => {
  const audio = new MarchAudio(), s = play(), clips = [], pans = [];
  t.after(() => audio.dispose());
  const buffer = (_,length) => {
    const data = new Float32Array(length);
    return { getChannelData: () => data };
  };
  const node = { connect(next) { return next; }, disconnect() {} };
  const ctx = {
    sampleRate:8000, currentTime:0, state:'running', close:async () => {}, createBuffer:buffer,
    createGain:() => ({...node,gain:{}}),
    createStereoPanner() { const pan = {}; pans.push(pan); return {...node,pan}; },
    createBufferSource:() => ({...node,start() { clips.push(this); },stop() {}})
  };
  Object.assign(audio,{ctx,enabled:true,master:node,noise:buffer(1,8000)});
  s.duel.drone.x = 4;
  s.session.director.focus.x = -3;
  for (const dt of [8.4,.6,1.7,mistLifetime,8.4]) {
    stepLight(s,{},dt);
    audio.arcade(s);
    audio.arcade(s);
  }
  assert.equal(clips.length,3);
  assert.equal(new Set(clips.map(c=>c.buffer)).size,3);
  assert.ok(pans[0].value>0 && pans[1].value<0);
  assert.ok(clips.every(c=>c.buffer.getChannelData(0).some(v=>Math.abs(v)>.08)));
  assert.equal(s.duel.effects.length,0);
  assert.equal(s.duel.sounds.length,0);
  assert.equal(s.duel.last,null);
  stepLight(s,{},.6);
  stepLight(s,{},1.7);
  audio.enabled = false;
  audio.arcade(s);
  audio.enabled = true;
  audio.arcade(s);
  assert.equal(clips.length,3);
});
