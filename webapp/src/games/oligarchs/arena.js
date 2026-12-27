import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { TURI_CHARACTER } from '../../config/playerCharacter.js';
import {
  createRestoredSeatedHumanActor,
  loadSeatedHumanTemplate
} from '../../pages/Games/shared/seatedHumanActors.js';
import { LUDO_DICE_TIMING, sampleLudoDiceThrow } from '../../utils/ludoDiceMotion.ts';
import { ludoChairBearing } from '../../utils/ludoSeatLayout.js';
import { applyLudoSeatedHumanPose } from '../../utils/ludoSeatedPose.js';
import { createMurlanStyleTable, makeRoughClothTexture, TABLE_SHAPE_OPTIONS } from '../../utils/murlanTable.js';
import { createRoyalDiceMotion } from '../../utils/royalDiceMotion.ts';
import { resolveSeatedPlayerEyePosition } from '../../utils/seatedPlayerView.ts';
import { createSnakeHumanInteraction } from '../../utils/snakeHumanInteraction.ts';
import { applyWoodTextures, WOOD_FINISH_PRESETS } from '../../utils/woodMaterials.js';
import { buildArenaChair } from '../shared/arenaFurniture.js';
import { boardOctagon, boardSeatDistance, SNAKE_SEATING } from '../shared/boardTableLayout.js';
import { detachRival, loadLocalRivals } from '../shared/localRivals.mjs';
import { installTonPlayGramArena } from '../shared/tonPlayGramArena.js';
import { SHARED_GAME_CAST } from '../tiranastreets-november/street-career/SharedGameCast.ts';
import { activeSeat } from './rules.mjs';
import { discardSnakeDetailedModel } from '../snake/detailedOpponent.mjs';

const FLOOR = -SNAKE_SEATING.tableHeight;
// Leave cloth under all four corners of the 1.38 m square case.
const RADIUS = 1.15;
const oligarchsTop = boardOctagon(TABLE_SHAPE_OPTIONS, 0.945);

export const ROLL_MS = 900,
  DIE_HALF = 0.042;
const RELEASE_MS = 392;
const LANDING = new T.Vector3(0, 0.045 + DIE_HALF, 0.16);

function furniture(group, low) {
  const table = createMurlanStyleTable({
    arena: group,
    tableRadius: RADIUS,
    shapeOption: oligarchsTop,
    tableHeight: 0,
    floorY: FLOOR,
    flushPlayingSurface: true,
    topThicknessScale: 0.58,
    textures: false,
    clothOption: { feltTop: '#152329' }
  });
  const { topWoodMat, rimWoodMat, surfaceMat, brandPlateMaterials } = table.materials;
  brandPlateMaterials[0].color.set('#dfb96a');
  for (const mat of [topWoodMat, rimWoodMat]) {
    mat.color.set('#583426');
    if (typeof document !== 'undefined')
      applyWoodTextures(mat, {
        ...WOOD_FINISH_PRESETS.find((p) => p.id === 'walnut'),
        textureSize: low ? 256 : 512,
        roughnessSize: 128,
        sharedKey: 'oligarchs-walnut',
        repeat: { x: 0.75, y: 1.4 }
      });
  }
  if (typeof document !== 'undefined') {
    surfaceMat.map = makeRoughClothTexture(low ? 128 : 256, '#ffffff', '#dededf', low ? 1 : 4);
    surfaceMat.map.repeat.set(7, 7);
  }
  return table;
}

// A table in metres. Orient each hand against its own chair rather than
// mirroring the north player, which reverses wrists on the two side seats.
function sit(template, chair) {
  const body = createRestoredSeatedHumanActor(template, chair, {
    targetHeight: SNAKE_SEATING.playerHeight,
    visualScaleMultiplier: 1
  });
  if (!body) throw Error('Missing seat rig');
  const { actor, rig } = body;
  applyLudoSeatedHumanPose(rig, 'idle', 1, 0, {}, { idleBreathAmp: 0 });
  chair.updateWorldMatrix(true, true);
  const hips = chair.worldToLocal(rig.hips.getWorldPosition(new T.Vector3()));
  actor.position.y += FLOOR - new T.Box3().setFromObject(actor, true).min.y;
  actor.position.z += -0.065 - hips.z;
  actor.updateMatrixWorld(true);
  const hands = createSnakeHumanInteraction(actor, { relaxArms: false });
  if (!hands) {
    detachRival(actor);
    throw Error('Missing seat hands');
  }
  const distance = Math.hypot(chair.position.x, chair.position.z);
  const { forward } = hands;
  const right = new T.Vector3().crossVectors(forward, T.Object3D.DEFAULT_UP);
  const leftQ = hands.orientation('left', right, forward);
  const rightQ = hands.orientation('right', right.clone().negate(), forward);
  const left = forward.clone().multiplyScalar(0.415 - distance).addScaledVector(right, -0.204).setY(0.073);
  const rest = forward.clone().multiplyScalar(0.404 - distance).addScaledVector(right, 0.186).setY(0.073);
  const palm = new T.Vector3();
  let focus = 0,
    yaw = 0;
  return {
    actor,
    head: rig.head,
    headScale: rig.head.scale.clone(),
    dispose: hands.dispose,
    pose(dt, time, active, target, sample, die) {
      focus = T.MathUtils.damp(focus, active ? 1 : 0, 5, dt);
      const look = Math.atan2(-target.dot(right), distance + target.dot(forward));
      yaw = T.MathUtils.damp(yaw, T.MathUtils.clamp(look, -0.72, 0.72), 7, dt);
      const reach = sample?.reach ?? 0;
      hands.reset();
      rig.spine.rotateX(0.07 + 0.055 * focus + 0.14 * reach + 0.012 * Math.sin(time * 1.7));
      rig.chest.rotateY(0.21 * yaw);
      rig.head.rotateY(0.52 * yaw + 0.021 * Math.sin(time * 0.84));
      rig.head.rotateX(0.11 + 0.07 * focus - 0.12 * reach);
      hands.reach('left', left, leftQ, false);
      palm.copy(rest);
      if (sample) {
        palm.lerp(sample.position, reach);
        palm.y += reach * (DIE_HALF + 0.009) + Math.sin(reach * Math.PI) * 0.062;
        palm.addScaledVector(forward, -0.016 * reach);
      } else {
        palm.addScaledVector(forward, 0.036 * focus);
      }
      hands.reach('right', palm, rightQ, false);
      hands.grip('right', 0.09 + 0.44 * (sample?.grip ?? 0));
      if (sample?.grip > 0 && !sample.released) hands.conformDie('right', die, sample.grip);
    }
  };
}

function startRoll(roll, chair, now) {
  const forward = new T.Vector3(0, 0, 1).applyQuaternion(chair.quaternion);
  const start = chair.position
    .clone()
    .addScaledVector(forward, 0.449)
    .addScaledVector(new T.Vector3().crossVectors(forward, T.Object3D.DEFAULT_UP), 0.17)
    .setY(DIE_HALF);
  return { roll, forward, start, now };
}

// The hand and the held die use the same sample. After release only flight
// writes to the die. Sample the exact release when a background tab resumes.
function animateRoll(action, now, die) {
  const { start, forward, roll } = action;
  const elapsed = now - action.now;
  const t = (elapsed * LUDO_DICE_TIMING.release) / RELEASE_MS;
  const hand = sampleLudoDiceThrow(t, start, forward, DIE_HALF * 2);
  if (!hand.released) die.position.copy(hand.position);
  else {
    if (!action.flight) {
      die.position.copy(
        sampleLudoDiceThrow(LUDO_DICE_TIMING.release, start, forward, DIE_HALF * 2).position
      );
      die.userData.setValue(roll.value, { immediate: false });
      action.flight = createRoyalDiceMotion(die, die.position, LANDING, {
        startedAt: action.now + RELEASE_MS,
        duration: ROLL_MS - RELEASE_MS,
        height: 0.155,
        target: die.userData.targetQuaternion
      });
    }
    if (action.flight.update(now)) die.userData.setValue(roll.value);
  }
  return hand;
}

export function createArena(scene, { renderer, camera, low = false, seat = 0, die }) {
  let closed = false,
    active = seat,
    current,
    action,
    clock = 0,
    labels = [];
  const group = new T.Group(),
    focus = new T.Object3D();
  group.name = 'Oligarchs table';
  scene.add(group);
  group.add(focus);
  const venue = installTonPlayGramArena(scene, renderer, {
    game: 'OLIGARCHS',
    floorY: FLOOR,
    reflections: !low,
    floorPreset: low ? 'low' : undefined,
    unitsPerMetre: 1,
    radius: (RADIUS + SNAKE_SEATING.depth + 0.055) * 1.7,
    tableSize: [2 * RADIUS, 2 * RADIUS],
    focusObject: () => focus,
    readout: (show) =>
      show(
        labels[active] ?? 'PLAYER',
        active + 1,
        current?.winner != null ? 'WIN' : 'CASH',
        current?.players[active].cash,
        0
      )
  });
  const table = furniture(group, low);
  const { chairTemplate } = buildArenaChair({
    style: 'club',
    width: SNAKE_SEATING.width,
    depth: SNAKE_SEATING.depth,
    seatY: 0,
    floorY: -SNAKE_SEATING.seatY,
    backHeight: SNAKE_SEATING.backHeight,
    seatColor: '#642335',
    legColor: '#292425'
  });
  const entries = [0, 1, 2, 3].map((slot) => {
    const index = (slot + seat) % 4;
    const bearing = ludoChairBearing((4 - slot) % 4, 4);
    const chair = new T.Group();
    chair.name = 'Oligarchs seat ' + index;
    const direction = new T.Vector3(Math.cos(bearing), 0, Math.sin(bearing));
    const distance = boardSeatDistance(table, direction, slot === 0);
    chair.position.copy(direction).multiplyScalar(distance).setY(FLOOR + SNAKE_SEATING.seatY);
    chair.rotation.y = -Math.PI / 2 - bearing;
    chair.add(chairTemplate.clone());
    group.add(chair);
    return { index, slot, chair, distance, last: -1 };
  });
  const templates = [];
  // Slot zero belongs to this client for every network seat. Start at the
  // chair while the model loads, then sample its neutral eyes exactly once.
  const localEye = entries[0].chair.position.clone().setY(0.53);
  localEye.z -= 0.12;
  const load = async (option) => {
    const model = await loadSeatedHumanTemplate({
      option,
      renderer,
      createLoader: () => new GLTFLoader(),
      cacheTemplate: false,
      targetHeight: SNAKE_SEATING.playerHeight,
      visualScaleMultiplier: 1,
      maxAnisotropy: low ? 1 : 4
    });
    if (closed) {
      discardSnakeDetailedModel(model);
      return null;
    }
    templates.push(model);
    return model;
  };
  // Use Ludo's verified, budgeted loader in order. The scene stays playable
  // while seats arrive, even if a rig or its compressed texture fails.
  const rivals = low ? null : loadLocalRivals('oligarchs', [1, 2, 3]);
  const attach = (entry, model) => {
    if (!model || closed) return;
    entry.body = sit(model, entry.chair);
    if (entry.slot === 0) resolveSeatedPlayerEyePosition(entry.body.head, LANDING, localEye);
    entry.body.pose(1, clock, entry.index === active, focus.position);
  };
  function seatRivals() {
    for (const entry of entries) {
      if (entry.slot === 0 || entry.body) continue;
      const next = rivals?.take(entry.slot);
      if (next) {
        try {
          attach(entry, next.root);
        } catch (error) {
          console.warn('Oligarchs rival rig', error);
        }
      }
    }
  }
  const ready = Promise.all(
    [
      load(TURI_CHARACTER).then((model) => attach(entries[0], model)),
      (async () => {
        await rivals?.ready;
        if (closed) return;
        seatRivals();
        const missing = entries.slice(1).filter((e) => !e.body);
        if (missing.length) {
          // Compact Tirana variants use the RPM skeleton and authored face and
          // wardrobe differences. Never fill two seats from one GLB.
          const pool = SHARED_GAME_CAST.filter((o) => o.id.startsWith('tirana-citizen-'));
          for (const entry of missing) {
            if (closed) break;
            const [citizen] = pool.splice(Math.floor(Math.random() * pool.length), 1);
            try {
              attach(
                entry,
                await load({ id: citizen.id, modelUrls: [citizen.url], preserveMaterials: true })
              );
            } catch (error) {
              if (!closed) console.warn('Oligarchs seat', error);
            }
          }
        }
      })()
    ].map((task) =>
      task.catch((error) => {
        if (!closed) console.warn('Oligarchs player', error);
      })
    )
  );
  return {
    ready,
    localEye,
    get rolling() {
      return !!action;
    },
    update(now, dt, game, target, names, reduced = false, seated = false) {
      if (closed) return;
      const roll = game.lastRoll;
      if (!current || current.lastRoll?.id !== roll?.id) {
        action =
          current && roll && !reduced
            ? startRoll(roll, entries[(roll.seat - seat + 4) % 4].chair, now)
            : null;
        if (!action) {
          die.position.copy(LANDING);
          die.userData.setValue(roll?.value || 1);
        }
      }
      current = game;
      labels = names ?? labels;
      clock += dt;
      if (rivals) seatRivals();
      const sample = action && animateRoll(action, reduced ? action.now + ROLL_MS : now, die);
      if (action && (reduced || now - action.now >= ROLL_MS)) action = null;
      active = action?.roll.seat ?? game.winner ?? activeSeat(game) ?? game.turn;
      focus.position.copy(action ? die.position : target);
      for (const entry of entries) {
        const { body, index, chair, last } = entry;
        if (!body) continue;
        const depth =
          (camera.position.x * chair.position.x + camera.position.z * chair.position.z) / entry.distance;
        // Match the seated games' first person rig. Keep hands and sleeves
        // visible through the throw and restore the head in the other views.
        const self = seated && entry.slot === 0;
        if (entry.slot === 0) body.head.scale.copy(body.headScale).multiplyScalar(self ? 0.001 : 1);
        body.actor.visible = self || depth < 1 || camera.position.y - 0.085 > (depth - 0.64) * 1.42;
        if (reduced || !body.actor.visible) continue;
        const tossing = action && index === active;
        if (!tossing && clock - last < 1 / (low ? 9 : 16)) continue;
        body.pose(
          clock - last,
          clock + 2 * index,
          index === active,
          focus.position,
          tossing ? sample : null,
          die
        );
        entry.last = clock;
      }
    },
    dispose() {
      if (closed) return;
      closed = true;
      venue.dispose();
      table.dispose();
      for (const { body } of entries) {
        body?.dispose();
        // Shared detail loader owns this model's mesh and map resources.
        if (body?.actor.userData.arenaDetail) detachRival(body.actor);
      }
      rivals?.dispose();
      discardSnakeDetailedModel(group, ...templates);
    }
  };
}
