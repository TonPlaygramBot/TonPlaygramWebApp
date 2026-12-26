import * as THREE from 'three';
import { chipCarryProgress } from '../../../utils/chips3d.js';

// Arena coordinates. Card positions describe mesh centres, chip positions
// describe the bottom of a stack. Never add the chip half-height twice.
export const TABLE_RADIUS = 2.55;
export const TABLE_HEIGHT = 1.82 * 0.745;
export const CARD_W = 0.285;
export const CARD_H = 0.399;
export const CARD_D = 0.004;
export const COMMUNITY_CARD_SCALE = 1.08;
export const CHIP_PITCH = CARD_W * 0.415;
// Conservative reach: all resting corners stay on the smallest hex felt.
const HOLE_REACH = 1.51;
const CHIP_REACH = 1.52;
const UP = new THREE.Vector3(0, 1, 0);
const FLAT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);

export function seatAngle(index, count) {
  return Math.PI / 2 - index * Math.PI * 2 / count;
}

export function seatSurface(index, count, surfaceY = TABLE_HEIGHT) {
  const angle = seatAngle(index, count);
  const forward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
  const right = new THREE.Vector3(-forward.z, 0, forward.x);
  // Fit the whole hand and a 3x3 rack inside the hexagon's inscribed
  // circle, including the short sides. A seventh player gets a full seat.
  const cardAnchor = forward.clone().multiplyScalar(HOLE_REACH).setY(surfaceY)
    .addScaledVector(right, 0.17);
  cardAnchor.y += CARD_D / 2;
  const chipAnchor = forward.clone().multiplyScalar(CHIP_REACH).setY(surfaceY)
    .addScaledVector(right, -0.33);
  const betAnchor = forward.clone().multiplyScalar(0.97).setY(surfaceY);
  return { angle, forward, right, cardAnchor, chipAnchor, betAnchor };
}

export function holePosition(seat, index) {
  return seat.cardAnchor.clone().addScaledVector(seat.right, (index - 0.5) * CARD_W * 1.08);
}

export function computeCommunitySlotPosition(index, { forward, right, surfaceY = TABLE_HEIGHT }) {
  return new THREE.Vector3(0, surfaceY + CARD_D * COMMUNITY_CARD_SCALE / 2, 0)
    .addScaledVector(forward, 0.39)
    .addScaledVector(right, (index - 2) * CARD_W * 1.15);
}

export function computePotAnchor({ surfaceY = TABLE_HEIGHT } = {}) {
  return new THREE.Vector3(0, surfaceY, -0.04);
}

// The canvas fills the screen, but only the area above the controls is
// playable. Frame the resting cards and all three chip rows there without
// moving the physical objects or turning the seated player's head.
export function frameTexasSeat(camera, position, orientation, seat, width, height, inset, headToHead = false) {
  if (!width || !height) return;
  const view = new THREE.PerspectiveCamera(camera.fov, width / height, camera.near, camera.far);
  view.position.copy(position);
  view.quaternion.copy(orientation);
  view.updateMatrixWorld();
  const board = [0, 4].map(index => computeCommunitySlotPosition(index, seat)
    .addScaledVector(seat.right, (index === 0 ? -1 : 1) * CARD_W * COMMUNITY_CARD_SCALE / 2)
    .addScaledVector(seat.forward, CARD_H * COMMUNITY_CARD_SCALE / 2).project(view));
  const near = [0, 1].flatMap(index => [-1, 1].map(side => holePosition(seat, index)
    .addScaledVector(seat.right, side * CARD_W / 2)
    .addScaledVector(seat.forward, CARD_H / 2)));
  for (const side of [-1, 1]) near.push(seat.chipAnchor.clone()
    .addScaledVector(seat.right, side * CHIP_PITCH * 1.5)
    .addScaledVector(seat.forward, CHIP_PITCH * 1.5));
  near.forEach(point => point.project(view));
  const bottom = Math.min(...near.map(p => p.y));
  const span = Math.abs(board[1].x - board[0].x);
  // A very short landscape window also needs headroom for the far seat.
  // The tallest measured seated civilian reaches 3.06 arena units. Leave
  // headroom above her on the first-person landscape view, even before the
  // asynchronous actor arrives. Changing zoom during a turn is disorienting.
  const frameRival = headToHead && width >= height;
  const top = seat.forward.clone().multiplyScalar(-TABLE_RADIUS)
    .setY(frameRival ? 3.1 : TABLE_HEIGHT + 1).project(view).y;
  const available = Math.max(height * 0.5, height - inset);
  const margin = frameRival ? .06 : 0;
  camera.zoom = Math.min(1, 1.9 / span, (2 * available / height - margin) / (top - bottom),
    frameRival && top > 0 ? (1 - margin) / top : 1);
  const offsetX = width < height ? (board[0].x + board[1].x) * width * camera.zoom / 4 : 0;
  const offsetY = Math.max(0, height * (1 - bottom * camera.zoom) / 2 - available);
  camera.setViewOffset(width, height, offsetX, offsetY, width, height);
}

export function frameTexasOverhead(camera, width, height, inset, zoom) {
  const reserved = Math.min(inset, height * 0.5);
  camera.zoom = 1;
  camera.setViewOffset(width, height, 0, reserved / 2, width, height);
  // Apply pinch relative to the free rectangle, independently of the seat view.
  const span = 2 * (TABLE_RADIUS + 0.15);
  const visible = Math.min(width, height - reserved) / height;
  return TABLE_HEIGHT + span * zoom / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * visible);
}

export function potPilePosition(anchor, right, index, count) {
  return anchor.clone().addScaledVector(right, (index - (count - 1) / 2) * CHIP_PITCH);
}

// Both hands pick up the near edges after the second card lands. The
// opposing edge stays on the felt and the cards keep their private faces.
export const TEXAS_CARDS_TIMING = Object.freeze({
  duration: 880, contact: 340, lift: 466, lower: 584, release: 680
});

// Preserve the player's longer, higher inspection. The approach and
// return belong to the same gesture, including on a slow render frame.
export const TEXAS_INSPECT_TIMING = Object.freeze({
  duration: 1700, contact: 250, lift: 510, lower: 1190, release: 1450
});

export function texasHoleCardLift(age, action = 'CARDS') {
  const inspect = action === 'INSPECT';
  const { contact, lift, lower, release } = inspect ? TEXAS_INSPECT_TIMING : TEXAS_CARDS_TIMING;
  // A small readjustment while reading the two faces. The palm and
  // the meshed card share this angle, even on the lowering stroke.
  const read = THREE.MathUtils.clamp((age - lift) / (lower - lift), 0, 1);
  const angle = inspect ? Math.PI / 3 - .025 * Math.sin(2 * Math.PI * read) ** 2 : .34;
  return angle * THREE.MathUtils.smoothstep(age, contact, lift) *
    (1 - THREE.MathUtils.smoothstep(age, lower, release));
}

// Keep the last displayed angle rather than predicting a pose from the
// wall clock. On a slow frame the hand and card must start in the last
// rendered position. The incoming action still owns its original deadline.
export function startTexasRegrip(seat, action) {
  const dropping = action === 'FOLD' || action === 'CHECK' || action === 'CHIP';
  const lifted = seat.pokerAction === 'CARDS' || seat.pokerAction === 'INSPECT';
  seat.regrip = dropping && lifted && seat.cardMeshes?.some(mesh => hinged.has(mesh)) ? {
    inspect: seat.pokerAction === 'INSPECT',
    angle: seat.shownCardAngle,
    lower: action === 'FOLD' ? 108 : action === 'CHIP' ? 98 : 78
  } : null;
}

export function texasReturnAngle(seat, age) {
  return seat.regrip ? seat.regrip.angle * (1 - THREE.MathUtils.smoothstep(age, 0, seat.regrip.lower)) : 0;
}

export function texasCardTouchPoint(seat, age, out = new THREE.Vector3(), index = 0,
  angle = texasHoleCardLift(age, seat.pokerAction)) {
  const span = CARD_H - .025;
  out.copy(seat.cardAnchor)
    .addScaledVector(seat.right, (index - .5) * CARD_W * 1.08)
    .addScaledVector(seat.forward, span * Math.cos(angle) - CARD_H / 2);
  out.y += .012 + span * Math.sin(angle);
  return out;
}

// Frame-clock offsets for the right wrist and the visible wager chips.
export const TEXAS_CHIP_TIMING = Object.freeze({ pickup: 227, release: 535, rest: 810, settle: 1010 });
export function texasWagerProgress(age) {
  return chipCarryProgress(age, TEXAS_CHIP_TIMING.pickup, TEXAS_CHIP_TIMING.release);
}
export function texasChipReleasePoint(seat, out = new THREE.Vector3()) {
  return out.copy(seat.betAnchor).lerp(seat.chipAnchor, 0.38);
}

export const TEXAS_FOLD_TIMING = Object.freeze({
  duration: 670, contact: 168, release: 242, follow: 366, separation: 32, slide: 340
});

export function foldPosition(anchor, index) {
  return anchor.clone().setY(anchor.y + (index + 0.5) * CARD_D);
}

export function flatOrientation(forward) {
  return new THREE.Quaternion().setFromAxisAngle(UP, Math.atan2(forward.x, forward.z)).multiply(FLAT);
}

// A card can have exactly one writer. A fold supersedes a peek or deal,
// while a camera update or a change of fabric never moves a resting card.
const frames = new WeakMap();
const hinged = new WeakMap();
export function cancelCardMotion(mesh) {
  if (frames.has(mesh)) cancelAnimationFrame(frames.get(mesh));
  frames.delete(mesh);
  hinged.delete(mesh);
}

function animate(mesh, duration, update, delay = 0, startedAt = performance.now()) {
  cancelCardMotion(mesh);
  const start = startedAt + delay;
  const tick = now => {
    const t = Math.min(1, Math.max(0, (now - start) / duration));
    if (now >= start) update(t);
    if (t < 1) frames.set(mesh, requestAnimationFrame(tick));
    else frames.delete(mesh);
  };
  frames.set(mesh, requestAnimationFrame(tick));
}

export function placeCard(mesh, position, facing, { duration = 0, delay = 0, deck, startedAt, lift = .28 } = {}) {
  cancelCardMotion(mesh);
  const flat = flatOrientation(facing);
  if (!duration) {
    mesh.position.copy(position);
    mesh.quaternion.copy(flat);
    mesh.visible = true;
    return;
  }
  if (deck) {
    mesh.position.copy(deck);
    mesh.quaternion.copy(flat);
    mesh.visible = false;
  }
  const origin = mesh.position.clone();
  const startRotation = mesh.quaternion.clone();
  animate(mesh, duration, t => {
    // A delayed fold may have a final hinge animation while the fingers
    // return. Once sliding, even a long frame gap must not restore its slot.
    hinged.delete(mesh);
    mesh.visible = true;
    const progress = t * (2 - t);
    mesh.position.lerpVectors(origin, position, progress);
    mesh.position.y += lift * t * (1 - t);
    mesh.quaternion.slerpQuaternions(startRotation, flat, progress);
  }, delay, startedAt);
}

export const TEXAS_BOARD_TIMING = Object.freeze({ turn: 240, settle: 44, stagger: 64 });

// Turn the actual two-sided stock around its long edge, starting in the
// empty space on the right of the board. Left to right order keeps that
// space clear as each of the three flop cards follows its neighbour.
export function createTexasCommunityReveal(meshes) {
  const { turn, settle, stagger } = TEXAS_BOARD_TIMING;
  const pending = [];
  let hand;
  let count = -1;

  function update(now, reduced) {
    for (let i = pending.length - 1; i >= 0; i--) {
      const { mesh, target, flat, across, width, depth, start } = pending[i];
      const age = Math.max(0, now - start);
      if (reduced || now >= start + turn + settle) {
        mesh.position.copy(target);
        mesh.quaternion.copy(flat);
        pending.splice(i, 1);
        continue;
      }
      // Leave the felt gently, fall onto the face-up side, then let
      // the free edge bounce once by just over a degree.
      const t = age / turn;
      const bounce = (age - turn) / settle;
      const angle = age < turn ? Math.PI * (1 - t * t * (2 - t)) : .08 * bounce * (1 - bounce);
      const cosine = Math.cos(angle);
      // Rotate the inner rectangle and keep its rounded edge on the felt.
      mesh.quaternion.copy(flat);
      mesh.rotateY(angle);
      mesh.position.copy(target).addScaledVector(across, width * (1 - cosine));
      mesh.position.y += width * Math.sin(angle) + depth * (Math.abs(cosine) - 1);
    }
  }

  function sync({ handId, community, showdown }, axes, now, reduced) {
    const sameHand = hand === handId;
    const next = community.length;
    if (sameHand && next === count && pending.length && !showdown && !reduced) return false;
    // Join, catch-up and showdown snapshots must be immediately readable.
    // A faster street also finishes any earlier turn before using its slot.
    const dealt = sameHand && !showdown &&
      ((count === 0 && next === 3) || (count >= 3 && next === count + 1));
    pending.length = 0;
    meshes.forEach((mesh, index) => {
      const source = meshes.length - 1 - index;
      mesh.visible = Boolean(community[source]);
      if (!mesh.visible) return;
      const target = computeCommunitySlotPosition(index, axes);
      placeCard(mesh, target, axes.forward);
      if (!dealt || reduced || source < count) return;
      const flat = mesh.quaternion.clone();
      const across = new THREE.Vector3(1, 0, 0).applyQuaternion(flat);
      // createCardGeometry rounds the stock by 45% of its thickness.
      const radius = CARD_D * .45;
      const width = (CARD_W / 2 - radius) * mesh.scale.x;
      const depth = (CARD_D / 2 - radius) * mesh.scale.z;
      pending.push({ mesh, target, flat, across, width, depth, start: now + (source - count) * stagger });
    });
    hand = handId;
    count = next;
    update(now, reduced);
    return dealt;
  }

  return { sync, update };
}

export function texasHoleCardFace(folded, isHuman, showdown) {
  return !folded && (isHuman || showdown) ? 'front' : 'back';
}

// Presentation state only. A second fold must not retarget a pair that
// is still waiting for its owner's wrist to release it.
export function createTexasFoldPile() {
  let handId;
  const ranks = new Map();
  return {
    sync(nextHandId, players) {
      if (nextHandId !== handId) {
        ranks.clear();
        handId = nextHandId;
      }
      players.forEach((player, seat) => {
        if (player?.folded && !ranks.has(seat)) ranks.set(seat, ranks.size);
      });
    },
    place(mesh, seat, seatIndex, cardIndex, pile, facing, startedAt) {
      const layer = ranks.get(seatIndex) * 2 + cardIndex;
      if (mesh.userData.foldHand === handId && mesh.userData.foldLayer === layer) return;
      placeFoldedCard(mesh, seat, cardIndex, pile, layer, facing, startedAt);
      mesh.userData.foldHand = handId;
      mesh.userData.foldLayer = layer;
    }
  };
}

export function clearTexasFoldSlot(mesh) {
  delete mesh.userData.foldHand;
  delete mesh.userData.foldLayer;
}

// The caller has already set the face to back. Settle in the owner's
// hand slot first, even when this fold interrupts a lifted local peek.
export function placeFoldedCard(mesh, seat, cardIndex, pile, layer, facing, startedAt) {
  const target = foldPosition(pile, layer);
  if (!Number.isFinite(startedAt)) {
    placeCard(mesh, target, facing);
    return;
  }
  placeCard(mesh, holePosition(seat, cardIndex), seat.forward);
  placeCard(mesh, target, facing, {
    startedAt, duration: TEXAS_FOLD_TIMING.slide,
    delay: TEXAS_FOLD_TIMING.release + cardIndex * TEXAS_FOLD_TIMING.separation,
    lift: .09
  });
  if (seat.regrip) {
    // The pending slide already captured the flat pose above. Preserve
    // the current lift until the hand puts the card down.
    const turn = createCardHinge(seat, mesh);
    hinged.set(mesh, turn);
    turn(seat.regrip.angle);
  }
}

function createCardHinge(seat, mesh) {
  const origin = mesh.position.clone();
  const flat = mesh.quaternion.clone();
  const pivot = seat.forward.clone().multiplyScalar(-CARD_H / 2);
  const hinge = new THREE.Quaternion();
  const offset = new THREE.Vector3();
  return angle => {
    hinge.setFromAxisAngle(seat.right, angle);
    mesh.position.copy(origin).add(pivot).sub(offset.copy(pivot).applyQuaternion(hinge));
    mesh.quaternion.copy(flat).premultiply(hinge);
  };
}

export function canPeekHand(seat) {
  return seat && !seat.folded && seat.cardMeshes.every(mesh =>
    mesh.visible && !frames.has(mesh) && !hinged.has(mesh));
}

// Run in the same frame as the arm solve. A fold or new deal can take
// ownership via cancelCardMotion without a late callback moving the mesh.
export function updateTexasCardPeek(seat, now, reduced) {
  const age = now - seat.pokerActionAt;
  const peek = !seat.folded && (seat.pokerAction === 'CARDS' || seat.pokerAction === 'INSPECT');
  if (seat.regrip && (reduced || peek || !seat.pokerAction || age >= TEXAS_CHIP_TIMING.pickup)) seat.regrip = null;
  const angle = reduced ? 0 : peek ? texasHoleCardLift(age, seat.pokerAction) : texasReturnAngle(seat, age);
  seat.shownCardAngle = angle;
  for (const mesh of seat.cardMeshes) {
    let turn = hinged.get(mesh);
    if (!turn && angle && peek && mesh.visible && !frames.has(mesh)) {
      turn = createCardHinge(seat, mesh);
      hinged.set(mesh, turn);
    }
    if (!turn) continue;
    turn(angle);
    if (!angle) hinged.delete(mesh);
  }
}

// Manual inspection and its handoff run on the existing arena clock.
export function peekHand(seat) {
  if (!canPeekHand(seat)) return;
  seat.regrip = null;
  seat.pokerAction = 'INSPECT';
  seat.pokerActionAt = performance.now();
}
