import * as T from 'three';
import { expect, test, vi } from 'vitest';
import { groundHeight } from '../tirana-east/terrainCore.mjs';
import { WalkingPavement } from './WalkingPavement';
import { StreetRenderer } from './street-career/StreetRenderer';

function triangle(code = 32, x = -10, y = 0, z = -10) {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute([
    x, y + .115, z, x, y + .115, z + 4, x + 4, y + .23, z
  ], 3));
  g.setAttribute('corridorMaterial', new T.Uint8BufferAttribute([code, 0, code, 0, code, 0], 2));
  return g;
}

test('only the clipped top raises feet, following the actual lip and slope across bins', () => {
  for (const code of [32, 63]) {
    const g = triangle(code);
    const p = new WalkingPavement({ raisedPavingAt: () => g });
    for (const [x, z, level] of [[-10, -10, .115], [-8, -9, .1725], [-6, -10, .23], [-7, -7, .11]]) {
      p.reset();
      expect(.11 + p.update(x, .11, z, 0)).toBeCloseTo(level, 6);
    }
    g.dispose();
  }
  for (const g of [triangle(19), triangle(31), triangle(64), new T.BufferGeometry()]) {
    expect(new WalkingPavement({ raisedPavingAt: () => g }).update(-8, .08, -9, 0)).toBe(0);
    g.dispose();
  }
});

test('district floor changes preserve the same foot level, ignoring bridge and upper floors', () => {
  const g = triangle();
  const raisedPavingAt = vi.fn(() => g), p = new WalkingPavement({ raisedPavingAt });
  expect(p.update(-8, .11, -9, .01)).toBeCloseTo(.0625);
  expect(p.update(-8, .08, -9, .01)).toBeCloseTo(.0925);
  expect(p.update(-8, .18, -9, .01)).toBe(0);
  expect(p.update(-8, 3.08, -9, .01)).toBe(0);
  expect(raisedPavingAt).toHaveBeenCalledTimes(2);
  g.dispose();
});

test('draped terrain is subtracted once', () => {
  const x = 6900, z = -120, hill = groundHeight(x, z);
  expect(hill).toBeGreaterThan(1);
  const g = triangle(40, x, hill, z);
  const p = new WalkingPavement({ raisedPavingAt: () => g });
  expect(p.update(x, hill + .08, z, 0)).toBeCloseTo(.035, 4);
  g.dispose();
});

test('cell replacement, pause and step-downs are rate-independent, teleportation never carries lift', () => {
  const g = triangle(), path = triangle(19);
  const samples = [30, 60, 120].map(hz => {
    let geo: T.BufferGeometry | undefined;
    const p = new WalkingPavement({ raisedPavingAt: () => geo });
    const step = () => p.update(-8, .08, -9, 1 / hz);
    expect(step()).toBe(0);
    geo = g;
    expect(p.update(-8, .08, -9, 0)).toBe(0);
    for (let i = 0; i < hz / 10; i++) step();
    const high = p.lift;
    geo = path;
    for (let i = 0; i < hz / 10; i++) step();
    const low = p.lift;
    expect(low).toBeGreaterThan(0);
    expect(low).toBeLessThan(high);
    expect(p.update(15, .08, 12, 1 / hz)).toBe(0);
    return [high, low];
  });
  for (const [high, low] of samples) {
    expect(high).toBeCloseTo(samples[0][0], 8);
    expect(low).toBeCloseTo(samples[0][1], 8);
  }
  g.dispose();
  path.dispose();
});

test.each(['solo', 'royale-local-3d'])('%s keeps Turi and the camera together without moving the simulated player', mode => {
  const g = triangle(), pavement = new WalkingPavement({ raisedPavingAt: () => g });
  const camera = new T.PerspectiveCamera(74, 390 / 844, .15, 600);
  const update = vi.fn(), body = Object.freeze({ y: .08, eye: 1.7, grounded: true });
  const player = { x: -8, z: -9, health: 100, carId: '' };
  const state = { mode, players: { local: player }, cars: [{ id: 'bus' }], npcs: [], elapsed: 0 };
  const rig = {
    pavement, camera, eyeView: true, walkingEye: new T.Vector3(), yaw: 0, pitch: 0,
    settings: { fov: 74, walkingView: 'shoulder' }, airMobility: {}, royalePickupTimes: new WeakMap(),
    landscape: { setLanaRider() {} }, bodyRig: { update, setEyeView() {}, weapon: {} },
    followCamera: { reset() {}, update: vi.fn() },
    simulation: { body, flight: {}, access: { parachute: { open: false } },
      eye: () => ({ x: -8, y: body.y + body.eye, z: -9 }), cars: () => [],
      world: { cast: () => ({ point: { x: -8, y: 1.78, z: -25 }, distance: 16 }) } }
  };
  const proto = StreetRenderer.prototype as any;
  const present = () => proto.presentLocalPlayer.call(rig, {}, state, 'local', 1 / 60);
  const view = () => proto.presentFirstPerson.call(rig, state, 'local', 1 / 60);
  for (let i = 0; i < 3; i++) { present(); view(); }
  expect(update.mock.lastCall![2].y).toBeCloseTo(.1725);
  expect(camera.position.y).toBeCloseTo(.1725 + body.eye);
  rig.eyeView = false;
  view();
  expect(rig.followCamera.update.mock.lastCall![1].anchor.y).toBeCloseTo(.1725 + body.eye);
  expect(body.y).toBe(.08);
  player.carId = 'bus';
  present();
  expect(pavement.lift).toBe(0);
  expect(update.mock.lastCall![2]).toBe(body);
  g.dispose();
});
