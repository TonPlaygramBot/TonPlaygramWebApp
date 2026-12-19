import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { seatSurface, holePosition, TABLE_HEIGHT, TEXAS_FOLD_TIMING } from '../webapp/src/pages/Games/shared/texasSurface.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';
import {
  createOpponent, createTexasOpponents, runTexasCharacterPoseAction
} from '../webapp/src/pages/Games/shared/texasOpponents.js';

import { texasFoldTouchPoint } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';

const source = readFileSync(new URL('../webapp/src/pages/Games/TexasHoldemArena.jsx',import.meta.url),'utf8');
const calibration = source.slice(source.indexOf('const MODEL_SCALE ='),source.indexOf('const BACK_THICKNESS ='));
const {themes,layout} = Function(calibration + `
  return {themes:TEXAS_REFERENCE_HUMAN_THEMES,layout:{
    scale:TEXAS_ARENA_UNITS_PER_METRE,
    targetHeight:TEXAS_OPPONENT_TARGET_HEIGHT,
    seatTop:SEAT_THICKNESS,
    lower:TEXAS_MURLAN_SEATED_OFFSET_Y-TEXAS_MURLAN_CHARACTER_EXTRA_LOWER_OFFSET,
    inward:TEXAS_CHARACTER_TABLE_INWARD_OFFSET+TEXAS_MURLAN_SEATED_OFFSET_Z-TEXAS_MURLAN_CHARACTER_EXTRA_OUTWARD_OFFSET
  }};
`)();

function makeSeats(manager) {
  const scene=new THREE.Scene();
  return Array.from({length:8},(_,index)=>{
    const group=new THREE.Group();
    const yaw=index*Math.PI/4;
    group.position.set(3.4*Math.sin(yaw),.698,3.4*Math.cos(yaw));
    group.rotation.y=Math.PI+yaw;
    scene.add(group);
    const seat={...seatSurface(index,8),index,group};
    manager.attachTexasDominoCharacterToSeat(seat,index,{capabilities:{maxTextureSize:4096}});
    return seat;
  });
}

test('eight Texas chairs use one local player, seven original-board characters and one shared real GLB',async()=>{
  const loader = new GLTFLoader();
  loader.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new THREE.Texture()}));
  const requests=[];
  const manager=createTexasOpponents({themes,layout,load(path){
    assert.equal(path, '/assets/table-tennis/chess-human.glb');
    const b=readFileSync(new URL('../webapp/public'+path,import.meta.url));
    const pending=loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'').then(g=>g.scene);
    requests.push(pending);
    return pending;
  }});
  const seats=makeSeats(manager);
  const players=seats.map((_,i)=>({isHuman:i===0}));
  manager.setPlayers(players);
  const sources=await Promise.all(requests);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(requests.length,1);
  assert.equal(seats[0].group.children.length,0);
  const models=seats.slice(1).map(({group})=>group.children[0]);
  assert.equal(new Set(models.map(root=>root.name)).size,7);
  const materials=new Set();
  let released=0;
  for(const source of sources) source.traverse(obj=>{
    if (obj.isMesh && !materials.has(obj.geometry)) {
      materials.add(obj.geometry);
      obj.geometry.addEventListener('dispose',()=>released++);
    }
  });
  let start=10000;
  for (const seat of seats.slice(1)) {
    const model=seat.group.children[0];
    const bones=humanoidBones(model);
    const local=name=>seat.group.worldToLocal(bones.get(name).getWorldPosition(new THREE.Vector3()));
    const hand=()=>local('righthand');
    const head=local('head');
    assert.ok(head.y>1.5 && head.y<2.05, `head height ${head.y}`);
    assert.ok(local('leftleg').z>.69 && local('leftfoot').y<-.2);
    const rest=hand();
    const wrist=bones.get('righthand');
    const restWrist=wrist.quaternion.clone();
    for (const [action,dt] of [['CARDS',420],['FOLD',340],['CHECK',180],['CHIP',405]]) {
      runTexasCharacterPoseAction(seat,action);
      seat.pokerActionAt=start;
      manager.update(start+dt,false);
      model.updateWorldMatrix(true,true);
      assert.ok(rest.distanceTo(hand())>.05,model.name+' '+action);
      if (action==='CARDS') assert.ok(hand().y>rest.y);
      if (action==='FOLD') {
        const target=holePosition(seat,0).addScaledVector(seat.forward,.135);
        target.y += .095;
        const pickup=seat.group.worldToLocal(target);
        manager.update(start+TEXAS_FOLD_TIMING.contact,false);
        const contact=hand();
        assert.ok(contact.distanceTo(pickup)<rest.distanceTo(pickup)*.88,model.name+' contact');
        manager.update(start+TEXAS_FOLD_TIMING.release,false);
        assert.ok(wrist.quaternion.angleTo(restWrist)>.18,model.name+' release');
        manager.update(start+TEXAS_FOLD_TIMING.follow,false);
        assert.ok(hand().z>contact.z+.025,model.name+' follow-through');
      }
      if (action==='CHIP') {
        const pick=seat.group.worldToLocal(seat.chipAnchor.clone()).add(new THREE.Vector3(0,.074,0));
        manager.update(start+227,false);
        const wristAtPickup=hand();
        assert.ok(wristAtPickup.distanceTo(pick)<rest.distanceTo(pick)*.8,model.name);
        manager.update(start+535,false);
        assert.ok(hand().x>wristAtPickup.x+.05 && hand().z>wristAtPickup.z+.025,model.name);
      }
      if (action==='CHECK') assert.ok(hand().y<rest.y);
      const hair=model.getObjectByName('Hair_Buns') || model.getObjectByName('Hair_Buzzed');
      if (hair) {
        model.updateMatrixWorld(true);
        const point=hair.getVertexPosition(0,new THREE.Vector3()).applyMatrix4(hair.matrixWorld);
        assert.ok(bones.get('head').getWorldPosition(new THREE.Vector3()).distanceTo(point)<.53);
      }
      manager.update(start+946,false);
      assert.ok(hand().distanceTo(rest)<.065);
      assert.ok(wrist.quaternion.angleTo(restWrist)<.001);
      start+=2000;
    }
  }
  manager.setPlayers(players.map((_,index)=>({isHuman:index===4})));
  assert.equal(seats[4].group.children.length,0);
  assert.equal(seats[0].group.children[0],models[0]);
  assert.equal(requests.length,1);
  manager.dispose();
  manager.dispose();
  assert.equal(released,materials.size);
  assert.ok(seats.every(({group})=>!group.children.length));
});

test('late arrivals cannot populate a retired Texas table',async()=>{
  let finish;
  const pending=new Promise(resolve=>{finish=resolve;});
  const host=createTexasOpponents({themes,layout,load:()=>pending});
  const seats=makeSeats(host);
  host.setPlayers([{isHuman:true},{isHuman:false}]);
  const model=new THREE.Mesh();
  let released=0;
  model.geometry.addEventListener('dispose',()=>released++);
  host.dispose();
  finish(model);
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(released,1);
  assert.ok(seats.every(({group})=>!group.children.length));
});

test('reference opponent presses the real card edge before release without the other digits dipping at contact', async () => {
  const loader = new GLTFLoader();
  loader.register(() => ({ name:'HEADLESS_TEXTURES', loadTexture:async () => new THREE.Texture() }));
  const glb = readFileSync(new URL('../webapp/public/assets/table-tennis/chess-human.glb', import.meta.url));
  const {scene} = await loader.parseAsync(glb.buffer.slice(glb.byteOffset, glb.byteOffset + glb.byteLength), '');
  // The widest table radius plus half the seated depth and chair clearance.
  const {radius,y} = Function(calibration + `
    return {radius:2.55+SEAT_DEPTH*.5+.065,y:BASE_TABLE_HEIGHT-SEAT_THICKNESS*.85};
  `)();
  const {contact,release,follow,duration} = TEXAS_FOLD_TIMING;
  for (const [index, cushion, seatRadius] of [[0,-.15,3.05],[1,-.15,radius],[3,0,radius],[6,.18,radius]]) {
    const actor = createOpponent(scene,themes[index],layout);
    const group = new THREE.Group();
    const arena = new THREE.Group();
    arena.position.set(1.7,.44,-2.1);
    arena.rotation.y = .59;
    arena.scale.setScalar(1.16);
    arena.add(group);
    const seat = {...seatSurface(index,8), index, group, pokerAction:'FOLD', pokerActionAt:500};
    group.position.copy(seat.forward).multiplyScalar(seatRadius).setY(y);
    group.lookAt(arena.localToWorld(new THREE.Vector3(0,y,0)));
    group.add(actor.root);
    actor.root.position.y += cushion;
    const seatedPosition = actor.root.position.clone();
    const localJoint = name => arena.worldToLocal(
      actor.bones.get(name).getWorldPosition(new THREE.Vector3())
    );
    const tip = digit => localJoint('righthand'+digit+'4');
    const target = texasFoldTouchPoint(seat);
    const thumb = actor.bones.get('righthandthumb1');
    const thumbRest = thumb.quaternion.clone();
    actor.pose(seat,seat.pokerActionAt,false);
    const rest = tip('index');
    for (const age of [contact, (contact+release)/2, release]) {
      actor.pose(seat,seat.pokerActionAt+age,false);
      const error = tip('index').distanceTo(target);
      assert.ok(error < .025, `Seat ${index} at ${age}ms: fingertip ${error} from the card edge`);
      for (const digit of ['thumb','index','middle','ring','pinky']) {
        assert.ok(tip(digit).y > TABLE_HEIGHT, `Seat ${index}: ${digit} through the felt at contact`);
      }
      const elbow = localJoint('rightforearm');
      const midpoint = elbow.clone().lerp(localJoint('righthand'),.5);
      assert.ok(elbow.y > TABLE_HEIGHT+.07, `Seat ${index}: sleeve elbow ${elbow.y-TABLE_HEIGHT} did not clear the rail`);
      assert.ok(midpoint.y > TABLE_HEIGHT+.05, `Seat ${index}: mid-forearm did not clear the rail`);
      assert.ok(thumb.quaternion.angleTo(thumbRest) > .65, 'thumb is articulated, not moved only by wrist');
    }
    actor.pose(seat,seat.pokerActionAt+follow,false);
    assert.ok(tip('index').y > target.y+.06, 'fingertip lifts after release');
    actor.pose(seat,seat.pokerActionAt+duration+1,false);
    assert.ok(tip('index').distanceTo(rest)<.035);
    assert.ok(thumb.quaternion.angleTo(thumbRest)<.001);
    assert.ok(actor.root.parent===group && actor.root.position.equals(seatedPosition), 'seated root is not translated by the gesture');
    let previousElbow;
    for (let age=1;age<duration;age+=10) {
      actor.pose(seat,seat.pokerActionAt+age,false);
      const elbow = localJoint('rightforearm');
      if (previousElbow) assert.ok(elbow.distanceTo(previousElbow)<.13, `Seat ${index}: elbow pop at ${age}ms`);
      previousElbow = elbow;
    }
    // Reduced motion mid-gesture drops the fold pose and all tweaked joints.
    actor.pose(seat,seat.pokerActionAt+contact,false);
    actor.pose(seat,seat.pokerActionAt+contact,true);
    assert.ok(thumb.quaternion.angleTo(thumbRest)<.001);
  }
});
