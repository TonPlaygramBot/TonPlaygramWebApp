import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { createArenaArmchair } from '../webapp/src/games/shared/arenaLoungeFurniture.mjs';
import { buildArenaChair, arenaChairStyle } from '../webapp/src/games/shared/arenaFurniture.js';
import { applyLudoSeatedHumanPose, alignLudoHumanFeet } from '../webapp/src/utils/ludoSeatedPose.js';
import { saveBoneRig } from '../webapp/src/games/chess/seatedHumanRig.ts';
import { createFourInRowHuman, disposeFourInRowHuman } from '../webapp/src/games/fourinrow/humanPresentation.ts';
import { loadCheckersHumanTemplate } from './checkersHumanFixture.mjs';

const read = name => readFileSync(new URL('../webapp/src/' + name + '.jsx', import.meta.url), 'utf8');
const section = (src, start, end) => src.slice(src.indexOf(start), src.indexOf(end, src.indexOf(start)));
const snake = Function(section(read('components/SnakeBoard3D'), 'const BASE_ARENA_SCALE', 'const DEFAULT_PLAYER_COUNT') +
  'return { UNITS_PER_METRE, TABLE_MODEL_TARGET_DIAMETER, TABLE_HEIGHT, SEAT_WIDTH, SEAT_DEPTH, SEAT_HEIGHT, CHAIR_BACK_HEIGHT };')();
const unit = snake.UNITS_PER_METRE;
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 0.0002, actual + ' vs ' + expected);
const ludo = read('pages/Games/LudoBattleRoyal');
const rules = Function('THREE', 'LUDO_CAMERA_PRESENTATION', 'buildArenaChair', 'arenaChairStyle', 'alignSeatedHumanFeetToGroundPlane',
  section(ludo, 'const BASE_ARENA_SCALE', 'const SEATED_HUMAN_DICE_PHASES') +
  section(ludo, 'const TARGET_CHAIR_SIZE', 'const stabilizeChairModelRenderState') +
  section(ludo, 'function fitLudoSeatActor', 'function inferChairSupportsArmrest') +
  section(ludo, 'function fitChairModelToFootprint', 'function extractChairMaterials') +
  'return { createProceduralChair, fitChairModelToFootprint, fitLudoSeatActor, TARGET_CHAIR_MIN_Y, LUDO_FURNITURE_UNIT, TABLE_RADIUS, TABLE_VISUAL_SCALE };'
)(THREE, {}, buildArenaChair, arenaChairStyle, alignLudoHumanFeet);

test('Ludo procedural and imported seats share the Snake dimensions and floor', () => {
  close(rules.LUDO_FURNITURE_UNIT, unit);
  close(rules.TABLE_RADIUS * rules.TABLE_VISUAL_SCALE * 2, snake.TABLE_MODEL_TARGET_DIAMETER);
  const { chairTemplate } = rules.createProceduralChair({ id: 'club' });
  const { width, depth, seatY, floorY, backHeight } = chairTemplate.userData.arenaChair;
  close(width, snake.SEAT_WIDTH);
  close(depth, snake.SEAT_DEPTH);
  close(seatY - floorY, snake.SEAT_HEIGHT);
  close(backHeight, snake.CHAIR_BACK_HEIGHT);
  const model = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3));
  model.position.set(-1, 2, 1);
  rules.fitChairModelToFootprint(model);
  const bounds = new THREE.Box3().setFromObject(model);
  const size = bounds.getSize(new THREE.Vector3());
  close(size.x, width);
  close(size.y, backHeight + seatY - floorY);
  close(size.z, depth);
  close(bounds.min.y, floorY);
});

test('Ludo fits a real posed actor after the arena moved, without burying the shoes', async () => {
  const model = await loadCheckersHumanTemplate();
  const chair = new THREE.Group();
  chair.position.set(0, 1.37, -1.1);
  chair.rotation.y = Math.PI;
  chair.add(model);
  const rig = saveBoneRig(model);
  applyLudoSeatedHumanPose(rig, 'idle', 1, 0, {}, { idleBreathAmp: 0 }, true);
  rules.fitLudoSeatActor(model, rig);
  close(new THREE.Box3().setFromObject(model, true).min.y, chair.position.y + rules.TARGET_CHAIR_MIN_Y);
  close(chair.worldToLocal(rig.hips.getWorldPosition(new THREE.Vector3())).z, -0.065 * unit);
});

test('Four in a Row uses the Snake scale, clears chair arms and grounds both seats', async () => {
  const src = read('pages/Games/FourInRowRoyal');
  const k = Function('THREE', 'createArenaArmchair',
    section(src, 'const MODEL_SCALE', 'const DRACO_DECODER_PATH') +
    'const unit = FURNITURE_UNIT, theme = {};' +
    section(src, 'const chair = createArenaArmchair(', 'seat.userData.seatColor') +
    'return { chair, unit, TABLE_RADIUS, RACK_RADIUS, TABLE_HEIGHT, CHAIR_DISTANCE };')(THREE, createArenaArmchair);
  close(k.TABLE_RADIUS * 2 / k.unit, snake.TABLE_MODEL_TARGET_DIAMETER / unit);
  close(k.TABLE_HEIGHT / k.unit, snake.TABLE_HEIGHT / unit);
  close(k.chair.group.userData.seatTop / k.unit, snake.SEAT_HEIGHT / unit);
  const chairBounds = new THREE.Box3().setFromObject(k.chair.group, true);
  assert.ok(k.CHAIR_DISTANCE - chairBounds.max.z > k.TABLE_RADIUS);
  const template = await loadCheckersHumanTemplate();
  template.userData.playerCharacterId = 'rpm-current';
  for (const token of ['player', 'ai']) {
    const actor = createFourInRowHuman(template, token, k.RACK_RADIUS, k.TABLE_HEIGHT);
    close(new THREE.Box3().setFromObject(actor.actor, true).min.y, 0);
    const hip = actor.rig.hips.getWorldPosition(new THREE.Vector3());
    assert.ok(Math.abs(hip.z) > k.CHAIR_DISTANCE - chairBounds.max.z && Math.abs(hip.z) < k.CHAIR_DISTANCE - chairBounds.min.z);
    assert.ok(hip.y > k.chair.group.userData.seatTop && hip.y < k.TABLE_HEIGHT);
    disposeFourInRowHuman(actor);
  }
  k.chair.dispose();
});
