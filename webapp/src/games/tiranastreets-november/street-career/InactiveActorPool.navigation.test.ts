// @vitest-environment node
import * as T from 'three';
import { expect, it, vi } from 'vitest';
import { InactiveActorPool } from './InactiveActorPool';

it('skips hidden skeleton updates and reuses the same rig with a fresh pose on return', () => {
  const scene = new T.Scene(), pool = new InactiveActorPool();
  const actor = new T.Group(), spine = new T.Bone(), hand = new T.Bone();
  scene.add(actor);
  actor.add(spine);
  spine.add(hand);
  const update = vi.spyOn(hand, 'updateMatrixWorld');
  actor.visible = false;
  scene.updateMatrixWorld(true);
  expect(update).toHaveBeenCalledTimes(1);
  pool.park(scene, actor);
  pool.park(scene, actor);
  expect(pool.children).toEqual([actor]);
  for (let i = 0; i < 90; i++) scene.updateMatrixWorld(true);
  expect(update).toHaveBeenCalledTimes(1);
  // The normal disposal walk still owns a parked skeleton.
  expect(scene.getObjectById(hand.id)).toBe(hand);
  pool.resume(scene, actor);
  actor.visible = true;
  actor.position.x = 7;
  hand.position.x = 0.4;
  scene.updateMatrixWorld();
  expect(update).toHaveBeenCalledTimes(2);
  expect(hand.matrixWorld.elements[12]).toBeCloseTo(7.4);
  expect(actor.parent).toBe(scene);
  expect(pool.children).toHaveLength(0);
  actor.visible = false;
  pool.park(scene, actor);
  actor.removeFromParent();
  expect(scene.getObjectById(hand.id)).toBeUndefined();
});

it('leaves the live actor and parented props alone', () => {
  const scene = new T.Scene(), pool = new InactiveActorPool();
  const actor = new T.Group(), prop = new T.Group();
  scene.add(actor);
  actor.add(prop);
  prop.visible = false;
  pool.park(scene, actor);
  pool.park(scene, prop);
  pool.resume(scene, prop);
  expect(actor.parent).toBe(scene);
  expect(prop.parent).toBe(actor);
  expect(pool.parent).toBeNull();
});
