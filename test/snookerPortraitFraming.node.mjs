import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { snookerPortraitZoom } from '../webapp/src/pages/Games/snookerPortraitFraming.ts';
import { royalCueLineView } from '../webapp/src/pages/Games/shared/royalCameraControls.ts';

const view = (width, fov=66) => {
  const camera = new T.PerspectiveCamera(fov, width / 844, .04, 4000);
  camera.position.set(0, 65, 90);
  camera.lookAt(0, 2, 0);
  camera.updateMatrixWorld();
  return camera;
};

test('standing Snooker framing increases apparent ball and table extent without moving camera or table', () => {
  for (const width of [360, 390, 430]) {
    const table = new T.Group();
    const camera = view(width);
    const cue = { active:true, pos:{x:0,y:0} };
    const sideBall = { active:true, pos:{x:10,y:1} };
    const pockets = [-17,17].flatMap(x=>[-24,0,24].map(y=>({x,y})));
    const cameraBefore = { position:camera.position.clone(), quaternion:camera.quaternion.clone(), projection:camera.projectionMatrix.clone() };
    const worldBefore = table.matrixWorld.clone();
    const zoom = snookerPortraitZoom(camera, table, [cue,sideBall], cue, pockets, 2, 1, 1);
    assert.ok(zoom > 1.08 && zoom <= 1.24, 'safe visible gains at width ' + width);
    assert.deepEqual(camera.position,cameraBefore.position);
    assert.deepEqual(camera.quaternion.toArray(),cameraBefore.quaternion.toArray());
    assert.deepEqual(camera.projectionMatrix,cameraBefore.projection);
    assert.deepEqual(table.matrixWorld,worldBefore);
    const projectedWidth = (x,y,z,r) =>
      Math.abs(new T.Vector3(x+r,y,z).project(camera).x - new T.Vector3(x-r,y,z).project(camera).x) * width / 2;
    const baseline = projectedWidth(0,2,0,1);
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    assert.ok(Math.abs(projectedWidth(0,2,0,1) / baseline - zoom) < 1e-10);
    for (const p of pockets) {
      const projected = new T.Vector3(p.x, 2, p.y).project(camera);
      assert.ok(Math.abs(projected.x) < .97 && Math.abs(projected.y) < .97);
    }
  }
});

test('a ball near the visible edge limits the automatic lens, and desktop or cue views are stock',()=>{
  const table = new T.Group();
  const camera = view(390);
  const cue = { active:true, pos:{x:0,y:0} };
  const blocker = { active:true, pos:{x:30,y:7} };
  const clear = snookerPortraitZoom(camera, table, [cue], cue, [], 2, 1, 1);
  const limited = snookerPortraitZoom(camera, table, [cue,blocker], cue, [], 2, 1, 1);
  assert.ok(limited >= 1 && limited < clear);
  assert.equal(snookerPortraitZoom(camera, table, [cue], cue, [], 2, 1, 0.4),1);
  assert.equal(snookerPortraitZoom(view(950), table, [cue], cue, [], 2, 1, 1),1);
});

test('the existing shared close cue view projects Snooker and Pool balls equivalently',()=>{
  for (const width of [360,390,430]) {
    const measure = radius => {
      const center = new T.Vector3(0,2,0);
      const eye = royalCueLineView(center,new T.Vector3(0,0,1), radius / .0525 * 1.5 * 1.35,radius);
      const camera = view(width,eye.fov);
      camera.position.copy(eye.position);
      camera.lookAt(eye.target);
      camera.updateMatrixWorld();
      return Math.abs(center.clone().add(new T.Vector3(radius,0,0)).project(camera).x
        - center.clone().add(new T.Vector3(-radius,0,0)).project(camera).x) * width / 2;
    };
    assert.ok(Math.abs(measure(.9)-measure(1.5))<1e-9);
  }
});

test('Snooker wires the lens only into normal local play and uses it for draw and picking',()=>{
  const s = readFileSync(new URL('../webapp/src/pages/Games/SnookerRoyal.jsx', import.meta.url),'utf8');
  assert.match(s,/renderCamera === camera && !shooting && !shootingRef\.current &&\s*!cueAnimating && !remoteShotActiveRef\.current && !replayPlaybackActive &&\s*!topViewRef\.current && !lookModeRef\.current/);
  assert.match(s,/portraitPlayCamera\.copy\(camera, false\);\s*portraitPlayCamera\.zoom = portraitZoom;\s*portraitPlayCamera\.updateProjectionMatrix\(\);\s*renderCamera = portraitPlayCamera;/);
  assert.match(s,/activeRenderCameraRef\.current = renderCamera;\s*return renderCamera;/);
  assert.match(s,/const currentCamera = activeRenderCameraRef\.current \?\? camera;\s*ray\.setFromCamera\(pointer, currentCamera\);/);
});
