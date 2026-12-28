import { configureTuriLoader, prepareCareerTuri } from '../../../games/shared/careerTuri.mjs';
import { loadLocalRivals, detachRival } from '../../../games/shared/localRivals.mjs';
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TURI_MODEL_URL } from '../../../config/playerCharacter.js';
import { humanoidBones, solveHumanoidLimb } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';
import { createOpponent } from './texasOpponents.js';
import { createTableFingerBend, createTableWristRelease } from './tableHandPose.js';
import { releaseModel } from './texasSeatAssets.js';

export { createTableFingerBend };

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
const release = TABLE_CARD_RELEASE;
const grip = 0.2;
const land = 0.89;

// Derivatives are in arena units per normalized action. Cache them at
// pickup so the fingertips, packet and free flight share one release speed.
function prepareFlight(move, maxSlide) {
  const { launch, to, arc, packet } = move;
  // For a nearby destination allow a shorter skid. The piece should
  // never travel backwards or accelerate when it hits the cloth.
  const delta = v().subVectors(launch, to).setY(0);
  const fraction = Math.min(maxSlide / Math.max(1e-6, delta.length()),
    (1 - land) / (1 - land + 2 * (land - release)));
  const slide = to.clone().addScaledVector(delta, fraction);
  move.slide = slide;
  const velocity = v().subVectors(slide, launch).divideScalar(land - release);
  const slideLength = slide.distanceTo(to);
  const horizontal = Math.hypot(velocity.x, velocity.z);
  move.braking = slideLength > 1e-6 ? Math.max(2, horizontal * (1 - land) / slideLength) : 2;
  velocity.y += 4 * arc / (land - release);
  if (packet) {
    // Individual cards separate only after the packet leaves the hand.
    move.fanOut = velocity.subVectors(packet.velocity, velocity).multiplyScalar(land - release);
  } else move.velocity = velocity;
  return move;
}

export function placementPoint(move, t, out) {
  const { from, pick, launch, to, slide, arc } = move;
  if (t <= grip) {
    const u = step(t, 0, grip);
    out.lerpVectors(from, pick, u);
    if (move.draw) out.addScaledVector(move.draw, 4 * u * (1 - u));
    return out;
  }
  if (t < release) {
    if (move.packet) return placementPoint(move.packet, t, out).add(move.packetOffset);
    const u = (t - grip) / (release - grip);
    out.lerpVectors(pick, launch, step(u, 0, 1));
    // Load the wrist, then flick along the actual flight tangent. The
    // extra lift has zero slope at pickup and release.
    out.y += 9.6 * (u * (1 - u)) ** 2 * arc;
    if (move.velocity) out.addScaledVector(move.velocity, (release - grip) * (u - 1) * u ** 6);
    return out;
  }
  if (t < land) {
    const u = (t - release) / (land - release);
    out.lerpVectors(launch, slide, u);
    if (move.fanOut) out.addScaledVector(move.fanOut, u * (1 - u) ** 2);
    out.y += 4 * u * (1 - u) * arc;
    return out;
  }
  // Lose vertical velocity at the cloth, then brake along the surface.
  const u = T.MathUtils.clamp((t - land) / (1 - land), 0, 1);
  return out.lerpVectors(slide, to, 1 - (1 - u) ** (move.braking ?? 2));
}

// Clear the throwing forearm with a single rigid shift. The host uses this
// same offset for every remaining card or tile, keeping their order intact.
function supportOffset(entry, tile, phase, out) {
  if (entry.isLocal || entry.action?.type !== 'PLAY') return out.set(0, 0, 0);
  const weight = step(phase, .035, .35) * (1 - step(phase, .61, .98));
  const shift = tile ? .232 : .188;
  // Lift before moving sideways. Lowering a domino by even 2 mm would
  // put the bottom of the upright tile through the cloth.
  const lift = step(phase, 0, grip) * (1 - step(phase, .71, 1));
  return out.set((entry.action.leftHanded ? -shift : shift) * weight,
    (tile ? .027 : .024) * lift, -.048 * weight);
}

// Sample the actual upright mesh before it turns flat. The pieces are in
// table space, whereas both the IK targets and the grips are in chair space.
// In Murlan the card back faces the table, so its local +Z faces the player.
function gripSurface(seat, piece, tile, side = -1, out = { normal: v(), offset: v(), relative: q(), along: v() }) {
  if (!piece?.rotation || !(piece.height > 0)) return null;
  const relative = out.relative.copy(seat.frame.quaternion).invert().multiply(piece.rotation);
  const normal = out.normal.set(0, 0, 1).applyQuaternion(relative);
  if (normal.z < 0) normal.negate();
  // A screen-facing card during an orbit can be nearly edge-on to Turi.
  // Keep the usual reach pose in that case instead of twisting the wrist.
  if (normal.z < .6) return null;
  out.height = piece.height;
  const height = Math.min(.24, piece.height / seat.frame.scale.y);
  out.offset.set(0, height * (tile ? .24 : seat.isLocal ? -.04 : -.14), 0).applyQuaternion(relative);
  const along = out.along.set(1, 0, 0).applyQuaternion(relative);
  if (!tile) out.offset.addScaledVector(along, side * Math.sign(along.x) * height * .16);
  if (seat.isLocal) out.offset.addScaledVector(normal, tile ? -.015 : -.012);
  return out;
}

// The full pinch defines a contact plane in hand space. Fit the support
// fingers to that plane once on the actual skeleton. The middle finger
// backs the index, with progressively more room for the shorter fingers.
function fitSupportFingers(local, flex, pinch, axis, thumb, index, isLocal) {
  const support = {};
  const center = v().lerpVectors(thumb, index, .5);
  const gap = thumb.distanceTo(index);
  const clearance = isLocal ? [.55, .71, .88] : [.33, .75, 1.15];
  const digits = ['middle', 'ring', 'pinky'].map((digit, i) => {
    const tip = digit + '4';
    if (!local(tip)) return null;
    const angles = [0, 0, 0];
    support[digit] = angles;
    return { tip, angles, limit: gap * clearance[i], open: .25, closed: 1 };
  }).filter(Boolean);
  for (let i = 0; i < 7; i++) {
    for (const { angles, open, closed } of digits) {
      const amount = (open + closed) * .5;
      angles[0] = .36 * amount;
      angles[1] = .86 * amount;
      angles[2] = .64 * amount;
    }
    flex(.47, pinch, 0, support);
    for (const digit of digits) {
      const distance = local(digit.tip).sub(center).dot(axis);
      const amount = (digit.open + digit.closed) * .5;
      if (distance > digit.limit) digit.open = amount;
      else digit.closed = amount;
    }
  }
  return support;
}

// A direction alone leaves the palm free to spin with the elbow. Use the
// knuckle row to recover a second axis and aim both in the chair's frame.
function armFor({ actor: { root, bones }, frame, handStyle, isLocal }, side, tile) {
  const key = side + 'hand', hand = bones.get(key);
  const joints = ['arm', 'forearm', 'hand'].map((name) => bones.get(side + name));
  const releaseWrist = createTableWristRelease(root, joints[1], hand);
  const rests = joints.map((j) => j.quaternion.clone().normalize());
  // Turi's fourth phalange markers are recessed inside the modeled pads.
  // Use the measured skin allowance only on a physical prop.
  const flex = createTableFingerBend(bones, side, tile, isLocal ? (tile ? .93 : .78) : 0);
  // Some skins end at the distal phalanx. Follow its rotation with
  // a pad in bone space, without adding joints to the shared skeleton.
  const local = name => {
    const bone = bones.get(key + name);
    if (bone) return hand.worldToLocal(bone.getWorldPosition(v()));
    if (!name.endsWith('4')) return null;
    const distal = bones.get(key + name.slice(0, -1) + '3');
    if (!distal) return null;
    return hand.worldToLocal(distal.localToWorld(distal.position.clone().multiplyScalar(.8)));
  };
  const target = v(), across = v(), normal = v(), basis = new T.Matrix4();
  const parent = q(), world = q(), rotation = q();
  const sign = side === 'right' ? 1 : -1;
  const unit = hand.getWorldScale(v()).y / frame.getWorldScale(v()).y;
  const knuckle = local('middle1');
  const forward = knuckle.clone().normalize();
  across.copy(local('index1')).sub(local('pinky1'));
  normal.crossVectors(forward, across).normalize();
  across.crossVectors(normal, forward);
  const inverse = q().setFromRotationMatrix(basis.makeBasis(across, normal, forward)).invert();
  // Measure the two pads at the actual pickup aperture. The thin card
  // and the wider tile sit at different depths between the fingers.
  const restCurl = side === 'right' ? .47 : .8;
  const closedGrip = handStyle?.pinch?.(grip, grip, release) ?? {
    opposition: tile ? .82 : .96, thumb: restCurl + 1.16, index: restCurl + .94
  };
  const pressure = closedGrip.opposition;
  const closedAperture = closedGrip.aperture ?? (.455 - .195 * pressure);
  let fallbackPad;
  if (isLocal) {
    flex(restCurl, closedGrip, closedAperture);
    fallbackPad = local('index4').lerp(local('thumb4'), .5).sub(knuckle).multiplyScalar(unit);
  }
  flex(restCurl, closedGrip, closedAperture, {});
  const thumb = local('thumb4'), index = local('index4');
  const padAxis = v().subVectors(index, thumb).normalize();
  const support = fitSupportFingers(local, flex, closedGrip, padAxis, thumb, index, isLocal);
  const pad = index.lerp(thumb, .5).sub(knuckle).multiplyScalar(unit);
  flex(0);
  knuckle.multiplyScalar(unit);
  const offset = v(), center = v(), alignment = q();
  return (contact, axis, curl, pinch, surface, restingRoll = 0) => {
    for (let i = 0; i < joints.length; i++) joints[i].quaternion.copy(rests[i]);
    normal.set(-1, .18 * sign, 0);
    across.crossVectors(normal, axis).normalize();
    normal.crossVectors(axis, across);
    rotation.setFromRotationMatrix(basis.makeBasis(across, normal, axis)).multiply(inverse);
    const roll = restingRoll + (pinch?.wristRoll ?? 0);
    if (roll) rotation.premultiply(world.setFromAxisAngle(axis, sign * roll));
    if (pinch?.opposition && surface) {
      // Bring the pads onto opposite sides of the tilted face, then solve
      // the arm from the *measured* pinch midpoint. Roll in and out with
      // the fingers to avoid a pop at the contact or release boundary.
      const weight = Math.min(1, pinch.opposition / pressure);
      alignment.setFromUnitVectors(center.copy(padAxis).applyQuaternion(rotation), surface.normal);
      rotation.premultiply(world.identity().slerp(alignment, weight));
      offset.copy(knuckle).addScaledVector(pad, weight).applyQuaternion(rotation)
        .addScaledVector(surface.offset, -weight);
    } else {
      offset.copy(knuckle).applyQuaternion(rotation);
    }
    if (pinch?.opposition && !surface) {
      // Keep thumb and index on opposite faces as the wrist turns. Spend
      // the rest of the short knuckle offset along the face, not through it.
      center.copy(fallbackPad ?? pad).applyQuaternion(rotation);
      const card = !tile && pinch.aperture !== undefined;
      const radius = card ? .092 : .054;
      const z = T.MathUtils.clamp(center.z, -radius * .8, radius * .8);
      if (card) center.set(.083, .027, z);
      const radiusXY = Math.sqrt(radius * radius - z * z);
      const radial = Math.min(1, radiusXY / Math.max(.001, Math.hypot(center.x, center.y)));
      center.set(center.x * radial, center.y * radial, z);
      offset.addScaledVector(center, pinch.opposition / pressure);
    }
    target.copy(contact).sub(offset);
    solveHumanoidLimb(root, bones, side, frame.localToWorld(target));
    frame.getWorldQuaternion(world).multiply(rotation);
    hand.quaternion.copy(hand.parent.getWorldQuaternion(parent).invert().multiply(world)).normalize();
    releaseWrist?.();
    const aperture = pinch?.aperture ?? (.455 - .195 * (pinch?.opposition ?? 0));
    flex(curl, pinch, aperture, surface ? support : null);
  };
}

// Latch each outside piece in chair space. Domino rebuilds its meshes
// when a tile leaves, so retaining mesh references loses the pickup pose.
function rackEdge(entry, tile, side) {
  const surface = { normal: v(), offset: v(), relative: q(), point: v(), along: v() };
  const piece = { height: 0, rotation: q() };
  const next = v();
  const prior = { point: v(), rotation: q(), height: 0 };
  let held = false, started;
  return (mesh, active, play, phase) => {
    // Open from the old edge, not the newly reflowed row. The throwing
    // hand uses the departing piece through release, then finds its new slot.
    if (active && play && phase < .7) return held && phase < grip ? surface : null;
    if (!active && play && started !== entry.action.at) {
      started = entry.action.at;
      prior.height = held ? piece.height : 0;
      prior.point.copy(surface.point);
      prior.rotation.copy(piece.rotation);
    }
    if (!mesh?.visible) {
      // The last mesh has moved to the placement animation. Release its
      // old corner gradually until the throwing hand takes the weight.
      if (!active && play && held && entry.handCount === 0 && phase < grip) return surface;
      held = false;
      return null;
    }
    next.copy(mesh.position).applyMatrix4(entry.inverse);
    // Never reach after a distant deal or catch a tile while still in flight.
    if (Math.abs(next.x) > .37 || next.z < .3 || next.z > .51 ||
        next.y < .38 || next.y > .5) {
      held = false;
      return null;
    }
    const geometry = mesh.geometry;
    if (!tile && geometry && !geometry.boundingBox) geometry.computeBoundingBox?.();
    const bounds = geometry?.boundingBox;
    const height = tile ? 2 * mesh.scale.y : bounds
      ? (bounds.max.y - bounds.min.y) * mesh.scale.y : entry.action?.surface?.height;
    if (!(height > 0)) return null;
    const settle = prior.height && play && !active ? step(phase, 0, .16) : 1;
    surface.point.lerpVectors(prior.point, next, settle);
    // A reflow can shift the surviving edge immediately. Carry that
    // shift with the supporting palm until the new row has settled.
    if (entry.action?.rackShift && !active) {
      entry.action.rackShift.subVectors(surface.point, next);
    }
    piece.rotation.slerpQuaternions(prior.rotation, mesh.quaternion, settle);
    piece.height = T.MathUtils.lerp(prior.height, height, settle);
    held = !!gripSurface(entry, piece, tile, side, surface);
    if (!held) return null;
    const { along } = surface;
    if (tile) {
      // A narrow rack still needs clearance beneath the curled little finger.
      const h = piece.height / entry.frame.scale.y;
      surface.offset.set(0, Math.min(h * .35, Math.max(.028, h * .16)), 0).applyQuaternion(surface.relative);
      surface.offset.addScaledVector(along, side * Math.sign(along.x) * h * .11);
    }
    return surface;
  };
}

function poseActor(entry, tile) {
  const { root, bones } = entry.actor;
  const { frame, index } = entry;
  const head = bones.get('head'),
    spine = bones.get('spine');
  const baseHead = head.rotation.clone(),
    baseSpine = spine.rotation.clone();
  const left = armFor(entry, 'left', tile),
    right = armFor(entry, 'right', tile);
  const braceAxis = v(), activeAxis = v();
  const launchAxis = new T.Vector3(0.21, -0.11, 0.97).normalize();
  const openPalmAxis = new T.Vector3(-0.24, 0.25, 0.94).normalize();
  const tileGrip = {}, braceGrip = {}, catchGrip = {};
  const leftEdge = rackEdge(entry, tile, 1), rightEdge = rackEdge(entry, tile, -1);
  const liftingSurface = { normal: v(), offset: v() };
  const holdingGrip = {}, fingers = ['thumb', 'index', 'middle', 'ring', 'pinky'];
  const edgeRoll = tile ? -.475 : -.045;
  const passGrip = { wristRoll: 0, thumb: 0, index: 0, support: 0 };
  const knockGrip = { wristRoll: 0, knock: 0, support: .47, spread: 0 };
  const knockAxis = new T.Vector3(-.04, -.42, .9).normalize();
  const support = v(),
    rest = v(),
    point = v(),
    gripTarget = v(),
    dir = v();
  const handStyle = entry.handStyle;
  let previousTime, attention = 0;
  return (now, active, still, first, last) => {
    const move = entry.action;
    const phase = move ? T.MathUtils.clamp((now - move.at) / move.duration, 0, 1) : 0;
    const reach = move && !still ? step(phase, 0, 0.42) * (1 - step(phase, 0.56, 1)) : 0;
    const holding = move && !still ? step(phase, 0.08, grip) * (1 - step(phase, release, 0.58)) : 0;
    const breathing = still ? 0 : Math.sin(now * 0.0019 + index * 2) * 0.012;
    const pass = move?.type === 'PASS';
    // Read the rack first, then acknowledge the next seat with an open palm.
    const passMotion = pass && !still;
    const knock = passMotion && move.knockPoint;
    const knockWeight = knock ? step(phase, .10, .33) * (1 - step(phase, .70, .96)) : 0;
    const knockDip = knock ? step(phase, .33, .47) * (1 - step(phase, .47, .54))
      + step(phase, .54, .67) * (1 - step(phase, .67, .74)) : 0;
    const glance = passMotion ? step(phase, 0, 0.19) * (1 - step(phase, 0.21, 0.46)) : 0;
    const offer = passMotion ? step(phase, 0.14, 0.45) * (1 - step(phase, 0.56, 0.98)) : 0;
    const turnPalm = passMotion ? step(phase, .21, .46) * (1 - step(phase, .63, .91)) : 0;
    const lower = passMotion ? step(phase, .51, .66) * (1 - step(phase, .66, .87)) : 0;
    const nod = passMotion ? step(phase, 0.4, 0.53) * (1 - step(phase, 0.54, 0.73)) : 0;
    const play = move?.type === 'PLAY';
    const side = move?.leftHanded ? -1 : 1;
    if (still || previousTime === undefined || now < previousTime) attention = Number(active);
    else attention = T.MathUtils.damp(attention, Number(active), 11, Math.min((now - previousTime) / 1000, 0.1));
    previousTime = now;
    // Read the selected slot, then lead the throw with the eyes and
    // follow through to the actual landing side, independent of seat yaw.
    const read = play && !still ? step(phase, 0, .14) * (1 - step(phase, grip, .44)) : 0;
    const track = play && !still ? step(phase, grip, .44) * (1 - step(phase, .81, 1)) : 0;
    head.rotation.x = baseHead.x + 0.24 + breathing - 0.075 * attention - 0.115 * reach + 0.17 * (glance + read) + 0.075 * nod;
    head.rotation.y =
      baseHead.y +
      (still ? 0 : 0.085 * Math.sin(now * 0.00076 + index * 1.3)) +
      (play ? move.pickYaw * read + move.landYaw * track : 0.12 * reach * side) + (move?.passYaw ?? 0) * offer;
    spine.rotation.x = baseSpine.x + 0.093 + breathing + 0.046 * attention + 0.2 * reach;
    spine.rotation.y = baseSpine.y + 0.096 * reach * side + (move?.passYaw ?? 0) * 0.24 * offer;
    // One hand braces the fan or rack as the other lifts a piece.
    const empty = !entry.isLocal && entry.handCount === 0;
    // The host updates the hand count *before* playing the last piece.
    // Keep the old grip through pickup, then lower and open both hands.
    const relax = empty ? play && !still ? step(phase, grip, .8) : 1 : 0;
    const gripRest = handStyle && !entry.isLocal
      ? empty && entry.lastGrip ? entry.lastGrip : handStyle.rest(entry.span, entry.handCount)
      : null;
    const width = gripRest?.x ?? entry.span + (tile && !entry.isLocal ? .029 : 0);
    const upright = entry.isLocal ? .435 : tile ? .409 : (gripRest?.y ?? .388) + .018;
    const span = T.MathUtils.lerp(width, .138, relax);
    const height = T.MathUtils.lerp(upright, .359, relax);
    const slot = T.MathUtils.lerp(gripRest?.z ?? (tile ? .478 : .306), .365, relax);
    // The forearms are nearly parallel at a wide rack and converge as
    // it empties. The support hand takes a little of the load at pickup.
    const inward = T.MathUtils.clamp(.74 - span * 1.9, .035, .57);
    // Use the nearer hand for the far end of a long rack. Both hands
    // retain their own idle curl before and after changing roles.
    const leftHanded = !still && move?.leftHanded;
    const sign = leftHanded ? -1 : 1;
    const baseCurl = leftHanded ? T.MathUtils.lerp(.8, .47, relax) : .47;
    const braceHand = leftHanded ? right : left;
    const activeHand = leftHanded ? left : right;
    braceAxis.set(-inward * sign, .11, 1).normalize();
    activeAxis.set(inward * sign, .11, 1).normalize();
    launchAxis.x = sign * Math.abs(launchAxis.x);
    const brace = play && !still && !empty ? step(phase, .015, .14) * (1 - step(phase, release, .77)) : 0;
    braceGrip.support = T.MathUtils.lerp(leftHanded ? .47 : gripRest?.curl ?? .8, .47, relax) + .16 * brace;
    braceGrip.thumb = braceGrip.support + .26 * brace;
    braceGrip.index = braceGrip.support + .08 * brace;
    // Turn both palms away from the edge-on pinch for the empty rest.
    const palmRest = 1.18 * relax;
    braceGrip.wristRoll = palmRest - .045 * brace;
    supportOffset(entry, tile, still || empty ? 0 : phase, support);
    // Turn the supporting palm around the fan edge as the cards move
    // aside, keeping the thumb behind the frontmost layer.
    braceAxis.x += (tile ? .16 : -.4) * support.x;
    braceAxis.normalize();
    // Keep the free hand outside the last piece as the other hand lifts it.
    const rightSpan = !entry.isLocal && entry.handCount <= 1 ? T.MathUtils.lerp(.19, .138, relax) : span;
    const leftSlot = T.MathUtils.lerp(gripRest?.leftZ ?? slot, slot, relax);
    rest.set(leftHanded ? -rightSpan : span, height + .005 * brace, leftHanded ? slot : leftSlot);
    // The support hand carries the remaining pieces all the way back to
    // rest. Give a single piece to one hand instead of overlapping two grips.
    const leftContact = leftEdge(last, leftHanded, play && !still, phase);
    const rightContact = rightEdge(first, !leftHanded, play && !still, phase);
    const edgeGrip = leftHanded ? rightContact : leftContact;
    const returning = leftHanded ? leftContact : rightContact;
    entry.leftContact = leftContact;
    entry.rightContact = rightContact;
    const lifting = !still && move?.draw && phase < grip && returning;
    const supportWeight = empty ? 1 - step(phase, 0, grip) : 1;
    if (edgeGrip) {
      rest.lerp(edgeGrip.point, supportWeight);
      braceGrip.wristRoll = T.MathUtils.lerp(braceGrip.wristRoll, edgeRoll, supportWeight);
    }
    braceGrip.opposition = edgeGrip ? (tile ? .82 : .96) * supportWeight : 0;
    // As the rack slides outward the support forearm turns with it. Roll
    // around the measured pad axis instead of bending the wrist sideways.
    if (edgeGrip && tile) braceGrip.wristRoll -= .83 * step(Math.abs(support.x), .04, .22);
    braceHand(rest.add(support), braceAxis, braceGrip.support, braceGrip, edgeGrip);
    rest.set(leftHanded ? span : -rightSpan, height, leftHanded ? leftSlot : slot);
    point.copy(rest);
    if (play && !still) {
      if (lifting) {
        placementPoint(move, phase, point).applyMatrix4(entry.inverse);
      } else if (phase < grip) {
        const approach = step(phase, 0, grip);
        point.lerp(gripTarget.copy(move.pick).applyMatrix4(entry.inverse), approach);
        const clearance = 4 * approach * (1 - approach);
        point.z -= .032 * clearance;
        point.y += (tile ? .064 : .038) * clearance;
      } else {
        placementPoint(move, Math.min(phase, release), point);
        // The palm coasts briefly with the piece, then peels away.
        const lag = T.MathUtils.clamp(phase - release, 0, .12);
        // Travel with the prop long enough for the index to clear its
        // front face. Do not chase a long throw beyond a wrist's reach.
        const coast = move.surface ? 1 - step(lag, .008, .12) : (1 - Math.min(1, lag / .10)) ** 3;
        gripTarget.copy(move.velocity).multiplyScalar(lag * coast);
        if (move.surface) {
          // Brake smoothly on long throws instead of hitting a hard stop
          // while the last finger is still leaving the rotating face.
          const travel = gripTarget.length() / frame.scale.y;
          if (travel > .092) {
            const limited = .092 + .042 * Math.tanh((travel - .092) / .042);
            gripTarget.multiplyScalar(limited / travel);
          }
        }
        point.add(gripTarget).applyMatrix4(entry.inverse);
        const follow = step(phase, release, .59) * (1 - step(phase, .59, .83));
        // Open around the outer corner as the released piece turns flat.
        const peelTime = T.MathUtils.clamp(.22 * frame.scale.y / move.velocity.length(), .052, .08);
        const peel = move.surface ? step(lag, 0, peelTime) * (1 - step(phase, .56, .83)) : 0;
        point.x -= sign * (move.surface ? (tile ? .131 : .158) * peel : (tile ? .08 : .136) * follow);
        point.z += .024 * follow * (move.surface && !tile ? step(lag, .03, .06) : 1);
        point.y += .026 * follow;
        const recover = step(phase, .56, 1);
        point.lerp(rest, recover);
        point.y += .04 * 4 * recover * (1 - recover);
      }
      const touch = step(phase, 0, grip) * (1 - step(phase, .56, 1));
      const aim = sign * T.MathUtils.clamp(.33 + point.x * sign * 1.75, .025, .94);
      activeAxis.x += (aim - activeAxis.x) * touch;
    } else if (move?.catchPoint && !still) {
      const intercept = move.incoming
        ? step(phase, .36, .72) * (1 - step(phase, .92, 1))
        : step(phase, .36, .75) * (1 - step(phase, .92, 1));
      if (move.incoming) {
        // Approach the rack first; take over from the *current* tile only
        // when it is close enough to catch. Fingers follow into the slot.
        gripTarget.copy(move.incoming).applyMatrix4(entry.inverse);
        gripTarget.x = T.MathUtils.clamp(gripTarget.x, -.36, .36);
        gripTarget.y = T.MathUtils.clamp(gripTarget.y, .36, .515);
        gripTarget.z = T.MathUtils.clamp(gripTarget.z, .32, .56);
        if (!move.surface) gripTarget.x -= sign * .014;
        gripTarget.lerp(move.catchPoint, 1 - step(phase, .60, .72));
        point.lerp(gripTarget, intercept);
        point.y += .016 * 4 * intercept * (1 - intercept);
        const aim = sign * T.MathUtils.clamp(.33 + point.x * sign * 1.75, .025, .94);
        activeAxis.x += (aim - activeAxis.x) * intercept;
      } else {
        point.lerp(move.catchPoint, intercept);
        point.y += .063 * intercept * (1 - step(phase, .74, .94));
      }
    } else if (knock) {
      // Keep the fist above the outer rim while leaving the tile rack,
      // then make two short, vertical knuckle knocks without pronating.
      point.lerp(move.knockPoint, knockWeight);
      point.y += .07 * knockWeight * (1 - knockDip);
      openPalmAxis.copy(knockAxis);
    } else if (passMotion) {
      // Ease away from the rack before showing the palm. The wrist
      // settles first and the fingertips relax a little later.
      point.x += -.063 * offer + .06 * move.passYaw * turnPalm;
      point.y += .109 * offer - .035 * lower;
      point.z += .069 * turnPalm;
      openPalmAxis.set(-.18 + .28 * move.passYaw, .17 - .22 * lower, .96).normalize();
    } else if (move && !still) {
      point.y += .087 * reach;
      point.z += .128 * reach;
    }
    dir
      .copy(activeAxis)
      .lerp(launchAxis, !play || still ? 0 :
        step(phase, grip, release) * (1 - step(phase, 0.62, 1)))
      .lerp(openPalmAxis, knock ? knockWeight : offer)
      .normalize();
    const catchCurl = move?.incoming && !still
      ? .88 * step(phase, .63, .75) * (1 - step(phase, .92, 1))
        - .24 * step(phase, .36, .56) * (1 - step(phase, .63, .75))
      : 0;
    const curl = baseCurl + holding * 0.88 - reach * 0.28 + catchCurl;
    let pinch = play && !still ? handStyle?.pinch?.(phase, grip, release) : null;
    if (play && !still && !pinch) {
      // Spread the pickup digits during approach, close before the tile
      // leaves its rack, and soften the remaining fingers after release.
      const preshape = step(phase, 0, 0.085) * (1 - step(phase, 0.1, grip));
      const close = step(phase, 0.11, grip) * (1 - step(phase, release, 0.59));
      const open = step(phase, release, 0.57) * (1 - step(phase, 0.57, 0.78));
      tileGrip.thumb = baseCurl + close * 1.16 - 0.56 * preshape - 0.34 * open;
      tileGrip.index = baseCurl + close * 0.94 - 0.52 * preshape - 0.39 * open;
      tileGrip.support = baseCurl + close * 0.27;
      tileGrip.wristRoll = (tile ? -1.05 : -.78) * step(phase, .02, grip) * (1 - step(phase, release, .65)) + .12 * open;
      tileGrip.opposition = (tile ? .82 : .96) * step(phase, .055, grip) * (1 - step(phase, release, .65));
      tileGrip.spread = .42 * preshape + .56 * open;
      tileGrip.middle = baseCurl + .73 * step(phase, .085, .21) * (1 - step(phase, release + .018, .67));
      tileGrip.ring = baseCurl + .56 * step(phase, .11, .225) * (1 - step(phase, release + .036, .69));
      tileGrip.pinky = baseCurl + .39 * step(phase, .13, .24) * (1 - step(phase, release + .054, .71));
      pinch = tileGrip;
    }
    if (move?.incoming && !still) {
      const close = step(phase, .57, .75) * (1 - step(phase, .88, 1));
      catchGrip.opposition = .82 * close;
      catchGrip.thumb = curl + (baseCurl + 1.16 - curl) * close;
      catchGrip.index = curl + (baseCurl + .94 - curl) * close;
      catchGrip.support = curl;
      catchGrip.wristRoll = -.42 * close;
      pinch = catchGrip;
    }
    if (knock) {
      knockGrip.knock = knockWeight;
      pinch = knockGrip;
    } else if (offer > 0) {
      passGrip.wristRoll = 1.32 * turnPalm + .12 * offer - .13 * lower;
      passGrip.spread = .88 * turnPalm;
      // Open radially, then fold the little finger in before returning
      // to the rack. All weights follow the same clock as the wrist.
      const openMiddle = step(phase, .18, .43) * (1 - step(phase, .61, .92));
      const openRing = step(phase, .22, .46) * (1 - step(phase, .58, .88));
      const openLittle = step(phase, .26, .49) * (1 - step(phase, .55, .84));
      passGrip.middle = T.MathUtils.lerp(curl, .05, openMiddle);
      passGrip.ring = T.MathUtils.lerp(curl, .15, openRing) + .12 * lower;
      passGrip.pinky = T.MathUtils.lerp(curl, .26, openLittle) + .21 * lower;
      passGrip.thumb = T.MathUtils.lerp(curl, 0.18, offer);
      passGrip.index = T.MathUtils.lerp(curl, 0.06, offer);
      passGrip.support = T.MathUtils.lerp(curl, 0.16, offer);
      pinch = passGrip;
    }
    const restWeight = play && !still ? step(phase, .61, 1) : 1 - (knock ? knockWeight : turnPalm);
    const regrip = still || !move ? 1 : play
      ? 1 - step(phase, 0, .1) + step(phase, .7, 1)
      : pass ? 1 - step(phase, .03, .23) + step(phase, .75, 1)
      : 1 - step(phase, .22, .42) + step(phase, .92, 1);
    let surface = move?.surface;
    if (lifting) {
      const roll = step(phase, 0, grip);
      liftingSurface.normal.lerpVectors(returning.normal, surface.normal, roll).normalize();
      liftingSurface.offset.lerpVectors(returning.offset, surface.offset, roll);
      surface = liftingSurface;
      pinch.wristRoll = T.MathUtils.lerp(edgeRoll, pinch.wristRoll, roll);
      pinch.opposition = tile ? .82 : .96;
      pinch.spread = 0;
    } else if (returning && regrip > 0) {
      point.lerp(gripTarget.copy(returning.point).add(support), regrip);
      holdingGrip.opposition = T.MathUtils.lerp(pinch?.opposition ?? 0, tile ? .82 : .96, regrip);
      holdingGrip.wristRoll = T.MathUtils.lerp(pinch?.wristRoll ?? 0, edgeRoll, regrip);
      holdingGrip.spread = (pinch?.spread ?? 0) * (1 - regrip);
      holdingGrip.knock = (pinch?.knock ?? 0) * (1 - regrip);
      holdingGrip.aperture = pinch?.aperture;
      for (const finger of fingers) {
        holdingGrip[finger] = T.MathUtils.lerp(pinch?.[finger] ?? pinch?.support ?? curl, baseCurl, regrip);
      }
      pinch = holdingGrip;
      surface = returning;
    }
    if (!still && !lifting && (play || pass) && (first || last)) {
      // Route the thumb around the exposed edge before opening and
      // before closing again. A straight lerp pushes it through the fan.
      const leave = pass ? step(phase, 0, .12) * (1 - step(phase, .24, .44))
        : step(phase, 0, .078) * (1 - step(phase, .104, grip)) * .83;
      const clear = step(phase, .56, .78) * (1 - step(phase, .9, 1));
      point.x -= sign * (tile ? .104 : .153) * (leave + clear) * (knock ? 1 - knockWeight : 1);
    }
    // Release the rack's pickup roll as the elbow extends, before the
    // surface solver aligns the thumb and index on the moving piece.
    const carryRoll = play && surface && !entry.isLocal && !still
      ? (tile ? .8 : .38) * step(phase, .16, .34) * (1 - step(phase, release - .02, .61))
      : 0;
    activeHand(point, dir, curl, pinch, surface, palmRest * restWeight + carryRoll);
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

function plantSeatedFeet(actor, frame, fit, scale, isLocal, opponentAnkleAdvance) {
  const frameRotation = frame.getWorldQuaternion(q());
  const point = v();
  // Leave knee clearance below the table when the larger cast sits. The
  // two original skeletons have different shin lengths and boot weights.
  const ankleZ = isLocal ? .70 : .91 + opponentAnkleAdvance;
  for (const { side, lift, stance, rotation } of fit.feet) {
    const sign = side === 'left' ? 1 : -1;
    const spacing = Number.isFinite(stance)
      ? T.MathUtils.clamp(Math.abs(stance) * scale + .014, .11, .17)
      : .125;
    const ankle = Number.isFinite(lift) ? lift * scale : .10;
    // The standing Hija mesh already includes the full boot sole in lift.
    point.set(sign * spacing, ankle - CUSHION_HEIGHT, ankleZ);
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
  passKnock = null,
  opponentHeight = ARENA_BOARD_HUMAN_HEIGHT,
  opponentAnkleAdvance = 0,
  deferLocal = true,
  localRivals = false,
  load = async (url) => (await configureTuriLoader(new GLTFLoader()).loadAsync(url)).scene,
  motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
}) {
  const tile = kind === 'domino',
    unit = tableHeight / 0.76;
  let closed = false,
    opponent = 0;
  const rivals = localRivals && human >= 0 && human < chairs.length
    ? loadLocalRivals(tile ? 'domino-royal' : 'murlanroyale',
        chairs.map((_, i) => i).filter(i => i !== human),
        localRivals === true ? undefined : localRivals)
    : null;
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
      if (url === TURI_MODEL_URL) prepareCareerTuri(source);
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
  // The table outline can change without recreating the human roster. Keep
  // both transforms in sync so the next pickup uses the new chair location.
  function alignFrame(frame, chair) {
    frame.position.copy(chair.position);
    frame.position.y = unit * CUSHION_HEIGHT;
    frame.quaternion.copy(chair.quaternion);
    frame.scale.setScalar(unit);
    frame.updateMatrix();
  }
  const seats = chairs.map((chair, index) => {
    const isLocal = index === human;
    const theme = isLocal ? local : opponents[opponent++ % opponents.length];
    const frame = new T.Group();
    frame.name = 'Table player · ' + index;
    alignFrame(frame, chair);
    parent.add(frame);
    const entry = {
      index,
      frame,
      isLocal,
      handStyle,
      inverse: frame.matrix.clone().invert(),
      braceOffset: v(),
      bracedMeshes: [],
      span: 0.105,
      action: null,
      last: -1
    };
    const fallbackTint = theme.garmentTint;
    const attach = (source, theme, url) => {
      if (closed || !source) return;
      const fit = standingFits.get(source) ?? measureStandingActor(source);
      const scale = (isLocal ? TURI_SEATED_STATURE : opponentHeight) / fit.height;
      const actor = createOpponent(source, theme, {
        scale,
        inward: -0.042,
        pelvisLift: isLocal ? 0.189 : 0.108
      });
      actor.root.name = 'Arena · ' + theme.id;
      actor.root.userData.boardHumanModel = url;
      if (theme.garmentTint) actor.root.traverse((mesh) => {
        if (!mesh.isMesh || !/Outfit_(?:Top|Bottom)/.test(mesh.name)) return;
        const cloneTint = (material) => {
          const copy = material.clone();
          copy.color?.multiply(new T.Color(theme.garmentTint));
          return copy;
        };
        mesh.material = Array.isArray(mesh.material) ? mesh.material.map(cloneTint) : cloneTint(mesh.material);
      });
      const previous = entry.actor;
      const previousPose = entry.pose;
      try {
        entry.actor = actor;
        frame.add(actor.root);
        plantSeatedFeet(actor, frame, fit, scale, isLocal, opponentAnkleAdvance);
        entry.pose = poseActor(entry, tile);
        entry.pose(0, false, true);
      } catch (error) {
        detachRival(actor.root);
        entry.actor = previous;
        entry.pose = previousPose;
        throw error;
      }
      if (previous) {
        detachRival(previous.root);
        if (fallbackTint) previous.root.traverse(m => {
          if (/Outfit_(?:Top|Bottom)/.test(m.name)) [m.material].flat().forEach(v => v?.dispose());
        });
      }
      return actor;
    };
    entry.upgrade = () => {
      if (!rivals || !entry.loaded || entry.action || isLocal) return;
      const next = rivals.take(index);
      if (!next) return;
      try {
        attach(next.root, { id: next.profile.id, build: 1, preserveMaterials: true }, next.profile.url);
      } catch (error) { console.warn('Keeping standard table player', error); }
    };
    entry.mount = () =>
      loadTemplate(isLocal ? TURI_MODEL_URL : ARENA_BOARD_HUMAN_URL)
        .then((source) => attach(source, theme, isLocal ? TURI_MODEL_URL : ARENA_BOARD_HUMAN_URL))
        .finally(() => { entry.loaded = true; })
        .catch((error) => {
          if (!closed) console.warn('Seated character unavailable', theme.id, error);
        });
    // Avoid fetching Turi for a first-person seat behind the portrait camera.
    if (!isLocal || !deferLocal) entry.ready = entry.mount();
    return entry;
  });
  const eye = v();
  function update(now, camera, current, overhead = false, players, meshFor) {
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
      seat.upgrade();
      if (!seat.pose || !frame.visible || (!seat.action && tick === seat.last)) continue;
      seat.last = tick;
      if (tile) seat.handCount = players?.[seat.index]?.hand?.length;
      const remaining = !seat.isLocal && players?.[seat.index]?.hand;
      const first = remaining?.length > 1 && meshFor?.(remaining[0]);
      const last = remaining?.length && meshFor?.(remaining[remaining.length - 1]);
      seat.pose(now, current === seat.index, !!motion?.matches, first, last);
    }
  }
  function brace(index, now, out) {
    const seat = seats[index], action = seat?.action;
    if (!action || closed || motion?.matches) return out.set(0, 0, 0);
    const phase = (now - action.at) / action.duration;
    supportOffset(seat, tile, phase, out);
    if (action.rackShift && phase < .16) out.add(action.rackShift);
    return out.multiplyScalar(unit).applyQuaternion(seat.frame.quaternion);
  }
  // Apply the supporting hand's offset only to the pieces still in the
  // hand. Restore canonical positions before any other animation, camera
  // change or online snapshot can sample them as fresh pickup origins.
  function renderHands(now, players, meshFor, render) {
    try {
      for (const seat of seats) {
        if (!seat.frame.visible || !seat.action) continue;
        const offset = brace(seat.index, now, seat.braceOffset);
        if (!offset.lengthSq()) continue;
        const hand = players?.[seat.index]?.hand;
        if (!hand) continue;
        for (const piece of hand) {
          const mesh = meshFor(piece);
          if (!mesh?.visible) continue;
          seat.bracedMeshes.push(mesh);
          mesh.position.add(offset);
        }
      }
      render();
    } finally {
      for (const seat of seats) {
        for (const mesh of seat.bracedMeshes) mesh.position.sub(seat.braceOffset);
        seat.bracedMeshes.length = 0;
      }
    }
  }
  function prepareHand(index, count) {
    const seat = seats[index];
    if (!seat || !handStyle) return;
    if (!seat.isLocal && count === 0 && seat.handCount > 0) {
      seat.lastGrip = handStyle.rest(seat.span, seat.handCount);
    }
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
  function receive(index, end, at, duration, incoming, piece) {
    const seat = seats[index];
    if (!seat || seat.isLocal || closed || motion?.matches) return false;
    const current = seat.action;
    // Batched tiles overlap in flight. Do not pull the wrist off the first
    // tile before contact, or overwrite an active placement or pass.
    if (incoming && current && current.at + current.duration * .92 > at + duration * .36) {
      return false;
    }
    const catchPoint = end.clone().applyMatrix4(seat.inverse);
    catchPoint.x = T.MathUtils.clamp(catchPoint.x, -.315, .315);
    catchPoint.z -= .07;
    const leftHanded = tile && !!incoming && catchPoint.x > .18;
    seat.action = { type: 'DRAW', at, duration, catchPoint, incoming, leftHanded,
      surface: gripSurface(seat, piece, tile) };
    return true;
  }

  function gesture(index, type, at, nextIndex) {
    const seat = seats[index];
    if (!seat || type === 'PLAY') return;
    const next = type === 'PASS' ? seats[nextIndex] ?? seats[(index + 1) % seats.length] : null;
    const target = next ? next.frame.position.clone().applyMatrix4(seat.inverse) : null;
    const passYaw = target ? T.MathUtils.clamp(Math.atan2(target.x, target.z), -0.48, 0.48) : 0;
    const knockPoint = tile && type === 'PASS' && !motion?.matches && passKnock?.(seat.frame, seat.isLocal);
    seat.action = { type, at, duration: type === 'PASS' ? 680 : 810, passYaw, knockPoint };
  }
  function begin(index, from, to, at, duration, offset = 0, piece) {
    const seat = seats[index];
    if (!seat || closed || motion?.matches || (seat.isLocal && !seat.frame.visible)) return null;
    // Keep an oversized touch card or the far end of a long rack within
    // the visible reach of the wrist before the carry starts.
    const pick = from.clone().applyMatrix4(seat.inverse);
    // The final piece is held by the left hand, even in the middle of
    // the rack. Follow that actual grip across the host's count update.
    const soleGrip = seat.handCount <= 1 && !seat.rightContact &&
      seat.leftContact?.point.distanceToSquared(pick) < 1e-8;
    const leftHanded = !seat.isLocal && ((tile && pick.x > .18) || soleGrip);
    const edge = leftHanded ? seat.leftContact : seat.rightContact;
    const surface = gripSurface(seat, piece, tile, leftHanded ? 1 : -1);
    // The throwing hand may already pinch this outside piece. Match
    // positions, not mesh identity, since Domino replaces its hand meshes.
    const draw = surface && edge && edge.point.distanceToSquared(pick) < 1e-8
      ? v().set((leftHanded ? 1 : -1) * (tile ? .036 : .054), .028, tile ? .006 : -.018)
        .multiplyScalar(unit).applyQuaternion(seat.frame.quaternion)
      : null;
    pick.x = T.MathUtils.clamp(pick.x, tile ? -.315 : -.28, tile ? .315 : .185);
    pick.y = T.MathUtils.clamp(pick.y, seat.isLocal && handStyle ? .48 : .4, handStyle ? 0.488 : 0.468);
    pick.z = T.MathUtils.clamp(pick.z, 0.32, 0.466);
    const gaze = p => T.MathUtils.clamp(Math.atan2(p.x, Math.max(.3, p.z)), -.39, .39);
    const pickYaw = gaze(pick), landYaw = gaze(to.clone().applyMatrix4(seat.inverse));
    if (!seat.isLocal && piece?.height && seat.handCount && (tile || handStyle)) {
      // Lift a selected piece along the playing side of the rack. Give
      // the throwing hand a clear corner opposite the supporting grip.
      // Keep eyes on the original slot and preserve outer-edge picks.
      const side = leftHanded ? 1 : -1;
      const corner = tile ? Math.min(.24, .71 * seat.span) : .5 * seat.span;
      if (side * pick.x < corner) {
        pick.z = Math.min(tile ? .508 : .466, pick.z + .048);
        pick.x = side * corner;
        pick.y = Math.max(pick.y, tile ? .425 : .46);
      }
    }
    pick.applyMatrix4(seat.frame.matrix);
    const launch = new T.Vector3((leftHanded ? .124 : -.124) + offset * .029, tile ? 0.428 : 0.495, 0.562).applyMatrix4(
      seat.frame.matrix
    );
    const move = prepareFlight({
      type: 'PLAY',
      grip, release, land, leftHanded, pickYaw, landYaw, surface, draw, rackShift: draw ? v() : null,
      at,
      duration,
      from,
      pick,
      launch,
      to,
      arc: unit * (tile ? 0.066 : 0.116)
    }, tile ? .048 : .088);
    if (!seat.action || seat.action.at !== at) seat.action = move;
    return move;
  }
  function beginPacket(index, members, at, duration) {
    const seat = seats[index];
    if (!seat || seat.isLocal || members.length < 2) return null;
    const average = (key) => members.reduce((out, member) => out.add(member[key]), v())
      .multiplyScalar(1 / members.length);
    const middle = members[Math.floor(members.length / 2)];
    const packet = begin(index, average('from'), average('to'), at, duration, 0, middle);
    if (!packet) return null;
    // Same rigid overlap in pickup/carry for every card, then let each
    // real mesh separate to its original landing slot after the fingers open.
    const rotation = middle.rotation;
    return members.map(({ from, to }, cardIndex) => {
      const centered = cardIndex - (members.length - 1) / 2;
      const packetOffset = v().set(centered * 0.012, 0, centered * 0.004)
        .multiplyScalar(unit).applyQuaternion(rotation);
      const launch = packet.launch.clone().add(packetOffset);
      return prepareFlight({
        ...packet, packet, packetOffset, packetRotation: rotation,
        from, to, pick: packet.pick.clone().add(packetOffset), launch
      }, .088);
    });
  }
  function dispose() {
    if (closed) return;
    closed = true;
    for (const seat of seats) {
      if (seat.actor?.root.userData.arenaDetail) detachRival(seat.actor.root);
    }
    rivals?.dispose();
    releaseModel(...sources, ...seats.map((s) => s.frame));
    sources.clear();
    templates.clear();
    seats.length = 0;
  }
  return {
    refit() {
      for (const seat of seats) {
        alignFrame(seat.frame, chairs[seat.index]);
        seat.inverse.copy(seat.frame.matrix).invert();
        seat.last = -1;
      }
    },
    update,
    brace,
    renderHands,
    slot,
    prepareHand,
    gesture,
    receive,
    begin,
    beginPacket,
    dispose,
    ready: Promise.all(seats.map((s) => s.ready)),
    rivalsReady: rivals?.ready,
    place: placementPoint
  };
}
