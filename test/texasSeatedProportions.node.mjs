import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { createTexasOpponents } from '../webapp/src/pages/Games/shared/texasOpponents.js';
import { createTexasTuriSeat } from '../webapp/src/pages/Games/shared/texasTuriSeat.js';
import { buildArenaChair } from '../webapp/src/games/shared/arenaFurniture.js';
import { seatSurface, TABLE_RADIUS, CARD_D, TABLE_HEIGHT, frameTexasSeat } from '../webapp/src/pages/Games/shared/texasSurface.js';
import { humanoidBones } from '../webapp/src/games/tiranastreets/street-career/humanoidRig.mjs';

const source = readFileSync(new URL('../webapp/src/pages/Games/TexasHoldemArena.jsx', import.meta.url), 'utf8');
const settings = source.slice(source.indexOf('const MODEL_SCALE ='), source.indexOf('const TABLE_MODEL_TARGET_DIAMETER'));
const { layout, dimensions, local, themes } = Function('THREE', 'TABLE_RADIUS', 'CARD_D', settings + `
  return {
    themes: TEXAS_REFERENCE_HUMAN_THEMES,
    dimensions: { width: SEAT_WIDTH, depth: SEAT_DEPTH, backHeight: BACK_HEIGHT, chairY: CHAIR_BASE_HEIGHT },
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
  const loader = new GLTFLoader();
  loader.register(() => ({ name: 'HEADLESS_TEXTURES', loadTexture: async () => new THREE.Texture() }));
  const data = readFileSync(new URL('../webapp/public' + path, import.meta.url));
  return (await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')).scene;
}

test('Poker fits the actual Turi and Chess-reference bodies on the same adults’ scale, with shoes on the floor', async () => {
  const board = await parseGLB('/assets/table-tennis/chess-human.glb');
  const turi = await parseGLB('/assets/tirana-streets/players/turi.glb');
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
    group.position.copy(anchors.forward).multiplyScalar(TABLE_RADIUS + dimensions.depth/2 + .065).setY(dimensions.chairY);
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
    assert.ok(shoulders > .58 && shoulders < .9, `authored shoulder width = ${shoulders}`);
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
