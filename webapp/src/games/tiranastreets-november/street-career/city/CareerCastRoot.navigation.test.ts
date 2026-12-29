// @vitest-environment node
import { Bone, Group, Scene, Vector3 } from 'three';
import { expect, it, vi } from 'vitest';
import { CareerCastRoot } from './CareerCastRoot';

it('skips sleeping branches, never a hidden bone inside an active rig, and wakes in the current frame', () => {
  const scene = new Scene(),
    root = new CareerCastRoot(),
    actor = new Group(),
    bone = new Bone();
  scene.add(root);
  root.add(actor);
  actor.add(bone);
  bone.visible = false;
  bone.position.set(0, 2, 0);
  const walk = vi.spyOn(bone, 'updateMatrixWorld');
  const world = () => new Vector3().setFromMatrixPosition(bone.matrixWorld);
  scene.updateMatrixWorld();
  expect(world().toArray()).toEqual([0, 2, 0]);
  root.visible = false;
  scene.position.x = 5;
  scene.updateMatrixWorld(true);
  root.visible = true;
  actor.visible = false;
  root.rotation.y = Math.PI / 2;
  actor.position.set(0, 0, 3);
  scene.updateMatrixWorld(true);
  expect(walk).toHaveBeenCalledTimes(1);
  expect(world().toArray()).toEqual([0, 2, 0]);
  actor.visible = true;
  scene.updateMatrixWorld();
  expect(walk).toHaveBeenCalledTimes(2);
  expect(world().distanceTo(new Vector3(8, 2, 0))).toBeLessThan(1e-6);
  root.visible = false;
  root.position.x = -4;
  expect(bone.getWorldPosition(new Vector3()).x).toBeCloseTo(4);
});
