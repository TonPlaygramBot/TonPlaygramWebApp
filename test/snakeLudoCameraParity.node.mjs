import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {parse} from '@babel/parser';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {OrbitControls} from '../webapp/node_modules/three/examples/jsm/controls/OrbitControls.js';
import {ARENA_CAMERA_DEFAULTS} from '../webapp/src/utils/arenaCameraConfig.js';
import {SEATED_PLAYER_VIEW} from '../webapp/src/utils/seatedPlayerView.ts';
import {createLudoSeatCamera} from '../webapp/src/utils/ludoSeatCamera.ts';
import {zoomDiceBoard} from '../webapp/src/utils/diceBoardGestures.mjs';

function constants(file) {
  const source=readFileSync(new URL(file,import.meta.url),'utf8');
  const ast=parse(source,{sourceType:'module',plugins:['jsx']});
  const declarations=new Map(ast.program.body.flatMap(n=>n.type==='VariableDeclaration'?n.declarations:[])
    .filter(n=>n.id.type==='Identifier'&&n.init).map(n=>[n.id.name,n.init]));
  const scope=vm.createContext({THREE,ARENA_CAMERA_DEFAULTS,SEATED_PLAYER_VIEW});
  const resolving=new Set();
  const get=name=>{
    if(name in scope)return scope[name];
    const node=declarations.get(name);if(!node||resolving.has(name))return undefined;
    resolving.add(name);
    const walk=n=>{if(!n||typeof n!=='object')return;if(n.type==='Identifier'&&declarations.has(n.name)&&n.name!==name)get(n.name);
      for(const v of Object.values(n)){if(Array.isArray(v))v.forEach(walk);else if(v?.type)walk(v);}};
    walk(node);scope[name]=vm.runInContext(`(${source.slice(node.start,node.end)})`,scope);resolving.delete(name);return scope[name];
  };
  return {get,source};
}
const snake=constants('../webapp/src/components/SnakeBoard3D.jsx');
const ludo=constants('../webapp/src/pages/Games/LudoBattleRoyal.jsx');
const plain=v=>JSON.parse(JSON.stringify(v));
test('production lens, portrait/landscape tuning and zoom bounds match Ludo',()=>{
  for(const name of ['CAMERA_FOV','CAMERA_NEAR','CAMERA_FAR','CAMERA_TARGET_LIFT',
    'PORTRAIT_CAMERA_TUNING','LANDSCAPE_CAMERA_TUNING','CAMERA_EXTRA_LIFT'])
    assert.deepEqual(plain(snake.get(name)),plain(ludo.get(name)),name);
  for(const key of ['fov','near','far','phiMin','phiMax'])assert.equal(snake.get('CAM')[key],ludo.get('CAM')[key],key);
  for(const key of ['minR','maxR'])assert.equal(snake.get('CAM')[key]/snake.get('CAMERA_BASE_RADIUS'),ludo.get('CAM')[key]/ludo.get('CAMERA_BASE_RADIUS'),key);
  assert.equal(snake.get('CAMERA_LOOK_TARGET_FORWARD_BIAS'),ludo.get('PLAYER_VIEW_LOOK_TARGET_FORWARD_BIAS'));
  assert.equal(snake.get('CAMERA_TOPDOWN_RADIUS_FACTOR'),ludo.get('CAMERA_2D_DISTANCE_FACTOR'));
});
test('camera reset participates in the view effect and tracks the live seated head with fixed lens',()=>{
  assert.match(snake.source,/cameraResetKey = 0/);
  assert.match(snake.source,/\[cameraViewMode, cameraResetKey, keyForEffect, activePlayerCount\]/);
  assert.match(snake.source,/return SEATED_PLAYER_VIEW\.fov/);
  assert.doesNotMatch(snake.source,/Math\.atan\(slope \/ 0\.94\)/);
});

test('Ludo fits every corner of the board in the overhead portrait and landscape views', () => {
  const distance = ludo.get('getLudoOverheadDistance');
  const radius = ludo.get('BOARD_RADIUS');
  const polar = ludo.get('CAMERA_2D_TOPDOWN_MIN_POLAR');
  for (const [w, h] of [[360, 800], [390, 844], [430, 932], [844, 390]]) {
    const camera = new THREE.PerspectiveCamera(ludo.get('CAMERA_FOV'), w / h, 0.01, 100);
    camera.position.setFromSphericalCoords(distance(camera.aspect), polar, 0);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();
    for (const x of [radius, -radius]) for (const z of [radius, -radius]) {
      const corner = new THREE.Vector3(x, ludo.get('PLAYFIELD_HEIGHT') * ludo.get('BOARD_SCALE'), z).project(camera);
      assert.ok(Math.abs(corner.x) < 1 && Math.abs(corner.y) < 1, `cropped at ${w}×${h}`);
    }
  }
  assert.ok(distance(360/800) > distance(844/390));
});

test('switching Ludo views during a turn cancels touch, restores the seat and retains camera limits', () => {
  // Exercise the callbacks used by the actual HUD without loading the entire GLB scene.
  const camera = new THREE.PerspectiveCamera(ludo.get('CAMERA_FOV'), 390/844, 0.01, 200);
  camera.position.set(0, 1.3, 1.5);
  const canvas = Object.assign(new EventTarget(), { style: {}, getRootNode: () => canvas });
  const controls = new OrbitControls(camera, canvas);
  controls.enabled = false;
  controls.target.set(0, 0.6, 0);
  controls.minDistance = 0.6;
  controls.maxDistance = 3;
  controls.update();
  const position = camera.position.clone();
  const target = controls.target.clone();
  const cameraLookStateRef = {current:{yaw:0.4, pitch:0, active:true}};
  const overheadRef = {current: false};
  const ui = [];
  let releases = 0;
  const constants = ['CAMERA_BASE_RADIUS', 'CAMERA_2D_MIN_DISTANCE_FACTOR', 'CAMERA_2D_MAX_DISTANCE_FACTOR',
    'CAMERA_2D_TOPDOWN_MIN_POLAR', 'CAMERA_2D_TOPDOWN_MAX_POLAR', 'getLudoOverheadDistance', 'clamp',
    'CAM', 'LUDO_CAMERA_SEAT_LOCK_ENABLED'];
  const source = ludo.source.slice(ludo.source.indexOf('  const applyCameraViewMode ='),
    ludo.source.indexOf('  const players = useMemo', ludo.source.indexOf('  const applyCameraViewMode =')));
  const framing = createLudoSeatCamera(camera, controls.target, ludo.get('BOARD_RADIUS'), ludo.get('DICE_SIZE'));
  const board = new THREE.Group(), dice = new THREE.Group();
  board.add(dice);
  const rails = [[0, .60], [.628, 0], [0, -.60], [-.628, 0]].map(
    ([x, z]) => new THREE.Vector3(x, .625, z)
  );
  framing.setRails(dice, rails, []);
  const [toggle, fit] = vm.runInNewContext(source + '\n[handleToggleCamera2d, applyCameraViewMode]', {
    ...Object.fromEntries(constants.map(key => [key, ludo.get(key)])),
    THREE, useCallback: fn => fn, overheadRef, cameraLookStateRef, setIsCamera2d: value => ui.push(value),
    cameraRef: {current: camera}, controlsRef: {current: controls}, boardLookTargetRef: {current: target},
    cameraSeatLockPositionRef: {}, arenaRef: {current: {tableInfo: {surfaceY: 0.58}}},
    boardGesturesRef: {current: {cancel: () => releases++}}, saved3dCameraStateRef: {},
    cameraTurnStateRef: {current: {framing}}, cancelCameraFocusAnimation() {}, cancelCameraViewAnimation() {}
  });
  toggle();
  assert.equal(overheadRef.current, true);
  assert.deepEqual(cameraLookStateRef.current, {yaw:0, pitch:0, active:false});
  assert.ok(camera.position.y > position.y);
  assert.ok(controls.getPolarAngle() < 0.1);
  zoomDiceBoard(camera, controls, 0.1);
  for (const aspect of [390/844, 844/390, 1, 230/1024]) {
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    fit(true, true);
    camera.updateMatrixWorld();
    assert.ok(Math.abs(controls.getDistance() - controls.minDistance) < 1e-7);
    for (const rail of rails) {
      for (const x of [-.027, .027]) for (const y of [-.027, .027]) for (const z of [-.027, .027]) {
        const p = rail.clone().add(new THREE.Vector3(x, y, z)).project(camera);
        assert.ok(Math.abs(p.x) < .97 && p.y > -.52 && p.y < .9 && Math.abs(p.z) < 1,
          `cropped or under the local HUD at ${aspect}: ${p.toArray()}`);
      }
    }
  }
  zoomDiceBoard(camera, controls, 1.15);
  rails[1].x = .88;
  framing.setRails(dice, rails, []);
  fit(true, true);
  assert.ok(Math.abs(controls.getDistance() / controls.minDistance - 1.15) < 1e-7);
  camera.updateMatrixWorld();
  assert.ok(rails[1].clone().project(camera).x < .95);
  fit(true);
  assert.ok(controls.getDistance() > controls.minDistance, 'reset leaves room to pinch in');
  toggle();
  assert.equal(overheadRef.current, false);
  assert.equal(releases, 2);
  assert.deepEqual(ui, [true, false]);
  assert.ok(camera.position.distanceTo(position) < 1e-7);
  assert.ok(controls.target.equals(target));
  assert.deepEqual([controls.minDistance, controls.maxDistance], [0.6, 3]);
  controls.dispose();
});
