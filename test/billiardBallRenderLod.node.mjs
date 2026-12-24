import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import {
  billiardScreenDiameter,
  chooseBilliardDetail,
  createBilliardBallRenderLod
} from '../webapp/src/pages/Games/shared/billiardBallRenderLod.js';

test('pixel hysteresis never reduces unknown or close geometry', () => {
  for (const prior of ['far','medium','full']) {
    assert.equal(chooseBilliardDetail(Infinity, prior), 'full');
    assert.equal(chooseBilliardDetail(0, prior), 'full');
    assert.equal(chooseBilliardDetail(83, prior), 'full');
    assert.equal(chooseBilliardDetail(30, prior), 'far');
  }
  assert.equal(chooseBilliardDetail(35, 'far'), 'far');
  assert.equal(chooseBilliardDetail(35, 'medium'), 'medium');
  assert.equal(chooseBilliardDetail(71, 'full'), 'full');
  assert.equal(chooseBilliardDetail(80, 'medium'), 'medium');
});

test('screen diameter is an upper bound for the transformed true sphere', () => {
  const radius = 1.234;
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius,80,60));
  const parent = new THREE.Group();
  parent.add(mesh);
  const pos = new THREE.Vector3();
  const projected = new THREE.Vector3();
  const center = new THREE.Vector3();
  let seed = 17283;
  const rnd = () => (seed = (Math.imul(seed,1664525)+1013904223) >>> 0) / 4294967296;
  let samples = 0;
  for (let i=0; i<960; i++) {
    const viewport = i%2===0 ? new THREE.Vector2(390*2,844*2) : new THREE.Vector2(844*2,390*2);
    const aspect=viewport.x/viewport.y;
    const camera = i%3===0
      ? new THREE.OrthographicCamera(-50*aspect,50*aspect,50,-50,.01,1000)
      : new THREE.PerspectiveCamera(32+60*rnd(),aspect,.01,1000);
    camera.position.set(0,20+rnd()*60,60);
    camera.lookAt(0,0,0);
    camera.updateWorldMatrix(true,false);
    parent.position.set(rnd()*20-10,rnd()*6-3,rnd()*20-10);
    parent.scale.set(.6+rnd(),.6+rnd(),.6+rnd());
    parent.rotation.set(rnd(),rnd(),rnd());
    mesh.position.set(rnd()*35-17.5,rnd()*10,rnd()*42-21);
    mesh.scale.set(.6+rnd(),.6+rnd(),.6+rnd());
    mesh.rotation.set(rnd(),rnd(),rnd());
    const diameter = billiardScreenDiameter(mesh,camera,radius,viewport);
    center.setFromMatrixPosition(mesh.matrixWorld).project(camera);
    if (!Number.isFinite(diameter)) continue;
    for(let j=0; j<96; j++) {
      const y=2*rnd()-1, a=rnd()*2*Math.PI, xz=Math.sqrt(1-y*y);
      pos.set(Math.cos(a)*xz,y,Math.sin(a)*xz).multiplyScalar(radius);
      projected.copy(pos).applyMatrix4(mesh.matrixWorld).project(camera);
      // NDC delta × viewport dimension equals twice pixel displacement.
      assert.ok(Math.abs(projected.x-center.x)*viewport.x<=diameter+1e-7);
      assert.ok(Math.abs(projected.y-center.y)*viewport.y<=diameter+1e-7);
      samples++;
    }
  }
  assert.ok(samples>90000);
  const near = new THREE.PerspectiveCamera(50,1,1,100);
  near.updateWorldMatrix(true,false);
  parent.position.set(0,0,0);
  parent.scale.setScalar(1);
  parent.rotation.set(0,0,0);
  mesh.position.set(0,0,-1.5);
  mesh.scale.setScalar(1);
  assert.equal(billiardScreenDiameter(mesh,near,radius,new THREE.Vector2(400,400)),Infinity);
});

test('actual render window changes only eligible meshes; raycast geometry, material and state restore even on failures',()=>{
  const radius = 1;
  const full = new THREE.SphereGeometry(radius,80,60);
  const material = new THREE.MeshPhysicalMaterial({color:'red'});
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(72,390/844,.1,1000);
  const ball = (id,z,visible=true) => {
    const mesh = new THREE.Mesh(full,material);
    mesh.position.set(0,0,z);
    mesh.visible=visible;
    scene.add(mesh);
    return {id, mesh, pos:new THREE.Vector2(0,z), vel:new THREE.Vector2(1,2)};
  };
  const balls=[ball('cue',-100), ball('far',-100), ball('medium',-20), ball('close',-6), ball('hidden',-100,false)];
  const original=balls.map(b=>[b.mesh.position.toArray(), b.pos.toArray(), b.vel.toArray()]);
  const lod=createBilliardBallRenderLod(full,radius);
  const rendered = new Set();
  const renderer={
    getDrawingBufferSize(v){return v.set(390,844)},
    render(){
      assert.equal(balls[0].mesh.geometry,full);
      assert.equal(balls[1].mesh.geometry.parameters.widthSegments,32);
      assert.equal(balls[2].mesh.geometry.parameters.widthSegments,48);
      assert.equal(balls[3].mesh.geometry,full);
      assert.equal(balls[4].mesh.geometry,full);
      for(const b of balls) assert.equal(b.mesh.material,material);
      rendered.add(balls[1].mesh.geometry);
      rendered.add(balls[2].mesh.geometry);
    }
  };
  for(let i=0;i<20;i++){
    lod.render(renderer,scene,camera,balls);
    for(const b of balls) assert.equal(b.mesh.geometry,full);
  }
  assert.equal(rendered.size,2);
  let disposed=0;
  for(const geometry of rendered) geometry.addEventListener('dispose',()=>disposed++);
  const realRender=renderer.render;
  renderer.render=()=>{realRender();throw Error('simulated context error')};
  assert.throws(()=>lod.render(renderer,scene,camera,balls),/context error/);
  for(const b of balls) assert.equal(b.mesh.geometry,full);
  assert.deepEqual(balls.map(b=>[b.mesh.position.toArray(),b.pos.toArray(),b.vel.toArray()]),original);
  // Original full mesh is again used for the actual input-style raycast.
  scene.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(),new THREE.Vector3(0,0,-1));
  assert.equal(ray.intersectObjects(balls.map(b=>b.mesh),true)[0].object,balls[3].mesh);
  lod.dispose();
  lod.dispose();
  assert.equal(disposed,2);
});

test('both live and replay render calls use the same reversible wrapper, cleanup disposes variants',()=>{
  for(const name of ['PoolRoyale','SnookerRoyal']){
    const src=fs.readFileSync(new URL('../webapp/src/pages/Games/'+name+'.jsx', import.meta.url),'utf8');
    assert.equal([...src.matchAll(/ballRenderLod\.render\(renderer, scene, (?:frameCamera \?\? camera|renderCamera), balls\)/g)].length,2);
    assert.equal([...src.matchAll(/const ballRenderLod = createBilliardBallRenderLod\(BALL_GEOMETRY, BALL_R\);/g)].length,1);
    assert.match(src,/ballRenderLod\.dispose\(\);\s+renderer\.dispose\(\);/);
  }
});
