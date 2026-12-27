import { TURI_MODEL_URL } from '../webapp/src/config/playerCharacter.js';
import { configureTuriLoader } from '../webapp/src/games/shared/careerTuri.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createOpponent, createTexasOpponents } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { texasChipHandTouchPoint } from '../webapp/src/pages/Games/shared/texasSeatAssets.js';
import { buildArenaChair } from '../webapp/src/games/shared/arenaFurniture.js';
import { seatSurface, TABLE_RADIUS, CARD_D, CARD_H, TABLE_HEIGHT, TEXAS_CHIP_TIMING, computePotAnchor, frameTexasSeat } from '../webapp/src/pages/Games/shared/texasSurface.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';

const source = readFileSync(new URL('../webapp/src/pages/Games/TexasHoldemArena.jsx', import.meta.url), 'utf8');
const settings = source.slice(source.indexOf('const MODEL_SCALE ='), source.indexOf('const TABLE_MODEL_TARGET_DIAMETER'));
const { layout, dimensions, baseline, local, themes } = Function('THREE', 'TABLE_RADIUS', 'CARD_D', settings + `
  return {
    themes: TEXAS_REFERENCE_HUMAN_THEMES,
    dimensions: { width: TEXAS_CHAIR_WIDTH, depth: TEXAS_CHAIR_DEPTH, backHeight: TEXAS_CHAIR_BACK_HEIGHT, chairY: CHAIR_BASE_HEIGHT },
    baseline: { width: SEAT_WIDTH, backHeight: BACK_HEIGHT, stature: SEAT_WIDTH * 2.7 },
    layout: {
      scale: TEXAS_ARENA_UNITS_PER_METRE, targetHeight: TEXAS_HUMAN_TARGET_HEIGHT,
      seatTop: SEAT_THICKNESS, floor: TEXAS_SEATED_SHOE_TARGET,
      lower: TEXAS_MURLAN_SEATED_OFFSET_Y - TEXAS_MURLAN_CHARACTER_EXTRA_LOWER_OFFSET,
      inward: TEXAS_CHARACTER_TABLE_INWARD_OFFSET + TEXAS_MURLAN_SEATED_OFFSET_Z - TEXAS_MURLAN_CHARACTER_EXTRA_OUTWARD_OFFSET
    },
    local: {
      chairWidth: SEAT_WIDTH, targetHeight: TEXAS_HUMAN_TARGET_HEIGHT,
      seatTop: SEAT_THICKNESS, floor: TEXAS_SEATED_SHOE_TARGET,
      seatHeight: (BACK_HEIGHT + SEAT_THICKNESS) / 2 - TEXAS_HUMAN_CHARACTER_EXTRA_LOWER_OFFSET,
      seatedZOffset: TEXAS_HUMAN_CHARACTER_TABLE_INWARD_OFFSET + TEXAS_MURLAN_SEATED_OFFSET_Z - SEAT_DEPTH / 2
    }
  };
`)(THREE, TABLE_RADIUS, CARD_D);

async function parseGLB(path) {
  const loader = configureTuriLoader(new GLTFLoader());
  loader.register(() => ({ name: 'EXT_texture_webp', loadTexture: async () => new THREE.Texture() }));
  const data = readFileSync(new URL('../webapp/public' + path, import.meta.url));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

test('Poker fits the actual Turi and Chess-reference bodies on the same adults’ scale, with shoes on the floor', async () => {
  const board = await parseGLB('/assets/table-tennis/chess-human.glb');
  const turi = await parseGLB(TURI_MODEL_URL);
  const boardHeight = new THREE.Box3().setFromObject(board, true).getSize(new THREE.Vector3()).y;
  const turiHeight = new THREE.Box3().setFromObject(turi, true).getSize(new THREE.Vector3()).y;
  const original = createTexasOpponents({ themes, layout, load: async () => board });
  const human = createTexasTuriSeat({ ...local, load: async () => turi, saveData: false });
  const arena = new THREE.Group();
  const seats = [0, 1].map(index => {
    const anchors = seatSurface(index, 2);
    const group = new THREE.Group();
    const chair = buildArenaChair({
      style: 'velvet', width: dimensions.width, depth: dimensions.depth, backHeight: dimensions.backHeight,
      floorY: -dimensions.chairY, seatY: layout.seatTop, seatColor: '#302549', legColor: '#644b45'
    });
    const chairMeshes = [];
    chair.chairTemplate.traverse(obj => { if (obj.isMesh) chairMeshes.push(obj); });
    group.position.copy(anchors.forward).multiplyScalar(TABLE_RADIUS + dimensions.depth/2 + (index === 0 ? .045 : .055) * layout.targetHeight / 1.78).setY(dimensions.chairY);
    group.lookAt(0, dimensions.chairY, 0);
    group.add(chair.chairTemplate);
    arena.add(group);
    const seat = { ...anchors, group, index, chairMeshes };
    original.attachTexasDominoCharacterToSeat(seat,index);
    return seat;
  });
  const players = [{ isHuman: true }, { isHuman: false }];
  original.setPlayers(players);
  await human.setPlayers(seats, players);
  const camera = new THREE.PerspectiveCamera(66, 390/844, .1, 50);
  function portraitView(width, height, yaw) {
    camera.aspect = width/height;
    camera.position.copy(seats[0].group.position).addScaledVector(seats[0].forward, .36);
    camera.position.y = TABLE_HEIGHT + 1.62;
    camera.lookAt(0, TABLE_HEIGHT+.04, .75);
    frameTexasSeat(camera, camera.position, camera.quaternion, seats[0], width, height, 165);
    camera.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0), yaw));
    camera.updateMatrixWorld(true);
  }
  portraitView(390, 844, THREE.MathUtils.degToRad(175));
  human.update(camera, THREE.MathUtils.degToRad(175), 10, false);
  const [localGroup, opponentSeat] = seats.map(seat => seat.group);
  const mount = localGroup.getObjectByName('Texas · local player');
  const opponent = opponentSeat.getObjectByName('Texas · board-reference-1');
  const localBody = mount.children[0];
  assert.equal(mount.visible, true);
  assert.ok(Math.abs(localBody.scale.x * turiHeight - layout.targetHeight) < .02);
  assert.ok(Math.abs(opponent.scale.x * boardHeight - layout.targetHeight) < .02);
  const bodyMetre = opponent.scale.x * boardHeight / 1.78;
  for (const [key, metres] of [['width', .56], ['depth', .54], ['backHeight', .48]]) {
    assert.ok(Math.abs(dimensions[key] / bodyMetre - metres) < .004, `chair ${key} relative to adult stature`);
  }
  arena.updateMatrixWorld(true);
  for (const seat of seats) {
    const origin = seat.group.position.clone().setY(TABLE_HEIGHT + 1);
    const [hit] = new THREE.Raycaster(origin, new THREE.Vector3(0, -1, 0)).intersectObjects(seat.chairMeshes, false);
    assert.ok(Math.abs(hit.point.y - dimensions.chairY - layout.seatTop) < 1e-5, 'seat surface coincides with rig anchor');
  }
  const pose = actor => {
    arena.updateMatrixWorld(true);
    const bb = new THREE.Box3().setFromObject(actor, true);
    const joints = humanoidBones(actor);
    const point = joint => joints.get(joint).getWorldPosition(new THREE.Vector3());
    return { bb, hip:point('hips'), shoulders:point('leftarm').distanceTo(point('rightarm')) };
  };
  for (const actor of [localBody, opponent]) {
    const {bb, hip, shoulders} = pose(actor);
    assert.ok(Math.abs(bb.min.y) < .025, `shoe sole at y=${bb.min.y}`);
    assert.ok(hip.y > dimensions.chairY + layout.seatTop, 'pelvis is supported above cushion');
    assert.ok(shoulders > .68 && shoulders < 1, `authored shoulder width = ${shoulders}`);
  }
  assert.ok(Math.abs(pose(localBody).bb.max.y - pose(opponent).bb.max.y) < .12, 'corresponding head heights');
  const joints = humanoidBones(localBody);
  for (const [width, height] of [[360,800],[390,844],[430,932]]) {
    for (const angle of [-175,175]) {
      const yaw = THREE.MathUtils.degToRad(angle);
      portraitView(width,height,yaw);
      human.update(camera,yaw,10,false);
      camera.updateMatrixWorld(true);
      for (const joint of ['head','leftarm','rightarm']) {
        const point = joints.get(joint).getWorldPosition(new THREE.Vector3()).project(camera);
        assert.ok(Math.abs(point.x) < .95 && Math.abs(point.y) < .7,
          `${width}×${height} at ${angle}° clips ${joint}: ${point.toArray()}`);
      }
    }
  }
  // Old draft and candidate are replayed at the same distance and crop.
  // Measure the opponent's shoulders/torso and actual projected chair shell,
  // not a change in FOV, perspective, or label dimensions.
  const priorGroup = new THREE.Group();
  priorGroup.position.copy(opponentSeat.position);
  priorGroup.quaternion.copy(opponentSeat.quaternion);
  arena.add(priorGroup);
  const prior = createOpponent(board, themes[0], { ...layout, targetHeight: baseline.stature });
  prior.root.position.y += layout.seatTop;
  priorGroup.add(prior.root);
  const priorChair = buildArenaChair({
    style: 'club', width: baseline.width, depth: dimensions.depth, backHeight: baseline.backHeight,
    floorY: -dimensions.chairY, seatY: layout.seatTop
  }).chairTemplate;
  priorGroup.add(priorChair);
  const near = seats[0];
  const chairWidth = (meshes, camera, width) => {
    let left = Infinity, right = -Infinity;
    const point = new THREE.Vector3();
    for (const mesh of meshes) {
      const corners = mesh.geometry.getAttribute('position');
      for (let i=0; i<corners.count; i++) {
        const x = point.fromBufferAttribute(corners,i).applyMatrix4(mesh.matrixWorld).project(camera).x;
        left = Math.min(left,x);
        right = Math.max(right,x);
      }
    }
    return (right-left)*width/2;
  };
  const pixelSpan = (actor, a, b, axis, size) => {
    const joints = humanoidBones(actor);
    const project = joint => joints.get(joint).getWorldPosition(new THREE.Vector3()).project(camera)[axis];
    return Math.abs(project(a)-project(b))*size/2;
  };
  arena.updateMatrixWorld(true);
  for (const [width,height] of [[360,800],[390,844],[430,932]]) {
    camera.aspect = width/height;
    camera.position.copy(near.group.position).addScaledVector(near.forward,.36);
    camera.position.y = TABLE_HEIGHT+1.62;
    const focus = computePotAnchor().lerp(near.chipAnchor.clone().add(new THREE.Vector3(0,-CARD_H*.28,0)),.48);
    focus.y += CARD_H*.2;
    camera.lookAt(focus);
    frameTexasSeat(camera,camera.position,camera.quaternion,near,width,height,165);
    camera.updateMatrixWorld(true);
    const beforeShoulders = pixelSpan(prior.root,'leftarm','rightarm','x',width);
    const afterShoulders = pixelSpan(opponent,'leftarm','rightarm','x',width);
    assert.ok(afterShoulders >= beforeShoulders*1.13, `seated shoulder size ${beforeShoulders} → ${afterShoulders}px`);
    const beforeTorso = pixelSpan(prior.root,'hips','head','y',height);
    const afterTorso = pixelSpan(opponent,'hips','head','y',height);
    assert.ok(afterTorso >= beforeTorso*1.13, `seated torso size ${beforeTorso} → ${afterTorso}px`);
    const beforeChair = chairWidth(priorChair.children,camera,width);
    const afterChair = chairWidth(seats[1].chairMeshes,camera,width);
    assert.ok(Math.abs(afterChair/beforeChair - dimensions.width/baseline.width) < .04, `chair silhouette ${beforeChair} → ${afterChair}px`);
    if (process.env.TEXAS_PROJECTION_METRICS === '1') {
      console.info(`${width}×${height}: shoulders ${beforeShoulders.toFixed(1)}→${afterShoulders.toFixed(1)}px; torso ${beforeTorso.toFixed(1)}→${afterTorso.toFixed(1)}px; chair ${beforeChair.toFixed(1)}→${afterChair.toFixed(1)}px`);
    }
  }
  // Sample the actual synchronized stack contact after enlarging the rig.
  const actor = createOpponent(board, themes[0], layout);
  opponentSeat.add(actor.root);
  actor.root.position.y += layout.seatTop;
  const activeSeat = { ...seats[1], pokerAction: 'CHIP', pokerActionAt: 15000 };
  const { pickup, release, rest: done } = TEXAS_CHIP_TIMING;
  const tip = actor.bones.get('righthandindex4');
  const thumb = actor.bones.get('righthandthumb1');
  const thumbRest = thumb.quaternion.clone();
  for (const age of [pickup, (pickup+release)/2, release]) {
    actor.pose(activeSeat, activeSeat.pokerActionAt+age, false);
    const finger = arena.worldToLocal(tip.getWorldPosition(new THREE.Vector3()));
    const target = texasChipHandTouchPoint(activeSeat,age);
    assert.ok(finger.distanceTo(target) < .026, `wager finger missed contact at ${age}ms: ${finger.toArray()} vs ${target.toArray()} err ${finger.distanceTo(target)}`);
    assert.ok(finger.y >= TABLE_HEIGHT, 'fingertip never passes through felt at the three contact checkpoints');
    assert.ok(thumb.quaternion.angleTo(thumbRest) > .4, 'thumb closes through the wager carry');
  }
  actor.pose(activeSeat, activeSeat.pokerActionAt+done+1, false);
  assert.ok(thumb.quaternion.angleTo(thumbRest) < .001, 'thumb returns to rest after release');
  actor.root.removeFromParent();
  portraitView(390,844,0);
  const before = camera.matrixWorld.clone();
  human.update(camera,0,10,false);
  camera.updateMatrixWorld(true);
  assert.ok(camera.matrixWorld.equals(before) && !mount.visible, 'normal card camera is unchanged');
  arena.updateMatrixWorld(true);
  const rest = new THREE.Box3().setFromObject(opponent, true).min.y;
  opponentSeat.position.x = 2;
  opponentSeat.rotation.y += .62;
  original.refit();
  arena.updateMatrixWorld(true);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(opponent, true).min.y - rest) < .004);
  original.dispose();
  human.dispose();
});
