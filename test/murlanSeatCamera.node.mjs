import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { resolveMurlanSeatComposition, resolveMurlanSeatFov } from '../webapp/src/pages/Games/shared/murlanSeatCamera.js';
import { createMurlanHand, fanMetrics } from '../webapp/src/pages/Games/shared/murlanHand.js';

test('Murlan only uses its calibrated portrait lens on narrow phones', () => {
  for (const [width, height] of [[360,800], [390,844], [430,932]]) {
    const fov = resolveMurlanSeatFov(width/height, 52);
    assert.equal(fov, 39.45);
    const magnification = Math.tan(THREE.MathUtils.degToRad(26)) / Math.tan(THREE.MathUtils.degToRad(fov / 2));
    assert.ok(magnification > 1.35 && magnification < 1.37);
  }
  const wide = resolveMurlanSeatFov(.70,52);
  assert.ok(wide > 39.45 && wide < 52);
  for (const aspect of [0, .82, 1, 16/9, Infinity, NaN]) assert.equal(resolveMurlanSeatFov(aspect,52),52);
});

test('Murlan portrait projection changes neither the bottom fan nor raycast contact', () => {
  for (const [width,height] of [[360,800],[390,844],[430,932]]) {
    for (const count of [2,13,27]) {
      const scene = new THREE.Group();
      scene.rotation.y = .12;
      const camera = new THREE.PerspectiveCamera(52,width/height,.1,100);
      camera.position.set(0,2.942,3.6085);camera.lookAt(0,.95,0);
      camera.updateMatrixWorld();
      const geometry = new THREE.BoxGeometry(.312,.437,.005);
      const material = new THREE.MeshBasicMaterial();
      const cards = Array.from({length:count},()=>{
        const m = new THREE.Mesh(geometry,material);
        scene.add(m);
        return m;
      });
      const inset = 12;
      const fan = createMurlanHand(.312,.437,1.08,{matches:true});
      fan.resize(width,height,inset);
      cards.forEach(mesh=>fan.add(mesh,false,false,0,0));
      const measure=()=>{
        fan.update(camera,scene,16);
        scene.updateMatrixWorld(true);
        const point = (m, p) => {
          const ndc=m.localToWorld(p).project(camera);
          return [(1+ndc.x)*width/2,(1-ndc.y)*height/2];
        };
        const res=cards.map(m=>[-1,0,1].map(sign=>point(m,new THREE.Vector3(sign*.156,sign*.2185,0))));
        const last=cards.at(-1), [x,y]=res.at(-1)[1];
        const ray=new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2(x/width*2-1,1-y/height*2),camera);
        assert.ok(ray.intersectObject(last).length, 'legitimate bottom touch still reaches rendered card');
        return res.flat(2);
      };
      const stock=measure();
      camera.fov=resolveMurlanSeatFov(width/height,52);
      camera.updateProjectionMatrix();
      const candidate=measure();
      assert.ok(candidate.every((value,i)=>Math.abs(value-stock[i])<1e-7));
      const metric=fanMetrics(width,height,count,inset);
      assert.ok(Math.abs(candidate[2]-(width/2-(count-1)/2*metric.spacing))<1e-7);
      geometry.dispose();
      material.dispose();
    }
  }
});

test('Murlan’s close portrait lens holds wall rows and table cards in their safe depth bands', () => {
  const standardFov = 52;
  assert.deepEqual(resolveMurlanSeatComposition(52,standardFov),{
    scoreboardScale: 1, scoreboardHeightFactor: 1, scoreboardDrop: 0, tableCardRetreat: 0
  });
  for (const [width,height] of [[360,800],[390,844],[430,932]]) {
    const fov=resolveMurlanSeatFov(width/height,standardFov);
    const fit=resolveMurlanSeatComposition(fov,standardFov);
    assert.ok(fit.scoreboardScale > .73 && fit.scoreboardScale < .75);
    const camera = new THREE.PerspectiveCamera(fov,width/height,.1,100);
    camera.position.set(0,2.94,3.61);
    const look = new THREE.Vector3(0,1.14159144247,0);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    const y = (p) => (1 - new THREE.Vector3(...p).project(camera).y) * height / 2;
    // Approximate default 3D scene bands using the actual place/land coordinates.
    const early = y([0,.724,.405 + .24]);
    const adjusted = y([0,.724,.405 + .24 - fit.tableCardRetreat]);
    assert.ok(early-adjusted > 50, 'near edge of active card clears touch/assist area');
    assert.ok(adjusted < height - 210, 'the card remains above the bottom overlay');
    const panelDistance = -5.4988;
    const panelBase = .722993175 + 1.56 * .75;
    const halfHeight = (3.45 * .75 * .39 / 2) * fit.scoreboardScale * fit.scoreboardHeightFactor;
    const panelTop = y([0, panelBase - fit.scoreboardDrop + halfHeight, panelDistance]);
    const panelBottom = y([0, panelBase - fit.scoreboardDrop - halfHeight, panelDistance]);
    assert.ok(panelTop >= 10, 'whole score plane is visible at the top');
    assert.ok(panelBottom < height * .133, 'score panel leaves room for the larger opponent');
  }
});

test('scoreboard retains the authored finite height before applying the portrait offset', () => {
  const arena = readFileSync(new URL('../webapp/src/pages/Games/MurlanRoyaleArena.jsx', import.meta.url),'utf8');
  assert.match(arena, /const scoreboardY = TABLE_HEIGHT \+ 1\.56 \* MODEL_SCALE;/);
  assert.match(arena, /scoreboard = \{\s*canvas: scoreboardCanvas,\s*baseY: scoreboardY,/);
  assert.match(arena, /scoreboard\.mesh\.position\.y = scoreboard\.baseY - composition\.scoreboardDrop;/);
});
