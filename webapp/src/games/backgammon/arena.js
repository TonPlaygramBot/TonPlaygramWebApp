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
import { duelReadout } from '../shared/arenaReadout.js';
import { installTonPlayGramArena } from '../shared/tonPlayGramArena.js';
import { discardSnakeDetailedModel } from '../snake/detailedOpponent.mjs';

const FLOOR = -0.76;
const SEAT_HEIGHT = 0.46;
const TABLE_RADIUS = 1.01;
const SEAT_DISTANCE = 1.23;
const OPPONENT = {
  id: 'rpm-current',
  modelUrls: [READY_PLAYER_ME_MODEL_URL],
  preserveMaterials: true
};

// Keep the actual octagon and chair spacing. Widen just its fabric inset so
// the case corners sit on felt even at the two narrow diagonal rails.
const octagon = TABLE_SHAPE_OPTIONS.find((shape) => shape.id === 'classicOctagon');
const backgammonTop = {
  ...octagon,
  createShapes(options) {
    const { radius } = options;
    const outline = (scale) => octagon.createShapes({ ...options, radius: radius * scale }).topShape;
    return {
      topShape: outline(1),
      feltShape: outline(0.91),
      rimInnerShape: outline(0.88),
      feltRadius: radius * 0.91
    };
  }
};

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
  const restored = createRestoredSeatedHumanActor(template, seat);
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
  const hands = createSnakeHumanInteraction(actor, { relaxArms: false });
  if (!hands) {
    actor.removeFromParent();
    throw Error('Missing seated hand rig');
  }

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
  return {
    actor,
    pose(dt, time, active, activity, target) {
      const action = active && activity !== 'idle';
      reach = THREE.MathUtils.damp(reach, action ? 1 : 0, 11, dt);
      roll = THREE.MathUtils.damp(roll, active && activity === 'roll' ? 1 : 0, 12, dt);
      focus = THREE.MathUtils.damp(focus, active ? 1 : 0, 4, dt);
      const depth = SEAT_DISTANCE + target.z * forward.z;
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
        palm.copy(forward).multiplyScalar(-0.825 + weight * 0.28);
        palm.addScaledVector(right, side === 'right' ? 0.19 - weight * (0.065 + gaze * 0.27) : -0.205);
        palm.y =
          0.076 +
          weight * (0.055 + 0.075 * (1 - weight)) +
          (side === 'right' ? roll * (0.05 + 0.025 * Math.sin(time * 23)) : 0);
        hands.reach(side, palm, rotations[side], false);
      }
      hands.grip('right', 0.07 + 0.45 * roll);
    },
    dispose: hands.dispose
  };
}

export function createArena(
  scene,
  {
    renderer,
    camera,
    low = false,
    playerSeat = 0,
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
  const venue = installTonPlayGramArena(scene, renderer, {
    game: 'Backgammon',
    reflections: !low,
    floorY: FLOOR,
    unitsPerMetre: 1,
    radius: (SEAT_DISTANCE + 0.27) * 1.7,
    tableSize: [2 * TABLE_RADIUS, 2 * TABLE_RADIUS],
    focusObject: () => focus,
    readout: (show) => duelReadout(show, 'You', opponentName, active)
  });
  const table = buildTable(group, tableColor, low);
  const { chairTemplate } = buildArenaChair({
    style: 'club',
    width: 0.56,
    depth: 0.54,
    floorY: -SEAT_HEIGHT,
    seatY: 0,
    backHeight: 0.48,
    seatColor: chairColor,
    legColor: '#1f1f1f'
  });

  // The table, chairs and crowd render immediately. Load each local rig
  // independently so a slow or missing model never blocks play.
  const seats = [TURI_CHARACTER, OPPONENT].map((option, index) => {
    const seat = new THREE.Group();
    seat.name = index ? 'Opponent' : 'Turi';
    seat.position.set(0, FLOOR + SEAT_HEIGHT, index ? -SEAT_DISTANCE : SEAT_DISTANCE);
    seat.rotation.y = index ? 0 : Math.PI;
    seat.add(chairTemplate.clone());
    group.add(seat);
    const entry = { last: 0 };
    loadSeatedHumanTemplate({
      option,
      renderer,
      targetHeight: 1.78,
      visualScaleMultiplier: 1,
      createLoader: () => new GLTFLoader(),
      maxAnisotropy: low ? 1 : 4,
      cacheTemplate: false
    })
      .then((template) => {
        if (disposed) return discardSnakeDetailedModel(template);
        entry.template = template;
        entry.player = seatPlayer(template, seat);
        entry.player.pose(1, time + index, active === index, 'idle', focus.position);
      })
      .catch((error) => {
        if (!disposed) console.warn('Unable to seat Backgammon player', option.id, error);
      });
    return entry;
  });

  const eye = new THREE.Vector3();
  return {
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
      seats.forEach(({ player }) => player?.dispose());
      // Templates share meshes and textures with their independent skeletons.
      discardSnakeDetailedModel(group, ...seats.map(({ template }) => template));
    }
  };
}
