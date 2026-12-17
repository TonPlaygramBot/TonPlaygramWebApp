import * as THREE from 'three';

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
export function frameTexasSeat(camera, position, orientation, seat, width, height, inset) {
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
  const top = seat.forward.clone().multiplyScalar(-TABLE_RADIUS).setY(TABLE_HEIGHT + 1).project(view).y;
  const available = Math.max(height * 0.5, height - inset);
  camera.zoom = Math.min(1, 1.9 / span, (2 * available) / (height * (top - bottom)));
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

// One clock drives the folding wrist and both face-down cards.
// Frame-clock offsets for the right wrist and the visible wager chips.
export const TEXAS_CHIP_TIMING = Object.freeze({ pickup: 227, release: 535, rest: 810, settle: 1010 });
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
export function cancelCardMotion(mesh) {
  if (frames.has(mesh)) cancelAnimationFrame(frames.get(mesh));
  frames.delete(mesh);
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
    mesh.visible = true;
    const progress = t * (2 - t);
    mesh.position.lerpVectors(origin, position, progress);
    mesh.position.y += lift * t * (1 - t);
    mesh.quaternion.slerpQuaternions(startRotation, flat, progress);
  }, delay, startedAt);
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
}

export function peekHand(seat) {
  if (!seat || seat.folded || seat.cardMeshes.some(mesh => !mesh.visible || frames.has(mesh))) return;
  seat.cardMeshes.forEach(mesh => {
    const origin = mesh.position.clone();
    const flat = mesh.quaternion.clone();
    // Rotate about the edge across from the owner, not the card centre.
    const pivot = seat.forward.clone().multiplyScalar(-CARD_H / 2);
    const hinge = new THREE.Quaternion();
    const offset = new THREE.Vector3();
    animate(mesh, 1700, t => {
      const phase = Math.min(1, t / 0.3, (1 - t) / 0.3);
      hinge.setFromAxisAngle(seat.right, phase * Math.PI / 3);
      mesh.position.copy(origin).add(pivot).sub(offset.copy(pivot).applyQuaternion(hinge));
      mesh.quaternion.copy(flat).premultiply(hinge);
    });
  });
}
