import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  computeDiceThrowLayout,
  createSnakeDiceRollAnimation,
  SNAKE_SCENE_DIMENSIONS as D,
  updateDiceSeatTransfer
} from './SnakeBoard3D.jsx';
import { LUDO_DICE_PRESENTATION_MS } from '../utils/ludoDiceMotion';
import { SNAKE_DICE_READ_MS } from '../utils/snakeDiceInteraction';

function makeBoard() {
  const scene = new THREE.Scene();
  const root = new THREE.Group();
  root.scale.set(D.footprintScale, D.boardScale, D.footprintScale);
  root.position.y = D.tableHeight - 0.0025;
  const diceSet = [new THREE.Object3D()];
  root.add(...diceSet);
  scene.add(root);
  const seatAnchors = Array.from({ length: 4 }, (_, index) => {
    const seat = new THREE.Object3D();
    seat.position.set(Math.sin(index * Math.PI / 2), 0, Math.cos(index * Math.PI / 2));
    scene.add(seat);
    return seat;
  });
  return { root, diceSet, seatAnchors,
    tableInfo: { radius: D.tableRadius * D.tableVisualScale, surfaceY: D.tableHeight } };
}

describe('Snake dice presentation at the rolling seat', () => {
  it('keeps the smaller pyramid, wider table and unchanged world die size', () => {
    expect(D.boardScale / (3.22 * 0.72 * 0.374)).toBeCloseTo(0.86, 8);
    expect(D.tableVisualScale).toBeCloseTo(0.95, 8);
    expect(D.diceSize * D.footprintScale).toBeCloseTo(0.054 * 3.22 * 0.72 * 0.374, 8);
  });
  it('keeps the physical final face visible for a full read hold after a late frame', () => {
    const clock = vi.spyOn(performance, 'now').mockReturnValue(0);
    try {
      const board = makeBoard();
      const die = board.diceSet[0];
      die.userData.setValue = vi.fn();
      const values = [4];
      const basePositions = computeDiceThrowLayout(board, 2, 1).basePositions;
      const visibility = { update: vi.fn(), dispose: vi.fn() };
      const roll = createSnakeDiceRollAnimation([die], { basePositions, values, rollId: 17, visibility });
      const arrived = LUDO_DICE_PRESENTATION_MS + 500;
      expect(roll.update(arrived)).toBe(false);
      expect(die.position).toEqual(basePositions[0]);
      expect(die.userData.setValue).toHaveBeenCalledTimes(1);
      expect(die.userData.setValue).toHaveBeenCalledWith(4);
      clock.mockReturnValue(arrived + 50);
      roll.setTargetValues([4]); // A repeated end event is not a second result.
      expect(roll.update(arrived + SNAKE_DICE_READ_MS - 1)).toBe(false);
      expect(roll.update(arrived + SNAKE_DICE_READ_MS)).toBe(true);
      expect(visibility.dispose).toHaveBeenCalledOnce();
    } finally { clock.mockRestore(); }
  });
  it('parks and hands off in visual seat order for all four seats without rotating the result', () => {
    const board = makeBoard();
    const die = board.diceSet[0];
    die.rotation.x = 0.6;
    const face = die.quaternion.clone();
    const state = { currentId: null, initialized: false };
    for (let seat = 0; seat < 4; seat++) {
      const now = seat * 700;
      updateDiceSeatTransfer(board, state, seat, now, false);
      updateDiceSeatTransfer(board, state, seat, now + 320, false);
      const local = computeDiceThrowLayout(board, seat, 1).basePositions[0];
      expect(die.position.distanceTo(local)).toBeLessThan(1e-9);
      const world = board.root.localToWorld(local.clone());
      const towardsSeat = board.seatAnchors[seat].position.clone();
      expect(world.setY(0).dot(towardsSeat)).toBeGreaterThan(0.4);
      expect(die.quaternion.toArray()).toEqual(face.toArray());
      expect(state.lastSeatIndex).toBe(seat);
      expect(state.seatTransfer).toBeNull();
    }
  });
  it('does not transfer mid-roll, on an extra turn, or after the final result', () => {
    const board = makeBoard();
    const die = board.diceSet[0];
    const state = { currentId: null, initialized: false };
    updateDiceSeatTransfer(board, state, 1, 0, false);
    const initial = die.position.clone();
    state.currentId = 3;
    updateDiceSeatTransfer(board, state, 2, 200, false);
    expect(die.position).toEqual(initial);
    state.currentId = null;
    updateDiceSeatTransfer(board, state, 1, 400, false);
    expect(die.position).toEqual(initial);
    updateDiceSeatTransfer(board, state, 2, 500, false);
    updateDiceSeatTransfer(board, state, 2, 600, false);
    expect(die.position).not.toEqual(initial);
    updateDiceSeatTransfer(board, state, 2, 650, false, true);
    expect(die.position).toEqual(initial);
    expect(state.seatTransfer).toBeNull();
  });
  it('a rebuilt scene takes its current seat and never resumes an old transfer', () => {
    const board = makeBoard();
    const previous = { currentId: null, initialized: false };
    updateDiceSeatTransfer(board, previous, 0, 0, false);
    updateDiceSeatTransfer(board, previous, 3, 20, false);
    expect(previous.seatTransfer?.seat).toBe(3);
    const rebuilt = makeBoard();
    const fresh = { currentId: null, initialized: false };
    updateDiceSeatTransfer(rebuilt, fresh, 2, 500, false);
    expect(fresh.lastSeatIndex).toBe(2);
    expect(fresh.seatTransfer).toBeNull();
    expect(rebuilt.diceSet[0].position).toEqual(computeDiceThrowLayout(rebuilt, 2, 1).basePositions[0]);
  });
});
