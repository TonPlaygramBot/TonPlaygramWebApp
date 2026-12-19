import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../../../config/playerCharacter.js';
import { humanoidBones, solveHumanoidLimb } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';
import { createOpponent } from './texasOpponents.js';
import { releaseModel } from './texasSeatAssets.js';

// The same bundled Ready Player Me rig used by Checkers/Chess. Ludo and
// Snake use the uncompressed variant. Don't substitute the athlete bodies.
export const ARENA_BOARD_HUMAN_URL = '/assets/table-tennis/chess-human.glb';
// Uniform silhouette calibration in the 76 cm Arena table unit. Keep the
// opponent visibly larger in the existing portrait camera. Turi's wider
// build keeps his own stature and his seated pelvis height.
export const ARENA_BOARD_HUMAN_HEIGHT = 2.48;
const TURI_SEATED_STATURE = 2.40;
const CUSHION_HEIGHT = 0.46;
const opponents = [
  { id: 'arena-board-classic', build: 1, preserveMaterials: true, garmentTint: null },
  { id: 'arena-board-slate', build: 1, preserveMaterials: true, garmentTint: 0xb7c6df },
  { id: 'arena-board-walnut', build: 1, preserveMaterials: true, garmentTint: 0xd2b7a2 }
];
const local = { id: 'turi', build: 1, preserveMaterials: true };
const v = () => new T.Vector3();
const q = () => new T.Quaternion();
const step = (t, a, b) => T.MathUtils.smoothstep(t, a, b);
export const TABLE_CARD_RELEASE = 0.48;
const PASS_DURATION_MS = 680;
const PASS_CONTACT_PHASE = 0.51;
const PASS_KNUCKLE_X = -0.19;
const PASS_KNUCKLE_DEPTH = 0.56;
const release = TABLE_CARD_RELEASE;
const grip = 0.2;
const land = 0.89;

// The actor and the real in-game piece share this timeline. No duplicate
// meshes, hidden card faces or completion callbacks are needed.
export function placementPoint(move, t, out) {
  const { from, pick, launch, to, slide, arc } = move;
  if (move.packet && t < release) {
    if (t <= grip) return out.lerpVectors(from, pick, step(t, 0, grip));
    return placementPoint(move.packet, t, out).add(move.packetOffset);
  }
  if (t <= grip) return out.lerpVectors(from, pick, step(t, 0, grip));
  if (t < release) {
    const u = step(t, grip, release);
    out.lerpVectors(pick, launch, u);
    out.y += Math.sin(u * Math.PI) * arc * 0.6;
    return out;
  }
  if (t < land) {
    const u = (t - release) / (land - release);
    out.lerpVectors(launch, slide, u);
    out.y += 4 * u * (1 - u) * arc;
    return out;
  }
  return out.lerpVectors(slide, to, step(t, land, 1));
}

// The two bundled skins do not use the same flexion axis for each phalanx.
// Calibrate once against the uncurled palm, not Euler X in the authored frame.
export function createTableFingerBend(bones, side) {
  const key = side + 'hand';
  const hand = bones.get(key);
  if (!hand) return () => {};
  const position = (joint) => joint?.getWorldPosition(v());
  const wrist = position(hand), index = position(bones.get(key + 'index1'));
  const middle = position(bones.get(key + 'middle1'));
  const pinky = position(bones.get(key + 'pinky1'));
  const thumb = position(bones.get(key + 'thumb3'));
  const palm = middle && index && pinky
    ? middle.clone().sub(wrist).cross(index.clone().sub(pinky)).normalize()
    : null;
  if (palm && thumb?.sub(wrist).dot(palm) < 0) palm.negate();

  const joints = [];
  for (const digit of ['thumb', 'index', 'middle', 'ring', 'pinky']) {
    for (let segment = 1; segment <= 3; segment++) {
      const joint = bones.get(key + digit + segment);
      if (!joint) continue;
      const next = bones.get(key + digit + (segment + 1));
      const previous = bones.get(key + digit + (segment - 1));
      const axis = v();
      if (palm?.lengthSq()) {
        const point = position(joint);
        const forward = next ? position(next).sub(point) : previous ? point.sub(position(previous)) : null;
        // Thumb opposition steers its tip towards the index rather than
        // curling as if the thumb had the same hinge as the other digits.
        const direction = digit === 'thumb' && index
          ? index.clone().sub(position(joint)).normalize().addScaledVector(palm, 0.4)
          : palm;
        if (forward) axis.crossVectors(forward.normalize(), direction);
      }
      if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
      else axis.applyQuaternion(joint.getWorldQuaternion(q()).invert()).normalize();
      joints.push({
        joint, digit, axis,
        rest: joint.quaternion.clone().normalize(),
        weight: digit === 'thumb' ? [0.17, 0.11, 0.085][segment - 1] : [0.14, 0.26, 0.20][segment - 1]
      });
    }
  }
  const bend = q();
  return (curl, pinch) => {
    const fist = pinch?.fist ?? 0;
    for (const f of joints) {
      const amount = pinch ? (f.digit === 'thumb' || f.digit === 'index' ? pinch[f.digit] : pinch.support) : curl;
      f.joint.quaternion.copy(f.rest).multiply(
        bend.setFromAxisAngle(f.axis, f.weight * T.MathUtils.clamp(amount, -0.25, 2.1) * (1 + fist * (f.digit === 'thumb' ? .32 : .84)))
      );
    }
  };
}

// Orient the knuckles along a table-space direction after each elbow solve.
// Compute axes from bind data to support the different hands on the four skins.
function armFor(root, bones, side, frame) {
  const hand = bones.get(side + 'hand'),
    knuckle = bones.get(side + 'handmiddle1');
  const dir = knuckle ? hand.worldToLocal(knuckle.getWorldPosition(v())).normalize() : null;
  const wristToGrip = knuckle
    ? T.MathUtils.clamp(
      frame.worldToLocal(hand.getWorldPosition(v())).distanceTo(frame.worldToLocal(knuckle.getWorldPosition(v()))),
      .035, .14
    )
    : .094;
  const joints = ['arm', 'forearm', 'hand'].map((key) => bones.get(side + key));
  const rests = joints.map((j) => j.quaternion.clone().normalize());
  const flex = createTableFingerBend(bones, side);
  const target = v(),
    direction = v(),
    parent = q(),
    delta = q(),
    world = q(),
    roll = q();
  return (contact, axis, curl, pinch) => {
    for (let i = 0; i < joints.length; i++) joints[i].quaternion.copy(rests[i]);
    target.copy(contact).addScaledVector(axis, -wristToGrip);
    solveHumanoidLimb(root, bones, side, frame.localToWorld(target));
    if (dir) {
      hand.getWorldQuaternion(world);
      direction.copy(dir).applyQuaternion(world);
      target.copy(axis).transformDirection(frame.matrixWorld);
      world.premultiply(delta.setFromUnitVectors(direction, target));
      // Roll around the contact axis, keeping the solved wrist position.
      if (pinch) world.premultiply(roll.setFromAxisAngle(target, pinch.wristRoll));
      hand.quaternion
        .copy(hand.parent.getWorldQuaternion(parent).invert().multiply(world))
        .normalize();
    }
    flex(curl, pinch);
  };
}

function poseActor(entry, tile, knockOnPass) {
  const { root, bones } = entry.actor;
  const { frame, index } = entry;
  const head = bones.get('head'),
    spine = bones.get('spine');
  const baseHead = head.rotation.clone(),
    baseSpine = spine.rotation.clone();
  const left = armFor(root, bones, 'left', frame),
    right = armFor(root, bones, 'right', frame);
  const leftAxis = new T.Vector3(-0.72, 0.42, 0.48).normalize();
  const rightAxis = new T.Vector3(0.72, 0.42, 0.48).normalize();
  const launchAxis = new T.Vector3(0.22, -0.35, 0.9).normalize();
  const knockAxis = new T.Vector3(0.58, 0.12, 0.81).normalize();
  // Seat frames are normalized to a .76-high table and a .46 cushion.
  // The original Turi and RPM knuckles have different skin offsets
  // from their middle-finger pivot. Keep the outer knuckle at the felt.
  const knockContact = new T.Vector3(PASS_KNUCKLE_X, entry.isLocal ? (tile ? 0.419 : 0.423) : 0.400, PASS_KNUCKLE_DEPTH);
  const tileGrip = { wristRoll: 0, thumb: 0, index: 0, support: 0 };
  const passGrip = { wristRoll: 0, thumb: 0, index: 0, support: 0, fist: 0 };
  const rest = v(),
    point = v(),
    gripTarget = v(),
    dir = v();
  const handStyle = entry.handStyle;
  let previousTime, attention = 0;
  return (now, active, still) => {
    const move = entry.action;
    const phase = move ? T.MathUtils.clamp((now - move.at) / move.duration, 0, 1) : 0;
    const reach = move && !still ? step(phase, 0, 0.42) * (1 - step(phase, 0.56, 1)) : 0;
    const holding = move && !still ? step(phase, 0.08, grip) * (1 - step(phase, release, 0.58)) : 0;
    const breathing = still ? 0 : Math.sin(now * 0.0019 + index * 2) * 0.012;
    const pass = move?.type === 'PASS';
    const passMotion = knockOnPass && pass && !still;
    const knockReach = passMotion ? step(phase, 0, 0.35) * (1 - step(phase, 0.58, 1)) : 0;
    const tap = passMotion ? step(phase, 0.35, PASS_CONTACT_PHASE) * (1 - step(phase, PASS_CONTACT_PHASE, 0.63)) : 0;
    const glance = passMotion ? step(phase, 0, 0.19) * (1 - step(phase, 0.24, 0.58)) : 0;
    const play = move?.type === 'PLAY';
    const side = entry.isLocal ? -1 : 1;
    if (!tile || still || previousTime === undefined || now < previousTime) attention = Number(active);
    else attention = T.MathUtils.damp(attention, Number(active), 11, Math.min((now - previousTime) / 1000, 0.1));
    previousTime = now;
    head.rotation.x = baseHead.x + 0.24 + breathing - 0.075 * attention - 0.115 * reach + 0.17 * glance;
    head.rotation.y =
      baseHead.y +
      (still ? 0 : 0.085 * Math.sin(now * 0.00076 + index * 1.3)) +
      0.12 * reach * side - 0.065 * knockReach;
    spine.rotation.x = baseSpine.x + 0.093 + breathing + 0.046 * attention + 0.2 * reach;
    spine.rotation.y = baseSpine.y + 0.096 * reach - 0.035 * knockReach;
    // The left hand braces the fan or the end of the rack. The right hand
    // travels to the selected piece, carries it, then opens on release.
    const gripRest = handStyle && !entry.isLocal ? handStyle.rest(entry.span, entry.handCount) : null;
    const span = gripRest?.x ?? entry.span;
    const height = gripRest?.y ?? (tile ? 0.394 : 0.373);
    const slot = gripRest?.z ?? (tile ? 0.392 : 0.306);
    left(rest.set(span, height, slot), leftAxis, gripRest?.curl ?? 0.8);
    rest.set(-span, height, slot);
    point.copy(rest);
    if (play && !still) {
      if (phase < grip) {
        point.lerp(gripTarget.copy(move.pick).applyMatrix4(entry.inverse), step(phase, 0, grip));
      } else {
        placementPoint(move, Math.min(phase, release), point).applyMatrix4(entry.inverse);
        point.lerp(rest, step(phase, 0.55, 1));
      }
      const touch = step(phase, 0, grip) * (1 - step(phase, 0.55, 1));
      point.y -= (tile ? 0.018 : 0.046) * touch;
      point.z -= (tile ? 0.037 : 0.018) * touch;
    } else if (move?.catchPoint && !still) {
      const intercept = move.incoming
        ? step(phase, .36, .72) * (1 - step(phase, .92, 1))
        : step(phase, .36, .75) * (1 - step(phase, .92, 1));
      if (move.incoming) {
        // Approach the rack first; take over from the *current* tile only
        // when it is close enough to catch. Fingers follow into the slot.
        gripTarget.copy(move.incoming).applyMatrix4(entry.inverse);
        gripTarget.x = T.MathUtils.clamp(gripTarget.x, -.28, .185);
        gripTarget.y = T.MathUtils.clamp(gripTarget.y, .36, .515);
        gripTarget.z = T.MathUtils.clamp(gripTarget.z, .32, .56) - .044;
        gripTarget.y -= .022;
        gripTarget.lerp(move.catchPoint, 1 - step(phase, .60, .72));
        point.lerp(gripTarget, intercept);
      } else {
        point.lerp(move.catchPoint, intercept);
        point.y += .063 * intercept * (1 - step(phase, .74, .94));
      }
    } else if (passMotion && move.tableReachBlocked) {
      // Do not press the wrist through a high table accessory or reach off
      // the visible model. A small fist acknowledgment stays by the rack.
      point.y += .065 * knockReach;
      point.z += .035 * knockReach;
    } else if (passMotion) {
      // Lead with the elbow into a raised relaxed fist, tap the rail once,
      // rebound briefly, then reverse the same path back to the rack.
      point.lerp(gripTarget.set(
        knockContact.x,
        knockContact.y + (move.knockSurface?.rise ?? 0) + 0.085 * (1 - tap),
        move.knockSurface?.depth ?? knockContact.z
      ), knockReach);
    } else if (move && !still) {
      point.y += (pass ? -0.057 : 0.087) * reach;
      point.z += (pass ? 0.09 : 0.128) * reach;
    }
    dir
      .copy(rightAxis)
      .lerp(launchAxis, (pass && knockOnPass) || (tile && still) ? 0 :
        step(phase, grip, release) * (1 - step(phase, 0.62, 1)))
      .lerp(knockAxis, knockReach * (move?.tableReachBlocked ? .30 : 1))
      .normalize();
    const catchCurl = move?.incoming && !still
      ? .88 * step(phase, .63, .75) * (1 - step(phase, .92, 1))
        - .24 * step(phase, .36, .56) * (1 - step(phase, .63, .75))
      : 0;
    const curl = 0.47 + holding * 0.88 - reach * 0.28 + catchCurl;
    let pinch = play && !still && !entry.isLocal ? handStyle?.pinch?.(phase, grip, release) : null;
    if (tile && play && !still) {
      // Spread the pickup digits during approach, close before the tile
      // leaves its rack, and soften the remaining fingers after release.
      const preshape = step(phase, 0, 0.085) * (1 - step(phase, 0.1, grip));
      const close = step(phase, 0.11, grip) * (1 - step(phase, release, 0.59));
      const open = step(phase, release, 0.57) * (1 - step(phase, 0.57, 0.78));
      tileGrip.thumb = 0.47 + close * 1.16 - 0.56 * preshape - 0.34 * open;
      tileGrip.index = 0.47 + close * 0.94 - 0.52 * preshape - 0.39 * open;
      tileGrip.support = 0.47 + close * 0.27;
      tileGrip.wristRoll = -0.055 * close + 0.085 * open;
      pinch = tileGrip;
    }
    if (knockReach > 0) {
      // Distribute the motion along the existing shoulder/elbow IK chain.
      // Don't roll the wrist to mimic a fist; flex the mapped digits instead.
      passGrip.wristRoll = 0;
      passGrip.fist = knockReach;
      passGrip.thumb = T.MathUtils.lerp(curl, 1.62, knockReach);
      passGrip.index = T.MathUtils.lerp(curl, 2.1, knockReach);
      passGrip.support = T.MathUtils.lerp(curl, 2.1, knockReach);
      pinch = passGrip;
    }
    right(point, dir, curl, pinch);
    if (phase >= 1) entry.action = null;
  };
}

// Legacy GLBs have arbitrary origins. Fit detached models to the same
// cushion height and horizontal centre as a procedural arena chair.
export function fitSeatModel(chair, tableHeight, wrapperScale = { x: 1, y: 1, z: 1 }) {
  const bounds = new T.Box3().setFromObject(chair);
  const centre = bounds.getCenter(v());
  const probe = new T.Raycaster(
    new T.Vector3(centre.x, bounds.max.y + 1, centre.z + (bounds.max.z - centre.z) * 0.18),
    new T.Vector3(0, -1, 0)
  );
  const pad = probe
    .intersectObject(chair, true)
    .find((hit) => hit.point.y < T.MathUtils.lerp(bounds.min.y, bounds.max.y, 0.7));
  const height = pad ? pad.point.y - bounds.min.y : (bounds.max.y - bounds.min.y) * 0.42;
  const scale = (0.46 * tableHeight) / 0.76 / Math.max(height, 0.12);
  const factor = new T.Vector3(
    scale / wrapperScale.x,
    scale / wrapperScale.y,
    scale / wrapperScale.z
  );
  chair.scale.multiply(factor);
  chair.position.sub(centre.setY(bounds.min.y)).multiply(factor);
}

// Record shoe geometry from the standing bind pose rather than imposing one
// ankle lift/toe angle on rigs with different boots and bone axes. The precise
// mesh bounds are already needed for stature; read them just once per source.
function measureStandingActor(source) {
  source.updateMatrixWorld(true);
  const { min, max } = new T.Box3().setFromObject(source, true);
  const height = max.y - min.y;
  if (!Number.isFinite(height) || height < .01) throw new Error('Invalid board human height');
  const bones = humanoidBones(source);
  const feet = ['left', 'right'].map((side) => {
    const foot = bones.get(side + 'foot');
    const hip = bones.get(side + 'upleg');
    const pelvis = bones.get('hips');
    if (!foot || !hip || !pelvis) return { side };
    return {
      side,
      lift: foot.getWorldPosition(v()).y - min.y,
      stance: hip.getWorldPosition(v()).x - pelvis.getWorldPosition(v()).x,
      rotation: foot.getWorldQuaternion(q())
    };
  });
  return { height, feet };
}

function plantSeatedFeet(actor, frame, fit, scale, isLocal, ankleAdvance = 0) {
  const frameRotation = frame.getWorldQuaternion(q());
  const point = v();
  // Leave knee clearance below the table when the larger cast sits. The
  // two original skeletons have different shin lengths and boot weights.
  const ankleZ = (isLocal ? .70 : .91) + ankleAdvance;
  for (const { side, lift, stance, rotation } of fit.feet) {
    const sign = side === 'left' ? 1 : -1;
    const spacing = Number.isFinite(stance)
      ? T.MathUtils.clamp(Math.abs(stance) * scale + .014, .11, .17)
      : .125;
    const ankle = Number.isFinite(lift) ? lift * scale : .10;
    const bootSkinCorrection = isLocal ? .005 : 0;
    point.set(sign * spacing, ankle - CUSHION_HEIGHT + bootSkinCorrection, ankleZ);
    solveHumanoidLimb(actor.root, actor.bones, side, frame.localToWorld(point), true);
    const foot = actor.bones.get(side + 'foot');
    if (!foot || !rotation) continue;
    foot.quaternion.copy(
      foot.parent.getWorldQuaternion(q()).invert().multiply(frameRotation).multiply(rotation)
    ).normalize();
  }
}

export function createTablePlayers({
  parent,
  chairs,
  human,
  tableHeight,
  kind,
  handStyle = null,
  actorStature = null,
  seatedAnkleAdvance = null,
  onPassKnock = null,
  getPassSurfaces = null,
  deferLocal = true,
  load = async (url) => (await new GLTFLoader().loadAsync(url)).scene,
  motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
}) {
  const tile = kind === 'domino',
    shouldKnock = tile || kind === 'murlan',
    unit = tableHeight / 0.76;
  let closed = false,
    opponent = 0;
  const sources = new Set();
  const templates = new Map();
  const standingFits = new WeakMap();
  function loadTemplate(url) {
    if (templates.has(url)) return templates.get(url);
    const pending = Promise.resolve(load(url)).then((source) => {
      if (closed) {
        releaseModel(source);
        return null;
      }
      sources.add(source);
      standingFits.set(source, measureStandingActor(source));
      return source;
    }).catch((error) => {
      templates.delete(url);
      throw error;
    });
    templates.set(url, pending);
    return pending;
  }
  const seats = chairs.map((chair, index) => {
    const isLocal = index === human;
    const theme = isLocal ? local : opponents[opponent++ % opponents.length];
    const frame = new T.Group();
    frame.name = 'Table player · ' + index;
    frame.position.copy(chair.position);
    frame.position.y = unit * CUSHION_HEIGHT;
    frame.quaternion.copy(chair.quaternion);
    frame.scale.setScalar(unit);
    frame.updateMatrix();
    parent.add(frame);
    const entry = {
      index,
      frame,
      isLocal,
      handStyle,
      inverse: frame.matrix.clone().invert(),
      span: 0.105,
      action: null,
      last: -1
    };
    entry.mount = () =>
      loadTemplate(isLocal ? TURI_MODEL_URL : ARENA_BOARD_HUMAN_URL)
        .then((source) => {
          if (closed || !source) return;
          const fit = standingFits.get(source);
          // Optional scene presentation only: seating, IK targets and real pieces
          // remain in the original fixed 76 cm frame (including default callers).
          const customStature = isLocal ? actorStature?.local : actorStature?.opponent;
          const stature = Number.isFinite(customStature) && customStature > 0
            ? customStature
            : isLocal ? TURI_SEATED_STATURE : ARENA_BOARD_HUMAN_HEIGHT;
          const scale = stature / fit.height;
          const actor = createOpponent(source, theme, {
            scale,
            inward: -0.042,
            pelvisLift: isLocal ? 0.189 : 0.108
          });
          actor.root.name = 'Arena · ' + theme.id;
          actor.root.userData.boardHumanModel = isLocal ? TURI_MODEL_URL : ARENA_BOARD_HUMAN_URL;
          if (theme.garmentTint) actor.root.traverse((mesh) => {
            if (!mesh.isMesh || !/Outfit_(?:Top|Bottom)/.test(mesh.name)) return;
            const cloneTint = (material) => {
              const copy = material.clone();
              copy.color?.multiply(new T.Color(theme.garmentTint));
              return copy;
            };
            mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cloneTint) : cloneTint(mesh.material);
          });
          entry.actor = actor;
          frame.add(actor.root);
          // Keep the card/tile frame untouched; only solve the legs under the
          // original cushion. Rig-specific sole height prevents floor clipping.
          const advance = isLocal ? seatedAnkleAdvance?.local : seatedAnkleAdvance?.opponent;
          plantSeatedFeet(actor, frame, fit, scale, isLocal, Number.isFinite(advance) ? advance : 0);
          entry.pose = poseActor(entry, tile, shouldKnock);
          entry.pose(0, false, true);
          return actor;
        })
        .catch((error) => {
          if (!closed) console.warn('Seated character unavailable', theme.id, error);
        });
    // Avoid fetching Turi for a first-person seat behind the portrait camera.
    if (!isLocal || !deferLocal) entry.ready = entry.mount();
    return entry;
  });
  const eye = v();
  function update(now, camera, current, overhead = false) {
    if (closed) return;
    if (camera) parent.worldToLocal(camera.getWorldPosition(eye));
    const tick = Math.floor(now * 0.024);
    for (const seat of seats) {
      const { frame } = seat;
      // The portrait self-view owns a large touch hand. Hide a near-side
      // body while looking through it, including when orbiting the table.
      const depth = eye.x * frame.position.x + eye.z * frame.position.z;
      frame.visible =
        !overhead &&
        (!camera ||
          depth < 0.76 * Math.hypot(eye.x, eye.z) * Math.hypot(frame.position.x, frame.position.z));
      if (frame.visible && !seat.ready) seat.ready = seat.mount();
      const action = seat.action;
      if (action?.type === 'PASS' && now >= action.at + action.duration * PASS_CONTACT_PHASE) {
        // Fire exactly once when contact is sampled, even for an occluded seat.
        // Don't replay an old knock after backgrounding or returning to 3D.
        if (shouldKnock && !action.tableReachBlocked && !action.knockHeard && now < action.at + action.duration) {
          action.knockHeard = true;
          onPassKnock?.(seat.index);
        }
        if (now >= action.at + action.duration && (!seat.pose || !frame.visible)) seat.action = null;
      }
      if (!seat.pose || !frame.visible || (!seat.action && tick === seat.last)) continue;
      seat.last = tick;
      seat.pose(now, current === seat.index, !!motion?.matches);
    }
  }
  function prepareHand(index, count) {
    const seat = seats[index];
    if (!seat || !handStyle) return;
    seat.span = handStyle.span(count);
    seat.handCount = count;
  }
  function slot(index, i, count, out) {
    const seat = seats[index];
    if (!seat || seat.isLocal) return null;
    if (handStyle) {
      prepareHand(index, count);
      const { x, y, z, roll, pitch, scale } = handStyle.slot(i, count);
      out.set(x, y, z).applyMatrix4(seat.frame.matrix);
      return { roll, pitch, scale: scale * unit };
    }
    const s = count > 1 ? i / (count - 1) - 0.5 : 0;
    const span = tile ? Math.min(0.63, (count - 1) * 0.094) : Math.min(0.266, (count - 1) * 0.027);
    seat.span = tile ? Math.max(0.064, span * 0.5 + 0.055) : Math.max(0.06, span * 0.45);
    out.set(s * span, tile ? 0.394 : 0.422 - s * s * 0.092, tile ? 0.475 : 0.345 + 0.004 * i);
    out.applyMatrix4(seat.frame.matrix);
    return {
      roll: tile ? 0 : -s * 0.88,
      scale: unit * (tile ? Math.min(0.71, 4.72 / Math.max(1, count - 1)) : 0.41)
    };
  }
  function receive(index, end, at, duration, incoming) {
    const seat = seats[index];
    if (!seat || seat.isLocal || closed || motion?.matches) return false;
    const current = seat.action;
    // Batched tiles overlap in flight. Do not pull the wrist off the first
    // tile before contact, or overwrite an active placement or pass.
    if (incoming && current && current.at + current.duration * .92 > at + duration * .36) {
      return false;
    }
    const catchPoint = end.clone().applyMatrix4(seat.inverse);
    catchPoint.x = T.MathUtils.clamp(catchPoint.x, -.25, .18);
    catchPoint.z -= .07;
    seat.action = { type: 'DRAW', at, duration, catchPoint, incoming };
    return true;
  }

  const knockRay = new T.Raycaster();
  const knockOrigin = v(), hitNormal = v();
  const downward = new T.Vector3(0, -1, 0);
  function measureKnockRail(seat) {
    const surfaces = getPassSurfaces?.();
    if (!surfaces?.length) return undefined;
    // Probe the actual visible table edge once per gesture, not per frame.
    // The side of the closed fist that reaches lowest sits slightly nearer
    // the player than the middle knuckle / IK target.
    for (const surface of surfaces) surface.updateWorldMatrix(true, true);
    knockRay.far = .37 * unit;
    for (const depth of [PASS_KNUCKLE_DEPTH, .61, .66, .71, .76]) {
      seat.frame.localToWorld(knockOrigin.set(PASS_KNUCKLE_X - .015, .30, depth - .025));
      const datum = knockOrigin.y;
      knockOrigin.y += .32 * unit;
      knockRay.set(knockOrigin, downward);
      for (const hit of knockRay.intersectObjects(surfaces, true)) {
        let visible = true;
        for (let o = hit.object; o; o = o.parent) {
          if (!o.visible) { visible = false; break; }
        }
        if (!visible || !hit.face?.normal) continue;
        hitNormal.copy(hit.face.normal).transformDirection(hit.object.matrixWorld);
        if (hitNormal.y < .55) continue;
        const rise = (hit.point.y - datum) / unit + .003;
        // Try the next inward point, never a lower surface through the
        // first visible obstruction on this ray.
        if (rise < -.02 || rise > .16) break;
        return { rise, depth };
      }
    }
    return null;
  }
  function gesture(index, type, at) {
    const seat = seats[index];
    if (!seat || closed || type === 'PLAY') return;
    const current = seat.action;
    if (type === 'PASS' && current?.type === 'PASS' && current.at + current.duration > at) return;
    if (type === 'PASS') {
      const knockSurface = shouldKnock ? measureKnockRail(seat) : undefined;
      seat.action = { type, at, duration: PASS_DURATION_MS, knockSurface, tableReachBlocked: knockSurface === null };
    } else {
      seat.action = { type, at, duration: 810 };
    }
  }
  function begin(index, from, to, at, duration, offset = 0) {
    const seat = seats[index];
    if (!seat || closed || motion?.matches || (seat.isLocal && !seat.frame.visible)) return null;
    // Keep an oversized touch card or the far end of a long rack within
    // the visible reach of the wrist before the carry starts.
    const pick = from.clone().applyMatrix4(seat.inverse);
    pick.x = T.MathUtils.clamp(pick.x, -0.28, 0.185);
    pick.y = T.MathUtils.clamp(pick.y, 0.4, handStyle ? 0.488 : 0.468);
    pick.z = T.MathUtils.clamp(pick.z, 0.32, 0.466);
    pick.applyMatrix4(seat.frame.matrix);
    const launch = new T.Vector3(-0.06 + offset * 0.029, tile ? 0.428 : 0.495, 0.562).applyMatrix4(
      seat.frame.matrix
    );
    const slide = to
      .clone()
      .addScaledVector(v().subVectors(launch, to).setY(0).normalize(), tile ? 0.048 : 0.088);
    const move = {
      type: 'PLAY',
      at,
      duration,
      from,
      pick,
      launch,
      to,
      slide,
      arc: unit * (tile ? 0.066 : 0.116)
    };
    if (!seat.action || seat.action.at !== at) seat.action = move;
    return move;
  }
  function beginPacket(index, members, at, duration) {
    const seat = seats[index];
    if (!seat || seat.isLocal || members.length < 2) return null;
    const average = (key) => members.reduce((out, member) => out.add(member[key]), v())
      .multiplyScalar(1 / members.length);
    const packet = begin(index, average('from'), average('to'), at, duration);
    if (!packet) return null;
    // Same rigid overlap in pickup/carry for every card, then let each
    // real mesh separate to its original landing slot after the fingers open.
    const rotation = members[Math.floor(members.length / 2)].rotation;
    return members.map(({ from, to }, cardIndex) => {
      const centered = cardIndex - (members.length - 1) / 2;
      const packetOffset = v().set(centered * 0.012, 0, centered * 0.004)
        .multiplyScalar(unit).applyQuaternion(rotation);
      const launch = packet.launch.clone().add(packetOffset);
      const slide = to.clone().addScaledVector(v().subVectors(launch, to).setY(0).normalize(), 0.088);
      return {
        ...packet, packet, packetOffset, packetRotation: rotation,
        from, to, pick: packet.pick.clone().add(packetOffset), launch, slide
      };
    });
  }
  function dispose() {
    if (closed) return;
    closed = true;
    releaseModel(...sources, ...seats.map((s) => s.frame));
    sources.clear();
    templates.clear();
    seats.length = 0;
  }
  return {
    update,
    slot,
    prepareHand,
    gesture,
    receive,
    begin,
    beginPacket,
    dispose,
    ready: Promise.all(seats.map((s) => s.ready)),
    place: placementPoint
  };
}
