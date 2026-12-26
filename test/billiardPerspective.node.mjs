import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { applyBilliardPlayerView, captureRoyalPlayerView } from '../webapp/src/pages/Games/shared/royalCameraControls.ts';
import { poolRoyalPlayerLookTarget } from '../webapp/src/pages/Games/shared/poolRoyalPlayerPose.ts';

test('eye midpoint projects the white at 64% screen height on rotated and scaled tables',()=>{
  for (const [width,height] of [[360,800],[390,844],[430,932],[844,390]]) {
    const source=new T.PerspectiveCamera(45,width/height,.01,2000);
    source.position.set(3,6,7);
    source.lookAt(0,0,0);
    source.zoom=1.3;
    source.updateProjectionMatrix();
    source.updateMatrixWorld(true);
    const lens=new T.PerspectiveCamera();
    const table=new T.Group();
    table.scale.setScalar(.42);
    table.position.set(2,-3,5);
    table.rotation.y=1.2;
    const ball=new T.Vector3(10,1,12), position=new T.Vector3(12,5,24);
    const pose={position,target:poolRoyalPlayerLookTarget(position,ball),blend:1};
    const camera=applyBilliardPlayerView(source,lens,table,pose,0);
    assert.equal(camera,lens);
    assert.ok(camera.position.distanceTo(table.localToWorld(position.clone()))<1e-8);
    const pixel=table.localToWorld(ball.clone()).project(camera);
    assert.ok(Math.abs(pixel.x)<1e-6 && Math.abs(pixel.y+.28)<1e-6);
    const aim=camera.getWorldDirection(new T.Vector3()).add(camera.position);
    const frozen=captureRoyalPlayerView(camera,aim,table,null);
    assert.ok(frozen.position.distanceTo(position)<1e-8);
    assert.equal(frozen.zoom,1);
    const eye=camera.position.clone();
    applyBilliardPlayerView(source,lens,table,pose,.5);
    assert.ok(lens.position.distanceTo(eye.lerp(source.position,.5))<1e-8);
    assert.equal(applyBilliardPlayerView(source,lens,table,pose,1),source);
    assert.equal(source.zoom,1.3);
    assert.deepEqual(source.position,new T.Vector3(3,6,7));
    assert.equal(applyBilliardPlayerView(source,lens,table,{...pose,target:position},0),source);
  }
});

test('near-rail right-handed address brings the shaft onto the portrait sightline without moving the white', () => {
  const table = new T.Group();
  const source = new T.PerspectiveCamera(45, 390 / 844, .04, 2000);
  const lens = new T.PerspectiveCamera();
  const ball = new T.Vector3(-3.0249, 1.6086, -48.035);
  const position = new T.Vector3(23.8589, 20.6097, -48.7441);
  const forward = new T.Vector3(-.8518, 0, .5238).normalize();
  const tip = ball.clone().addScaledVector(forward, -12).setY(ball.y + 1.4);
  const view = {position, target: poolRoyalPlayerLookTarget(position, ball), blend: 1};
  for (let frame = 0; frame <= 20; frame++) {
    applyBilliardPlayerView(source, lens, table, view, 0, ball, forward, frame / 20);
    assert.equal(lens.position.y, position.y);
    assert.ok(Math.abs(lens.position.distanceTo(ball) - position.distanceTo(ball)) < 1e-6);
    const pixel = ball.clone().project(lens);
    assert.ok(Math.abs(pixel.x) < 1e-6 && Math.abs(pixel.y + .28) < 1e-6);
    if (!frame) assert.ok(lens.position.equals(position));
  }
  const shaft = tip.clone().project(lens);
  assert.ok(Math.abs(shaft.x) < 1e-6 && shaft.y < -.28 && shaft.y > -1);
});
