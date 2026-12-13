import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import { preset, startSession } from '../webapp/src/games/tiranastreets-november/revolucion/session.mjs';
import {
  cameraInput, nextCamera, positionCamera, startCamera, stepCamera, turnCamera, zoomCamera
} from '../webapp/src/games/tiranastreets-november/revolucion/sessionCamera.mjs';

const { PerspectiveCamera, Vector3 } = createRequire(new URL('../webapp/package.json', import.meta.url))('three');
const player = Object.freeze({ x: 2, z: -18 });
const forward = { x: 0, y: 1 };
const kinds = ['follow', 'first', 'orbit', 'overview', 'spectator'];

test('every camera maps the stick to visible right and forward at arbitrary headings', () => {
  for (const mode of ['free', 'sandbox']) {
    for (const aspect of [360 / 800, 390 / 844, 430 / 932, 16 / 9]) {
      const camera = new PerspectiveCamera(60, aspect);
      const view = startSession(preset(mode)).camera;
      assert.deepEqual(cameraInput(view, 0, 1), forward);
      for (const kind of kinds) {
        assert.equal(view.kind, kind);
        for (const yaw of [0, .72, Math.PI / 2, Math.PI, -2.61]) {
          view.yaw = yaw;
          const focus = new Vector3();
          positionCamera(view, camera, focus, player);
          camera.lookAt(focus);
          camera.updateProjectionMatrix();
          camera.updateMatrixWorld();
          const project = (x, y) => {
            const move = cameraInput(view, x, y);
            return focus.clone().add(new Vector3(move.x, 0, -move.y).multiplyScalar(.08)).project(camera);
          };
          const right = project(1, 0), ahead = project(0, 1);
          assert.ok(right.x > 0 && Math.abs(right.y) < 1e-10);
          assert.ok(ahead.y > 0 && Math.abs(ahead.x) < 1e-10);
          if (kind !== 'first') {
            const body = new Vector3(player.x, .9, player.z).project(camera);
            assert.ok(Math.abs(body.x) < 1 && Math.abs(body.y) < 1);
          }
        }
        nextCamera(view);
      }
      assert.equal(view.kind, 'follow');
    }
  }
});

test('stale officer settings cannot reverse the opening view or the input axes', () => {
  for (const mode of ['police', 'sandbox']) {
    const u = startSession({...preset('sandbox'), mode, police:true});
    assert.deepEqual(u.camera, startCamera());
    assert.equal(u.playerYaw, 0);
    assert.deepEqual(stepCamera(u.camera, player, forward, .1), forward);
    nextCamera(u.camera);
    assert.deepEqual(cameraInput(u.camera, 1, 0), {x:1, y:0});
  }
});

test('spectator pans without moving the player, stops on pause and reattaches on exit', () => {
  const view = startCamera();
  for (let i = 1; i < kinds.length; i++) nextCamera(view);
  assert.deepEqual(stepCamera(view, player, forward, .25), { x: 0, y: 0 });
  assert.equal(view.x, player.x);
  assert.equal(view.z, player.z - 2);
  const paused = { ...view };
  stepCamera(view, player, { ...forward, zoom: 1, lookX: 1 }, 0);
  assert.deepEqual(view, paused);
  stepCamera(view, player, forward, 20);
  assert.equal(view.z, -72);
  assert.equal(nextCamera(view), 'follow');
  assert.deepEqual(stepCamera(view, player, forward, .25), forward);
  assert.deepEqual(view, startCamera());
});

test('keyboard look and zoom follow the same direction and bounds as gestures', () => {
  const view = startCamera(), keys = startCamera();
  for (const kind of kinds) {
    nextCamera(view);
    nextCamera(keys);
    stepCamera(keys, player, { ...forward, lookX: 1, lookY: -1, zoom: 1 }, .2);
    turnCamera(view, .4, -.2);
    zoomCamera(view, Math.exp(.2));
    assert.equal(keys.yaw, view.yaw);
    assert.equal(keys.pitch, view.pitch);
    assert.equal(keys.zoom, view.zoom);
    turnCamera(view, -200, -200);
    zoomCamera(view, 1e6);
    assert.ok(Math.abs(view.pitch) < Math.PI / 2 && view.zoom === 2.25, kind);
    turnCamera(view, 200, 200);
    zoomCamera(view, 1e-6);
    assert.ok(Math.abs(view.pitch) < Math.PI / 2 && view.zoom === .65, kind);
    Object.assign(keys, view);
  }
});

test('a nearby roof raises the orbit camera without shifting screen right', () => {
  const camera = new PerspectiveCamera();
  const view = startCamera();
  nextCamera(view);
  nextCamera(view);
  const truck = { x: 8.45, z: -14 };
  const near = { x: 6, z: -19 };
  const focus = new Vector3();
  positionCamera(view, camera, focus, near);
  const original = camera.position.clone();
  positionCamera(view, camera, focus, near, [truck]);
  assert.ok(camera.position.y > original.y);
  assert.equal(camera.position.x, original.x);
  assert.equal(camera.position.z, original.z);
  positionCamera(view, camera, focus, near, [{ ...truck, state: 'refill' }]);
  assert.deepEqual(camera.position, original);
});

test('orbit lift tracks visible geometry only and immediately reverses with the view',()=>{
  const camera=new PerspectiveCamera(60,390/844);
  const view=startCamera();
  view.kind='orbit';
  view.pitch=-.24;
  const focus=new Vector3();
  const truck={x:player.x+2.45,z:player.z+3};
  const height=(items)=>{
    positionCamera(view,camera,focus,player,items);
    return camera.position.y;
  };
  const base=height([]);
  const partial=height([truck]);
  assert.ok(partial>base);
  assert.equal(height([{...truck,visible:false}]),base);
  assert.equal(height([{...truck,offStreet:true}]),base);
  const high=height([{...truck,x:player.x}]);
  assert.ok(high>partial);
  assert.equal(height([truck]),partial);
  view.kind='first';
  assert.equal(height([truck]),1.605);
});
