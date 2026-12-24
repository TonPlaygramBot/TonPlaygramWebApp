import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createTurnSeatFocus, facePokerSeat } from '../webapp/src/pages/Games/shared/turnSeatFocus.js';
import { murlanCameraBlend, murlanCameraZoom, murlanReadingPlay, murlanSamePublicPlay } from '../webapp/src/pages/Games/shared/murlanPresentation.js';
import { frameTexasSeat, seatSurface, TABLE_HEIGHT } from '../webapp/src/pages/Games/shared/texasSurface.js';

test('Murlan and poker hold the acting seat until release, even after receiving a newer turn', () => {
  for (const hz of [30, 60, 120]) {
    const track = createTurnSeatFocus();
    let yaw = 0;
    const frame = (active, now) => {
      const {seat, weight} = track.step(active, now);
      yaw += (seat - yaw) * weight;
      return seat;
    };
    frame(2, 0);
    for (let i=1; i<.22*hz; i++) frame(2, i*1000/hz);
    frame(2, 220);
    assert.ok(Math.abs(yaw - 1) < 1e-6);
    frame(2, 460);
    frame(2, 90000);
    assert.equal(yaw, 2);
    track.hold(2, 90420);
    assert.equal(frame(1, 90100), 2);
    assert.equal(frame(3, 90419), 2);
    assert.equal(frame(3, 90420), 3);
    assert.equal(yaw, 2);
    frame(3, 90640);
    assert.equal(yaw, 2.5);
    frame(0, 90650);
    assert.equal(yaw, 2.5);
    frame(0, 91090);
    assert.equal(yaw, 0);
  }
});

test('manual look lasts one turn and reduced motion can change mid-pan without a jump back', () => {
  const motion = {matches:false};
  const track = createTurnSeatFocus(motion);
  track.step(1, 0);
  track.manual();
  assert.equal(track.step(1, 6000), null);
  assert.equal(track.step(0, 6010).weight, 0);
  motion.matches = true;
  track.hold(2, 6500);
  assert.equal(track.step(0, 6030).seat, 0);
  assert.equal(track.step(0, 6030).weight, 1);
  motion.matches = false;
  assert.equal(track.step(0, 6050).seat, 0);
  assert.equal(track.step(0, 6050).weight, 1);
  track.hold(0, 6500);
  track.reset();
  assert.equal(track.step(3, 6100).seat, 3);
});

test('Murlan follows logical seats, then restores the exact local line of sight', () => {
  const source = readFileSync(new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url), 'utf8');
  const start = source.indexOf('const focus = turnFocus.step(');
  const end = source.indexOf('controls.update();', start);
  assert.ok(start >= 0 && end > start);
  const update = new Function('state', 'time', 'turnFocus', 'camera', 'controls', 'seatConfigs', 'cameraDefaultTargetRef', 'memory', 'murlanCameraBlend', 'murlanCameraZoom', 'murlanReadingPlay', 'mount',
    'const threeStateRef = { current: memory }, reduced = { matches: false }; let previousCameraTime = memory.last, wideTrickOffset = memory.wideTrickOffset || 0;' +
    'const orbiting = false, MODEL_SCALE = .75, aim = camera.position.clone();' +
    'const targetDistance = camera.position.distanceTo(cameraDefaultTargetRef.current);' +
    source.slice(start,end) + 'memory.last = previousCameraTime; memory.wideTrickOffset = wideTrickOffset;');
  for (const local of [0,1,2,3]) {
    const camera = new THREE.PerspectiveCamera(52,390/844,.1,100);
    camera.position.set(0,2.94,3.61);
    const home = new THREE.Vector3(0,.87,0);
    const controls = {target:home.clone()};
    const turn = createTurnSeatFocus();
    const players = Array.from({length:4},(_,i) => ({isHuman:i===local}));
    const seats = players.map((_,i) => {
      const angle = (i-local)*Math.PI/2;
      return {focus:new THREE.Vector3(1.95*Math.sin(angle),.93,1.95*Math.cos(angle))};
    });
    let time = 0;
    const memory = { last: 0 };
    const step = (activePlayer,ms, lastActionId = 1, type = 'PLAY') => {
      const frames = Math.ceil(ms / 16);
      for (let frame = 0; frame < frames; frame++) {
        update({players,activePlayer,status:'PLAYING',lastActionId,lastAction:{type},tableCards:[{id:45}]},time+=ms/frames,
          turn,camera,controls,seats,{current:home},memory,murlanCameraBlend,murlanCameraZoom,murlanReadingPlay,{clientWidth:390,clientHeight:844});
        camera.lookAt(controls.target);
        camera.updateMatrixWorld();
      }
    };
    for (const next of [1,2,3]) {
      const actor = (next+local)%4;
      step(actor,16);
      step(actor,2000);
      const {x,y} = seats[actor].focus.clone().project(camera);
      assert.ok(Math.abs(x)<.01 && Math.abs(y)<.15);
      turn.hold(actor,time+420);
      const before = controls.target.clone();
      step(local,400);
      assert.ok(controls.target.distanceTo(before)<1e-6);
      step(local,20);
      step(local,2000);
      assert.ok(controls.target.distanceTo(home)<1e-6);
      assert.ok(Math.abs(camera.zoom-1)<1e-4);
    }
    const actor = (local+1)%4;
    const cards = new THREE.Vector3(0,.83,.36);
    memory.cardFocus = { actionId: 7, until: time+1300, anchor: cards, cards:[{id:45}] };
    turn.hold(actor,time+1300);
    step(actor,300,7);
    step(actor,900,8,'PASS');
    const mid = cards.clone().project(camera);
    assert.ok(Math.abs(mid.x)<.01 && Math.abs(mid.y)<.01);
    assert.ok(Math.abs(camera.zoom-1.06)<1e-3);
    step(actor,1800,8,'PASS');
    const seatProjection = seats[actor].focus.clone().project(camera);
    assert.ok(Math.abs(seatProjection.x)<.01 && Math.abs(seatProjection.y)<.15);
    assert.ok(Math.abs(camera.zoom-1.04)<1e-3);

    camera.aspect = 844/390;
    camera.updateProjectionMatrix();
    memory.publicPlayAnchor = cards;
    for (let i = 0; i < 120; i++) {
      update({players,activePlayer:local,status:'PLAYING',lastActionId:7}, time+=16,
        turn,camera,controls,seats,{current:home},memory,murlanCameraBlend,murlanCameraZoom,murlanReadingPlay,{clientWidth:844,clientHeight:390});
      camera.lookAt(controls.target);
      camera.updateMatrixWorld();
    }
    assert.ok(cards.clone().project(camera).y > .28, 'short-screen trick sits above the touch hand');
    assert.ok(Math.abs(camera.view.offsetY - 74.1) < .2);
    camera.aspect = 390/844;
    step(local, 50, 7);
    assert.equal(camera.view.enabled, false);
  }
});

test('poker frames the acting player even without an avatar and restores the private view', () => {
  for (const [w,h] of [[390,844],[844,390]]) for (let count=2; count<=8; count++) {
    const camera = new THREE.PerspectiveCamera(w<h ? 66 : 52,w/h,.1,55);
    camera.position.set(0,TABLE_HEIGHT+(w<h ? 1.62 : 1.42),w<h ? 3.67 : 3.21);
    camera.lookAt(-.16,TABLE_HEIGHT+.08,.72);
    const local = { ...seatSurface(0,count), isHuman:true };
    frameTexasSeat(camera, camera.position, camera.quaternion, local, w, h, h*.21);
    const rotation = camera.quaternion.clone();
    const basis = { position:camera.position.clone(), baseZoom:camera.zoom, baseForward:camera.getWorldDirection(new THREE.Vector3()) };
    const angles = {yaw:0,pitch:0};
    for (let i=1; i<count; i++) {
      const actor = seatSurface(i,count);
      actor.seatPos = actor.forward.clone().multiplyScalar(3.31);
      facePokerSeat(angles,basis,camera,actor,1);
      camera.quaternion.copy(rotation);
      camera.rotateOnWorldAxis(new THREE.Vector3(0,1,0), angles.yaw);
      camera.rotateX(angles.pitch);
      camera.updateMatrixWorld();
      const head = actor.seatPos.clone().setY(TABLE_HEIGHT+1.13).project(camera);
      const hand = actor.cardAnchor.clone().project(camera);
      assert.ok(Math.abs(head.x)<.65 && head.y<.8 && head.z<1, [w,h,count,i,head.toArray()]);
      assert.ok(Math.abs(hand.x)<1 && Math.abs(hand.y)<.9, [w,h,count,i,hand.toArray()]);
    }
    facePokerSeat(angles,basis,camera,local,1);
    assert.deepEqual(angles,{yaw:0,pitch:0});
    assert.ok(Math.abs(camera.zoom-basis.baseZoom)<1e-6);
  }
});


test('actual Murlan host preserves the in-flight card and read hold when PASS advances only the turn', () => {
  const source = readFileSync(new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url), 'utf8');
  const guardStart = source.indexOf('if (!immediate && samePublicPlay && mesh.userData.animation?.played');
  const guardEnd = source.indexOf('const tableLayerIndex', guardStart);
  assert.ok(guardStart >= 0 && guardEnd > guardStart);
  const skip = new Function('immediate', 'samePublicPlay', 'mesh', source.slice(guardStart, guardEnd).replace('return;', 'return true;') + 'return false;');
  const holdStart = source.indexOf("if (action.type === 'PASS' && !murlanReadingPlay");
  const holdEnd = source.indexOf('const rig =', holdStart);
  assert.ok(holdStart >= 0 && holdEnd > holdStart);
  const applyHold = new Function('action', 'store', 'gameState', 'now', 'murlanReadingPlay', source.slice(holdStart, holdEnd));
  const cards = [{id:35}, {id:48}];
  const played = { lastActionId: 7, lastAction: { type:'PLAY' }, tableCards:cards };
  const pass = { lastActionId: 8, lastAction: { type:'PASS', playerIndex:2 }, tableCards:cards };
  const cleared = { ...pass, lastActionId: 9, tableCards:[] };
  const next = { ...played, lastActionId: 10, tableCards:[{id:42}] };
  const turn = createTurnSeatFocus({matches:false});
  turn.hold(1, 1310);
  const focus = {actionId:7, cards, until:1310};
  const store = {turnFocus:turn, cardFocus:focus};
  const anim = {played:true, cancelled:false};
  const mesh = {userData:{animation:anim}};
  for (const now of [100, 500, 959, 960, 1309]) {
    assert.ok(skip(false, murlanSamePublicPlay(played,pass),mesh));
    applyHold(pass.lastAction, store, pass, now, murlanReadingPlay);
    assert.equal(turn.step(3, now).seat, 1);
    assert.equal(mesh.userData.animation,anim);
  }
  assert.equal(turn.step(3, 1310).seat, 3);
  assert.equal(skip(true,murlanSamePublicPlay(played,pass),mesh),false);
  assert.equal(skip(false,murlanSamePublicPlay(pass,cleared),mesh),false);
  assert.equal(skip(false,murlanSamePublicPlay(pass,next),mesh),false);
  mesh.userData.animation.cancelled = true;
  assert.equal(skip(false,murlanSamePublicPlay(played,pass),mesh),false);
  applyHold(cleared.lastAction,store,cleared,1400,murlanReadingPlay);
  assert.equal(turn.step(3,1401).seat,2);
  assert.equal(turn.step(3,1820).seat,3);
});
