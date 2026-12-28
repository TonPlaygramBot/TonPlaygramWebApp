import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { READY_PLAYER_ME_MODEL_URL, TURI_CHARACTER } from '../../config/playerCharacter.js';
import {
  createRestoredSeatedHumanActor,
  loadSeatedHumanTemplate
} from '../../pages/Games/shared/seatedHumanActors.js';
import { applyLudoSeatedHumanPose } from '../../utils/ludoSeatedPose.js';
import {
  createMurlanStyleTable,
  makeRoughClothTexture,
  TABLE_SHAPE_OPTIONS
} from '../../utils/murlanTable.js';
import { createSnakeHumanInteraction } from '../../utils/snakeHumanInteraction.ts';
import { applyWoodTextures, WOOD_FINISH_PRESETS } from '../../utils/woodMaterials.js';
import { buildArenaChair } from '../shared/arenaFurniture.js';
import { SNAKE_SEATING } from '../shared/boardTableLayout.js';
import { duelTableFit, duelBoardShape } from '../chess/duelTableFit.js';
import { DUEL_METRES } from '../chess/duelDimensions.mjs';
import { loadLocalRivals, detachRival } from '../shared/localRivals.mjs';
import { duelReadout } from '../shared/arenaReadout.js';
import { installTonPlayGramArena } from '../shared/tonPlayGramArena.js';
import { discardSnakeDetailedModel } from '../snake/detailedOpponent.mjs';

const FLOOR = -SNAKE_SEATING.tableHeight;
const SEAT_HEIGHT = SNAKE_SEATING.seatY;
const TABLE_RADIUS = DUEL_METRES.tableRadius;
const fit = duelTableFit(0, FLOOR);
const OPPONENT = {
  id: 'rpm-current',
  modelUrls: [READY_PLAYER_ME_MODEL_URL],
  preserveMaterials: true
};

const backgammonTop = duelBoardShape(TABLE_SHAPE_OPTIONS.find((shape) => shape.id === 'classicOctagon'));

function buildTable(arena, tableColor, low) {
  const table = createMurlanStyleTable({
    arena,
    tableRadius: TABLE_RADIUS,
    shapeOption: backgammonTop,
    tableHeight: 0,
    floorY: FLOOR,
    flushPlayingSurface: true,
    topThicknessScale: 0.58,
    textures: false,
    clothOption: { feltTop: tableColor }
  });
  const { topWoodMat, rimWoodMat, surfaceMat, brandPlateMaterials } = table.materials;
  // Keep the Snake octagon and flush rail. A small shared walnut grain avoids
  // downloading multi-megapixel furniture maps while the two GLBs are loading.
  for (const mat of [topWoodMat, rimWoodMat]) {
    mat.color.set('#67402c');
    if (typeof document !== 'undefined') {
      applyWoodTextures(mat, {
        ...WOOD_FINISH_PRESETS.find((p) => p.id === 'walnut'),
        textureSize: low ? 256 : 512,
        roughnessSize: 128,
        sharedKey: 'backgammon-walnut',
        repeat: { x: 0.7, y: 1.4 }
      });
    }
  }
  brandPlateMaterials[0].color.set('#be934f');
  if (typeof document !== 'undefined') {
    surfaceMat.map = makeRoughClothTexture(low ? 128 : 256, '#ffffff', '#ededed', low ? 1 : 4);
    surfaceMat.map.repeat.set(6, 6);
  }
  return table;
}

function seatPlayer(template, seat) {
  const restored = createRestoredSeatedHumanActor(template, seat, {
    targetHeight: fit.playerHeight,
    visualScaleMultiplier: 1
  });
  if (!restored) throw Error('Missing seated character bones');
  const { actor, rig } = restored;
  applyLudoSeatedHumanPose(rig, 'idle', 1, 0, {}, { idleBreathAmp: 0 });
  // Each model has a different distance from the foot joint to the sole.
  // Fit the actual posed mesh once, keeping the hips behind the cushion centre.
  seat.updateWorldMatrix(true, true);
  const soles = new THREE.Box3().setFromObject(actor, true).min.y;
  const hips = seat.worldToLocal(rig.hips.getWorldPosition(new THREE.Vector3()));
  actor.position.y += FLOOR - soles;
  actor.position.z += -0.065 - hips.z;
  actor.updateMatrixWorld(true);
  const hands = createSnakeHumanInteraction(actor, { relaxArms: false, tableGrip: true });
  if (!hands) {
    actor.removeFromParent();
    throw Error('Missing seated hand rig');
  }

  const distance = Math.abs(seat.position.z);
  const { forward } = hands;
  const palm = new THREE.Vector3();
  const right = new THREE.Vector3().crossVectors(forward, THREE.Object3D.DEFAULT_UP);
  const rotations = {
    right: hands.orientation('right', right.clone().negate(), forward),
    left: hands.orientation('left', right, forward)
  };
  let reach = 0,
    roll = 0,
    gaze = 0,
    pitch = 0,
    focus = 0;
  let restHeight = { left: 0.076, right: 0.076 };
  const player = {
    actor,
    pose(dt, time, active, activity, target) {
      const action = active && activity !== 'idle';
      reach = THREE.MathUtils.damp(reach, action ? 1 : 0, 11, dt);
      roll = THREE.MathUtils.damp(roll, active && activity === 'roll' ? 1 : 0, 12, dt);
      focus = THREE.MathUtils.damp(focus, active ? 1 : 0, 4, dt);
      const depth = distance + target.z * forward.z;
      const yaw = Math.atan2(target.x * forward.z, depth);
      const down = Math.atan2(0.42 - target.y, Math.hypot(depth, target.x));
      gaze = THREE.MathUtils.damp(gaze, THREE.MathUtils.clamp(yaw, -0.7, 0.7), 6, dt);
      pitch = THREE.MathUtils.damp(pitch, THREE.MathUtils.clamp(down, 0, 0.58), 6, dt);
      hands.reset();
      rig.spine.rotateX(0.08 + 0.04 * focus + 0.23 * reach + 0.012 * Math.sin(time * 1.8));
      rig.chest.rotateY(gaze * 0.19);
      rig.head.rotateY(gaze * 0.42 + 0.025 * Math.sin(time * 0.86));
      rig.head.rotateX(0.3 * pitch + 0.06 * focus - 0.14 * reach);
      // Both palms rest on the rail. A player can reach the near edge of
      // this board, but a far-side move must never stretch the arm bones.
      for (const side of ['left', 'right']) {
        const weight = side === 'right' ? reach : 0;
        palm.copy(forward).multiplyScalar(0.405 + weight * 0.28 - distance);
        palm.addScaledVector(right, side === 'right' ? 0.19 - weight * (0.065 + gaze * 0.27) : -0.205);
        palm.y =
          restHeight[side] +
          weight * (0.055 + 0.075 * (1 - weight)) +
          (side === 'right' ? roll * (0.05 + 0.025 * Math.sin(time * 23)) : 0);
        hands.reach(side, palm, rotations[side], false);
      }
      hands.grip('right', 0.07 + 0.45 * roll);
    },
    dispose: hands.dispose
  };
  player.pose(0, 0, false, 'idle', palm);
  restHeight = hands.measureTableRest(0, 0.003);
  return player;
}

export function createArena(
  scene,
  {
    renderer,
    camera,
    low = false,
    playerSeat = 0,
    localRival = false,
    firstPaint,
    opponentName = 'Rival',
    tableColor = '#0f6a2f',
    chairColor = '#8b1538'
  } = {}
) {
  let disposed = false,
    time = 0,
    active = 0;
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const group = new THREE.Group();
  group.name = 'Backgammon table and players';
  const focus = new THREE.Object3D();
  group.add(focus);
  scene.add(group);
  const table = buildTable(group, tableColor, low);
  const distance = [1, -1].map((z) => fit.distance(table.getOuterRadius(new THREE.Vector2(0, z)), z > 0));
  const venue = installTonPlayGramArena(scene, renderer, {
    game: 'Backgammon',
    reflections: !low,
    floorPreset: low ? 'low' : undefined,
    floorY: FLOOR,
    unitsPerMetre: 1,
    radius: (Math.max(...distance) + SNAKE_SEATING.depth / 2) * 1.7,
    tableSize: [2 * TABLE_RADIUS, 2 * TABLE_RADIUS],
    focusObject: () => focus,
    readout: (show) => duelReadout(show, 'You', opponentName, active)
  });
  const { chairTemplate } = buildArenaChair({
    style: 'club',
    width: SNAKE_SEATING.width,
    depth: SNAKE_SEATING.depth,
    floorY: -SEAT_HEIGHT,
    seatY: 0,
    backHeight: SNAKE_SEATING.backHeight,
    seatColor: chairColor,
    legColor: '#1f1f1f'
  });

  // The table, chairs and crowd render immediately. Load each local rig
  // independently so a slow or missing model never blocks play.
  // One verified source per local match. Keep the standard model for
  // network play, data saver, limited devices or a failed rig/texture load.
  let rivals;
  const seats = [TURI_CHARACTER, OPPONENT].map((option, index) => {
    const seat = new THREE.Group();
    seat.name = index ? 'Opponent' : 'Turi';
    seat.position.set(0, FLOOR + SEAT_HEIGHT, (index ? -1 : 1) * distance[index]);
    seat.rotation.y = index ? 0 : Math.PI;
    seat.add(chairTemplate.clone());
    group.add(seat);
    const entry = { last: 0 };
    entry.ready = (async () => {
      if (index && localRival && !low) {
        if (firstPaint) await firstPaint;
        if (disposed) return;
        rivals = loadLocalRivals('backgammon', [1], localRival === true ? undefined : localRival);
      }
      if (index && rivals) {
        await rivals.ready;
        if (disposed) return;
        const detail = rivals.take(1);
        if (detail) {
          try {
            entry.player = seatPlayer(detail.root, seat);
            entry.player.pose(1, time + index, active === index, 'idle', focus.position);
            entry.detailed = true;
            return;
          } catch (error) {
            entry.player?.dispose();
            detachRival(entry.player?.actor);
            entry.player = null;
            console.warn('Keeping standard Backgammon opponent', error);
          }
        }
      }
      const template = await loadSeatedHumanTemplate({
        option,
        renderer,
        targetHeight: fit.playerHeight,
        visualScaleMultiplier: 1,
        createLoader: () => new GLTFLoader(),
        maxAnisotropy: low ? 1 : 4,
        cacheTemplate: false
      });
      if (disposed) return discardSnakeDetailedModel(template);
      entry.template = template;
      entry.player = seatPlayer(template, seat);
      entry.player.pose(1, time + index, active === index, 'idle', focus.position);
    })().catch((error) => {
      if (!disposed) console.warn('Unable to seat Backgammon player', option.id, error);
    });
    return entry;
  });

  const eye = new THREE.Vector3();
  return {
    ready: Promise.all(seats.map((entry) => entry.ready)),
    update(dt = 0, turnSeat, activity = 'idle', target) {
      if (disposed) return;
      active = turnSeat === playerSeat ? 0 : 1;
      if (target) focus.position.copy(target);
      else focus.position.set(0, 0.05, 0);
      time += THREE.MathUtils.clamp(dt, 0, 0.1);
      camera?.getWorldPosition(eye);
      seats.forEach(({ player, last }, index) => {
        if (!player) return;
        // Sight line from the front row of points over the nearest head.
        const depth = eye.z * (index ? -1 : 1);
        player.actor.visible =
          Math.abs(eye.x) > 0.85 || depth < 1 || eye.y - 0.09 > (depth - 0.56) * 1.32;
        if (motion?.matches || !player.actor.visible) return;
        if (time - last < (activity === 'idle' ? 1 / (low ? 12 : 24) : 1 / 60)) return;
        player.pose(time - last, time + index * 2, active === index, activity, focus.position);
        seats[index].last = time;
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      venue.dispose();
      table.dispose();
      seats.forEach(({ player, detailed }) => {
        player?.dispose();
        // The seat owns only its cloned skeleton. The verified source owns
        // the shared materials, mesh buffers and decoded image bitmaps.
        if (detailed) detachRival(player.actor);
      });
      rivals?.dispose();
      // Templates share meshes and textures with their independent skeletons.
      discardSnakeDetailedModel(group, ...seats.map(({ template }) => template));
    }
  };
}
