import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { createChipFactory } from '../../../utils/chips3d.js';
import { texasChipStyle } from './texasChips.js';
vi.hoisted(() => {
  // This suite uses untextured geometry, so the wood module can use its
  // built-in no-canvas fallback when creating preview swatches.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
});
import { createMurlanStyleTable, TABLE_SHAPE_OPTIONS } from '../../../utils/murlanTable.js';
import {
  TABLE_HEIGHT, TABLE_RADIUS, CARD_W, CARD_H, CARD_D, COMMUNITY_CARD_SCALE, CHIP_PITCH,
  seatSurface, holePosition, foldPosition, potPilePosition,
  computePotAnchor, computeCommunitySlotPosition, placeCard, peekHand, updateTexasCardPeek, cancelCardMotion
} from './texasSurface.js';

const down = new THREE.Vector3(0, -1, 0);
const bounds = object => new THREE.Box3().setFromObject(object, true);
const rack = { perRow: 3, spacing: CHIP_PITCH, rowSpacing: CHIP_PITCH, jitter: 0 };
function factory() {
  // Canvas decoration isn't under test. Keep the factory's real mesh,
  // material, hierarchy, transfer and stack calculations.
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    createRadialGradient: () => ({ addColorStop() {} }),
    beginPath() {}, arc() {}, fill() {}, fillRect() {}, stroke() {}, fillText() {}
  });
  return createChipFactory(null, { cardWidth: CARD_W, style: texasChipStyle });
}
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('Texas Hold’em playing surface', () => {
  it.each([2, 3, 4, 5, 6, 7, 8])('rests cards and racks on actual felt for %i seats', count => {
    const arena = new THREE.Group();
    const shapeId = count === 8 ? 'classicOctagon' : 'hexagonTable';
    const table = createMurlanStyleTable({
      arena, tableHeight: TABLE_HEIGHT, tableRadius: TABLE_RADIUS,
      textures: false, includeBase: true, topThicknessScale: 0.65, flushPlayingSurface: true,
      shapeOption: TABLE_SHAPE_OPTIONS.find(shape => shape.id === shapeId)
    });
    expect(table.shapeId).toBe(shapeId);
    expect(bounds(table.group).min.y).toBeCloseTo(0, 5);
    const geometry = new RoundedBoxGeometry(CARD_W, CARD_H, CARD_D, 5, CARD_D * 0.45);
    const chips = factory();
    const felt = table.group.children.find(obj => obj.material === table.materials.surfaceMat);
    const seats = Array.from({length: count}, (_, i) => seatSurface(i, count, table.surfaceY));
    const centres = [];
    function supported(point) {
      const ray = new THREE.Raycaster(point.clone().setY(TABLE_HEIGHT + 1), down);
      expect(ray.intersectObject(felt)[0]?.point.y).toBeCloseTo(TABLE_HEIGHT, 6);
    }
    function checkCard(pos, facing, scale = 1) {
      const mesh = new THREE.Mesh(geometry);
      mesh.scale.setScalar(scale);
      placeCard(mesh, pos, facing);
      const box = bounds(mesh);
      expect(box.min.y).toBeCloseTo(TABLE_HEIGHT, 6);
      expect(box.max.y).toBeCloseTo(TABLE_HEIGHT + CARD_D * scale, 6);
      for (const x of [-1, 1]) for (const y of [-1, 1]) {
        supported(mesh.localToWorld(new THREE.Vector3(x * CARD_W / 2, y * CARD_H / 2, -CARD_D / 2)));
      }
      for (const other of centres) expect(other.distanceTo(pos)).toBeGreaterThan(CARD_W);
      centres.push(pos);
    }
    const axes = seats[0];
    for (let i = 0; i < 5; ++i) {
      checkCard(computeCommunitySlotPosition(i, axes), axes.forward, COMMUNITY_CARD_SCALE);
    }
    seats.forEach((seat, i) => {
      [0, 1].forEach(n => checkCard(holePosition(seat, n), seat.forward));
      const stack = chips.createStack(9999, { mode: 'scatter', layout: { ...rack, right: seat.right, forward: seat.forward } });
      stack.position.copy(seat.chipAnchor);
      expect(bounds(stack).min.y).toBeCloseTo(TABLE_HEIGHT, 6);
      expect(stack.children.reduce((sum, chip) => sum + chip.userData.value, 0)).toBe(9999);
      stack.children.forEach(chip => supported(chip.getWorldPosition(new THREE.Vector3())));
      const pot = chips.createStack(5000);
      pot.position.copy(potPilePosition(computePotAnchor(), axes.right, i, count));
      supported(pot.position);
      expect(bounds(pot).min.y).toBeCloseTo(TABLE_HEIGHT, 6);
      expect(bounds(pot).max.y).toBeCloseTo(TABLE_HEIGHT + chips.chipHeight * 5, 6);
    });
    chips.dispose();
    geometry.dispose();
    table.dispose();
    expect(arena.children).toHaveLength(0);
  });

  it.each(TABLE_SHAPE_OPTIONS.map(shape => [shape.id, shape]))(
    'keeps the nearby hand and chip rack inside the %s felt boundary',
    (_shapeId, shapeOption) => {
      const arena = new THREE.Group();
      const table = createMurlanStyleTable({
        arena, tableHeight: TABLE_HEIGHT, tableRadius: TABLE_RADIUS,
        shapeOption, textures: false, includeBase: true, topThicknessScale: .65,
        flushPlayingSurface: true, rotationY: shapeOption.id === 'diamondEdge' ? Math.PI / 4 : 0
      });
      try {
        const felt = table.group.children.find(object => object.material === table.materials.surfaceMat);
        felt.updateWorldMatrix(true, false);
        for (let count = 2; count <= 8; count++) {
          for (let i = 0; i < count; i++) {
            const seat = seatSurface(i, count, table.surfaceY);
            const near = [
              [holePosition(seat, 0), CARD_W / 2, CARD_H / 2],
              [holePosition(seat, 1), CARD_W / 2, CARD_H / 2],
              [seat.chipAnchor, 1.5 * CHIP_PITCH, 1.5 * CHIP_PITCH]
            ];
            for (const [anchor, width, depth] of near)
              for (const side of [-1, 1]) for (const front of [-1, 1]) {
                const point = anchor.clone().addScaledVector(seat.right, side * width)
                  .addScaledVector(seat.forward, front * depth).setY(TABLE_HEIGHT + 1);
                expect(new THREE.Raycaster(point, down).intersectObject(felt)).not.toHaveLength(0);
              }
          }
        }
      } finally {
        table.dispose();
      }
    }
  );

  it('finishes a delayed deal and interrupts a peek with a private fold without stale frames', () => {
    const frames = new Map();
    let id = 0;
    let clock = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    vi.stubGlobal('requestAnimationFrame', cb => { frames.set(++id, cb); return id; });
    vi.stubGlobal('cancelAnimationFrame', key => frames.delete(key));
    function step(at) {
      clock = at;
      for (const [key, cb] of [...frames]) { frames.delete(key); cb(clock); }
    }
    const seat = seatSurface(0, 8);
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(CARD_W, CARD_H, CARD_D, 5, CARD_D * 0.45));
    const target = holePosition(seat, 1);
    seat.cardMeshes = [mesh];
    placeCard(mesh, target, seat.forward, { deck: computePotAnchor(), duration: 340, delay: 90 });
    step(80);
    expect(mesh.visible).toBe(false);
    step(200);
    expect(mesh.visible).toBe(true);
    expect(mesh.position.y).toBeGreaterThan(target.y);
    step(450);
    expect(mesh.position.distanceTo(target)).toBeLessThan(1e-6);
    peekHand(seat);
    expect(frames.size).toBe(0);
    step(1100);
    updateTexasCardPeek(seat, clock, false);
    expect(bounds(mesh).min.y).toBeGreaterThanOrEqual(TABLE_HEIGHT - 1e-6);
    expect(bounds(mesh).max.y).toBeGreaterThan(TABLE_HEIGHT + 0.3);
    placeCard(mesh, foldPosition(computePotAnchor(), 3), seat.forward, { duration: 420 });
    step(1700);
    step(3400);
    expect(bounds(mesh).min.y).toBeCloseTo(TABLE_HEIGHT + 3 * CARD_D, 6);
    placeCard(mesh, target, seat.forward, { duration: 300 });
    cancelCardMotion(mesh);
    expect(frames.size).toBe(0);
  });

  it('accounts for transferred chips exactly once, lands on the surface and clears pending bets on reset', () => {
    const chips = factory();
    const scene = new THREE.Group();
    const seat = seatSurface(0, 6);
    const values = [];
    const move = () => chips.animateTransfer(187, {
      scene, start: seat.chipAnchor, mid: seat.betAnchor, end: computePotAnchor(),
      startLayout: rack, midLayout: rack, endLayout: rack,
      onComplete: value => values.push(value)
    });
    move();
    const moving = scene.children.slice();
    for (let i = 0; i < 60; ++i) chips.update(0.05);
    for (const chip of moving) expect(bounds(chip).min.y).toBeCloseTo(TABLE_HEIGHT, 6);
    expect(values.reduce((a,b) => a + b, 0)).toBe(187);
    move();
    chips.update(0.02);
    chips.cancelTransfers();
    for (let i = 0; i < 60; ++i) chips.update(0.05);
    expect(values.reduce((a,b) => a + b, 0)).toBe(187);
    expect(scene.children).toHaveLength(0);
    chips.dispose();
  });
});
