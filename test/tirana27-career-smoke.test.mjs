import assert from 'node:assert/strict';
import test from 'node:test';
import {Group} from '../webapp/node_modules/three/build/three.module.js';
import {CareerMarch} from '../webapp/src/games/tiranastreets-november/street-career/city/careerMarch.mjs';
import {toWorld} from '../webapp/src/games/tiranastreets-november/revolucion/cityWalk.mjs';
import {createStarMist} from '../webapp/src/games/tiranastreets-november/revolucion/starMistView.ts';
import {MarchAudio} from '../webapp/src/games/tiranastreets-november/revolucion/sound.ts';
import {arrivalDuration, capsuleRestY, launchKartMist, mistLifetime, stepLight} from '../webapp/src/games/tiranastreets-november/revolucion/mistLight.mjs';
import {droneDelay, droneReserve, markStreet, moveDrone} from '../webapp/src/games/tiranastreets-november/revolucion/streetStatus.mjs';

const enter=toWorld(1,{x:0,z:-6});
function district() {
  const m=new CareerMarch({district:1,serial:123,phase:'riot'});
  assert.ok(m.join(enter,0,0));
  return m;
}
function view(s) {
  const root=new Group(), draw=createStarMist(root);
  const paint=(reduced=false)=>draw(s,reduced,false);
  paint();
  return {paint,find:name=>root.getObjectByName('Mist capsule · '+name)};
}

test('Career quad and drone separate in flight, reuse one cloud timer, and emit from both sides on the street',()=>{
  for(const source of ['drone','kart']) {
    const {state:s}=district(), l=s.duel.light;
    if (source==='kart') assert.ok(launchKartMist(l,{x:2,y:2,z:-7},{x:0,z:-10}));
    else stepLight(s,{},9);
    stepLight(s,{},.89);
    assert.equal(l.phase,'arrive');
    assert.equal(l.source,source);
    assert.equal(l.payload,'triple');
    const {paint,find}=view(s), wings=find('side caps'), fog=find('billows');
    assert.equal(wings.count,2);
    assert.equal(wings.geometry,find('shell').geometry);
    assert.equal(wings.material,find('shell').material);
    assert.ok(fog.count>16 && fog.count<=fog.instanceMatrix.count);
    assert.ok(fog.material.opacity>.66);
    const matrices=fog.instanceMatrix;
    const before=structuredClone(l);
    paint(true);
    assert.equal(fog.visible,false);
    assert.deepEqual(l,before);
    stepLight(s,{},arrivalDuration-.89+.001);
    assert.equal(l.phase,'cloud');
    assert.equal(l.chime.kind,'flare');
    paint();
    assert.equal(find('side caps'),wings);
    assert.equal(fog.instanceMatrix,matrices);
    assert.ok(fog.material.opacity>.61 && fog.material.opacity<1);
    assert.equal(fog.count,34);
    assert.equal(fog.count,fog.instanceMatrix.count);
    const poses=fog.instanceMatrix.array;
    for(const [index,cap] of [l,...l.vents].entries()) {
      assert.ok(Math.abs(cap.y-capsuleRestY)<1e-6);
      for(const j of [0,1]) {
        const off=(16+index*6+j)*16;
        const dx=poses[off+12]+l.x-cap.x, dz=poses[off+14]+l.z-cap.z;
        assert.equal(Math.sign(l.axisX*dx+l.axisZ*dz),j ? 1 : -1);
      }
    }
    const frame=wings.instanceMatrix.array.slice();
    const dx=poses[28]-poses[12],dz=poses[30]-poses[14];
    s.session.camera.yaw+=1.9;
    paint();
    assert.deepEqual(wings.instanceMatrix.array,frame);
    // Opposing banks stay across the path of the can, independent of camera yaw.
    assert.ok(Math.abs(poses[28]-poses[12]-dx)<1e-6 && Math.abs(poses[30]-poses[14]-dz)<1e-6);
    l.age=mistLifetime-.1;
    paint();
    assert.ok(fog.material.opacity>0 && fog.material.opacity<.25);
    stepLight(s,{},mistLifetime);
    paint();
    assert.equal(l.vents.length,0);
    assert.equal(find('shell').parent.visible,false);
  }
});

test('only the cap crossing a solid wall is culled and a slow tick cannot tunnel through',()=>{
  for (const hz of [1,30,60,120]) {
    const {state:s}=district(), l=s.duel.light;
    s.duel.walls.push({minX:.73,maxX:.77,minZ:-15,maxZ:-9,minY:0,maxY:6,material:'metal'});
    stepLight(s,{},9);
    for(let i=0;i<hz;i++) stepLight(s,{},1/hz);
    assert.equal(l.vents.filter(v=>v.blocked).length,1);
    assert.equal(view(s).find('side caps').count,1);
    stepLight(s,{},1);
    assert.equal(l.phase,'cloud');
    assert.equal(l.vents.find(v=>!v.blocked).x,-1.24);
  }
});

test('Career foot smoke plays one flare burst without starting a fire or replaying the cue', t=>{
  const {state:s}=district(), l=s.duel.light;
  l.source='fnsh';
  stepLight(s,{},9);
  const {paint,find}=view(s);
  stepLight(s,{},arrivalDuration);
  assert.equal(l.payload,'grenade');
  assert.equal(l.phase,'cloud');
  assert.equal(l.chime.kind,'flare');
  paint();
  const fog=find('billows');
  assert.equal(fog.count,30);
  assert.ok(fog.material.opacity>.61);
  assert.equal(find('side caps'),undefined);
  const audio=new MarchAudio();
  t.after(()=>audio.dispose());
  const played=[];
  Object.assign(audio,{enabled:true,ctx:{state:'running',close:async()=>{}},master:{},noise:{},
    playArcade:(_ctx,_master,_noise,textures)=>played.push(textures)});
  audio.arcade(s);
  audio.arcade(s);
  assert.deepEqual(played,[['flare']]);
  assert.equal(s.duel.zones.length,0);
  stepLight(s,{},.5);
  paint();
  assert.equal(fog.count,22);
  paint(true);
  assert.equal(fog.count,10);
  assert.equal(fog.material.opacity,.37);
});

test('two reserve drones per encounter, only after landing, never while paused or withdrawing, no refill by leaving',()=>{
  const m=district(),s=m.state,d=s.duel.drone;
  assert.equal(droneReserve,2);
  for (let i=0;i<=droneReserve;i++) {
    assert.equal(d.replacementsUsed,i);
    assert.ok(markStreet(s,{kind:'chalk',author:-1},{drone:true}));
    assert.equal(d.flight,'falling');
    s.elapsed+=1.3;
    moveDrone(s,1.3);
    assert.equal(d.flight,'grounded');
    s.elapsed+=droneDelay-.1;
    moveDrone(s,1/60);
    assert.equal(d.active,false);
    m.leave();
    m.observe(.3,enter,false);
    assert.ok(m.join(enter,0,0));
    assert.equal(d,s.duel.drone);
    s.paused=true;
    moveDrone(s,1/60);
    s.paused=false;
    s.session.director.event='disperse';
    moveDrone(s,1/60);
    assert.equal(d.active,false);
    s.session.director.event='clash';
    moveDrone(s,1/60);
    assert.equal(d.active,i<droneReserve);
  }
  s.elapsed+=600;
  moveDrone(s,1/60);
  assert.equal(d.energy,0);
  assert.equal(d.flight,'grounded');
  assert.equal(d.replacementsUsed,droneReserve);
});
