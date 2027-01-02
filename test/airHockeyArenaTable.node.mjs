import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { fitArenaCamera } from '../webapp/src/components/airHockey/arenaCamera.mjs';
import { buildAirHockeyArenaPieces, buildAirHockeyArenaTable, arenaTableMetrics, rinkDecalMetrics } from '../webapp/src/components/airHockey/arenaTable.mjs';
import { bindAirHockeyPointer } from '../webapp/src/components/airHockey/pointer.mjs';
import { AIR_HOCKEY_DIMENSIONS as D, SOURCE_FIELD as S } from '../webapp/src/components/airHockey/model.ts';
import { resolveAirHockeyRails } from '../webapp/src/components/airHockey/collisions.ts';

const field = { w: D.playfieldWidth, h: D.playfieldHeight, goalW: D.playfieldWidth * S.goalHalfWidth / S.halfWidth };
const bounds = (object) => new THREE.Box3().setFromObject(object);
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .00005, `${actual} differs from ${expected}`);

// Inspect individual contact planes, not the union of both ends of a batch.
function partsNamed(table, name) {
  return table.group.children.filter(mesh => mesh.name === name).flatMap(mesh => {
    if (!mesh.isInstancedMesh) return [mesh];
    return Array.from({ length: mesh.count }, (_, index) => {
      const part = new THREE.Mesh(mesh.geometry, mesh.material);
      mesh.getMatrixAt(index, part.matrix);
      part.matrix.decompose(part.position, part.quaternion, part.scale);
      return part;
    });
  });
}

test('rink perforations use a square physical pitch and circular holes on the existing atlas', () => {
  for (const size of [[768, 1536], [512, 1024], [1440, 900]]) {
    const [width, height] = size;
    const { yPerX, columnPitch, rowPitch } = rinkDecalMetrics(field, width, height);
    near(columnPitch * field.w / width, rowPitch * field.h / height);
    near(1.55 * field.w / width, 1.55 * yPerX * field.h / height);
  }
});

test('authored table aligns with the simulation surface, end openings, side rails and floor', () => {
  const goalMaterial = new THREE.MeshStandardMaterial();
  const table = buildAirHockeyArenaTable(field, goalMaterial);
  const find = name => partsNamed(table, name);
  const deck = bounds(find('air-hockey-playing-plane')[0]);
  near(deck.min.x, -field.w / 2);
  near(deck.max.z, field.h / 2);
  near(deck.min.y, 0);
  const { rail, floorY } = arenaTableMetrics(field);
  const radius = field.w * .0285;
  for (const end of [-1, 1]) {
    const colliders = find('inner end bumper').filter((m) => Math.sign(m.position.z) === end);
    const [left, right] = colliders.sort((a, b) => a.position.x - b.position.x).map(bounds);
    near(left.max.x, -field.goalW / 2);
    near(right.min.x, field.goalW / 2);
    near(end > 0 ? left.min.z : left.max.z, end * field.h / 2);
    assert.equal(resolveAirHockeyRails({ x: right.min.x - radius - .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), end > 0 ? 'south-goal' : 'north-goal');
    assert.equal(resolveAirHockeyRails({ x: right.min.x - radius + .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), 'post');
    assert.equal(resolveAirHockeyRails({ x: right.min.x + radius + .03, z: end * field.h / 2 }, { x: 0, z: end * 4 }, field, radius), 'rail');
    const returnBed = find('dark goal return bed').find((m) => Math.sign(m.position.z) === end);
    const returnBounds = bounds(returnBed);
    near(end > 0 ? returnBounds.min.z : returnBounds.max.z, end * field.h / 2);
  }
  const [left, right] = find('inner side bumper').map(bounds);
  near(left.max.x, -field.w / 2);
  near(right.min.x, field.w / 2);
  near(bounds(table.group).min.y, floorY);
  assert.ok(rail > radius);
  assert.equal(find('goal target strip').length, 2);
  assert.ok(find('goal target strip').every((m) => m.material === goalMaterial));
  const geometries = new Set(table.group.children.map((mesh) => mesh.geometry));
  const disposals = new Map();
  for (const geometry of geometries) geometry.addEventListener('dispose', () => disposals.set(geometry, (disposals.get(geometry) || 0) + 1));
  let externalDisposals = 0;
  goalMaterial.addEventListener('dispose', () => externalDisposals++);
  table.dispose();
  assert.equal(disposals.size, geometries.size);
  assert.ok([...disposals.values()].every((count) => count === 1));
  assert.equal(externalDisposals, 0);
});

test('static rink batches keep both support angles, emissive zones and the full hardware count', () => {
  const goal = new THREE.MeshStandardMaterial();
  const table = buildAirHockeyArenaTable(field, goal);
  const parts = table.group.children;
  assert.ok(parts.length <= 32, '65 separate meshes before batching');
  assert.equal(parts.reduce((n, p) => n + (p.isInstancedMesh ? p.count : 1), 0), 166);
  const legs = partsNamed(table, 'angled cabinet support');
  assert.equal(legs.length, 4);
  for (const leg of legs) near(leg.rotation.z, -Math.sign(leg.position.x) * .09);
  for (const name of ['side light diffuser', 'color-coded end cap', 'cabinet side light', 'goal apron light']) {
    const lights = partsNamed(table, name);
    assert.equal(lights.length, name === 'goal apron light' ? 2 : 4);
    for (const light of lights) {
      assert.equal(light.material.emissive.getHex(), light.position.z < 0 ? 0x0274ee : 0xf91709);
    }
  }
  table.dispose();
  goal.dispose();
});

test('new mallets and puck sit on the deck with geometry matching exact hit radii', () => {
  const m = field.w * .072, p = field.w * .0285;
  const a = new THREE.Group(), b = new THREE.Group(), material = new THREE.MeshStandardMaterial();
  const pieces = buildAirHockeyArenaPieces(m, p, [a, material], [b, material], material);
  for (const mallet of [a, b]) {
    near(bounds(mallet).min.y, 0);
    near(bounds(mallet).max.x, m);
    near(bounds(mallet).max.y, pieces.gripHeight);
  }
  const [body,mark]=pieces.puckGroup.children;
  assert.equal(body.material,material);
  assert.equal(pieces.puckGroup.children.length,2);
  const rgb=mark.geometry.attributes.color;
  assert.equal(rgb.count,mark.geometry.attributes.position.count);
  assert.ok(mark.geometry.index.count / 3 <= 96);
  const middle = rgb.getY(Math.floor(rgb.count / 2));
  assert.ok(middle - Math.max(rgb.getY(0), rgb.getY(rgb.count - 1)) > .69);
  assert.ok(mark.material.roughness>.45);
  let disposed=0;
  mark.material.addEventListener('dispose',()=>disposed++);
  near(bounds(pieces.puckGroup).min.y, 0);
  near(bounds(pieces.puckGroup).max.x, p);
  assert.ok(bounds(pieces.puckGroup).max.y < pieces.gripHeight * .3);
  pieces.dispose();
  assert.equal(disposed,1);
});

test('a moving puck has one visible surface through the hub and printed bands in both camera views', () => {
  const m = field.w * .072, p = field.w * .0285;
  const skin = new THREE.MeshStandardMaterial();
  const pieces = buildAirHockeyArenaPieces(m, p, [new THREE.Group(), skin], [new THREE.Group(), skin], skin);
  const puck = pieces.puckGroup;
  const [body, ink] = puck.children;
  const table = arenaTableMetrics(field);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 1200);
  const ray = new THREE.Raycaster();
  const lidY = bounds(puck).max.y;
  try {
    for (const [width, height] of [[360, 800], [390, 844], [844, 390]]) {
      for (const lift of [.45, 1, 1.85, null]) {
        fitArenaCamera(camera, table, {
          width, height, lift, topView: lift === null, surfaceY: D.surfaceY, centerZ: 0,
          top: width > height ? 8 : 121, bottom: width > height ? 8 : lift === null ? 88 : 146
        });
        for (const side of [-1, 0, 1]) {
          puck.position.set(side * (field.w / 2 - p), D.surfaceY + .015, side * field.h * .41);
          puck.updateMatrixWorld();
          for (const [r, piece] of [[.14, body], [.5, ink], [.63, ink], [.83, ink]]) {
            // Sample between radial seams so a ray never hits a shared edge.
            const sample = puck.localToWorld(new THREE.Vector3(r * p * Math.cos(.17), lidY, r * p * Math.sin(.17)));
            ray.setFromCamera(sample.project(camera), camera);
            const hits = ray.intersectObject(puck);
            assert.equal(hits.length, 1, `double surface or hole at ${r}R, lift ${lift}, side ${side}`);
            assert.equal(hits[0].object, piece);
          }
        }
      }
    }
  } finally {
    pieces.dispose();
    skin.dispose();
  }
});

test('touch drag holds one pointer across halfway, then stops and recovers after every cancellation path', () => {
  class Surface extends EventTarget {
    captured = null;
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return id === this.captured; }
    releasePointerCapture(id) {
      this.captured = null;
      this.emit('lostpointercapture', { pointerId: id });
    }
    emit(type, attrs) {
      this.dispatchEvent(Object.assign(new Event(type), { pointerType: 'touch', pointerId: 7, button: 0, buttons: 1, clientY: 600, ...attrs }));
    }
  }
  const surface = new Surface(), moves = [];
  let stops = 0;
  const binding = bindAirHockeyPointer(surface, { canStart: (e) => e.clientY > 422, onMove: (e) => moves.push(e.clientY), onStop: () => stops++ });
  surface.emit('pointermove', {});
  surface.emit('pointerdown', { clientY: 300 });
  assert.deepEqual(moves, []);
  surface.emit('pointerdown', {});
  assert.equal(surface.captured, 7);
  surface.emit('pointermove', { pointerId: 8, clientY: 722 });
  surface.emit('pointermove', { clientY: 390 });
  assert.deepEqual(moves, [600, 390]);
  surface.emit('pointercancel', { pointerId: 8 });
  assert.equal(stops, 0);
  surface.emit('pointercancel', {});
  assert.equal(surface.captured, null);
  assert.equal(stops, 1);
  surface.emit('pointermove', { clientY: 450 });
  assert.equal(moves.length, 2);
  surface.emit('pointerdown', { pointerId: 8 });
  binding.cancel();
  assert.equal(stops, 2);
  surface.emit('pointerdown', {});
  // Swipe and release in the same turn, before the fixed-step loop can move.
  surface.emit('pointermove', { clientY: 475 });
  surface.emit('pointerup', {});
  assert.equal(moves.at(-1), 475, 'fast final swipe reaches the simulation target');
  assert.equal(stops, 2, 'normal release holds final swipe target without cancelling it');
  surface.emit('pointermove', { pointerType: 'mouse', buttons: 0, clientY: 580 });
  assert.equal(moves.at(-1), 580);
  binding.dispose();
  surface.emit('pointerdown', {});
  assert.equal(moves.at(-1), 580);
});

test('the rail corners stay on screen and in the correct touch plane through both views and lift limits', () => {
  const table = arenaTableMetrics(field);
  const camera = new THREE.PerspectiveCamera(42, 1, .1, 1200);
  const plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -D.surfaceY);
  const ray = new THREE.Raycaster();
  for (const [width, height] of [[320, 568], [390, 844], [430, 932], [844, 390]]) {
    for (const lift of [.45, 1, 1.85, null]) {
      const topView = lift === null;
      const top = width > height ? 8 : 121;
      const bottom = width > height ? 8 : topView ? 88 : 146;
      fitArenaCamera(camera, table, { width, height, top, bottom, topView, lift, surfaceY: D.surfaceY, centerZ: 0 });
      for (const end of [-1, 1]) {
        const corner = new THREE.Vector3(table.outerWidth / 2, D.surfaceY + 2.7, end * table.outerLength / 2);
        const ndc = corner.project(camera);
        assert.ok(Math.abs(ndc.x) < 1);
        const screenY = height * (1 - ndc.y) / 2;
        assert.ok(screenY >= top && screenY <= height - bottom);
        const x = field.w * .42, z = field.h * .42 * end;
        ray.setFromCamera(new THREE.Vector3(x, D.surfaceY, z).project(camera), camera);
        const hit = ray.ray.intersectPlane(plane, new THREE.Vector3());
        near(hit.x, x);
        near(hit.z, z);
      }
    }
  }
});

test('deck contact shading follows all three moving pieces and releases the shared finish and hardware', () => {
  const player = new THREE.Group(), opponent = new THREE.Group(), puck = new THREE.Group();
  const goals = new THREE.MeshStandardMaterial();
  const table = buildAirHockeyArenaTable(field, goals, {
    player, opponent, puck, malletRadius: field.w * .072, puckRadius: field.w * .0285
  });
  const find = name => table.group.getObjectByName(name);
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  find('air-hockey-playing-plane').material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.home.value, player.position);
  assert.equal(shader.uniforms.away.value, opponent.position);
  assert.equal(shader.uniforms.disc.value, puck.position);
  assert.match(shader.fragmentShader, /outgoingLight \*= occlusion/);
  const grain = find('outer side rail').material.roughnessMap;
  assert.equal(grain, find('side satin inlay').material.roughnessMap);
  const parts = table.group.children.filter(o => o.isInstancedMesh);
  for (const [name, count] of [['flush bolt heads', 26], ['hex sockets', 26], ['blower intake vents', 52]]) {
    assert.equal(parts.find(part => part.name === name)?.count, count);
  }
  let disposals = 0;
  for (const resource of [...parts, grain]) resource.addEventListener('dispose', () => disposals++);
  table.dispose();
  assert.equal(disposals, parts.length + 1);
  goals.dispose();
});
