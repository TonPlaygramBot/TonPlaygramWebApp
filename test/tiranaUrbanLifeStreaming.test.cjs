const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const web = require('node:module').createRequire(path.resolve(__dirname, '../webapp/package.json'));
const ts = web('typescript'), T = web('three');
let UrbanLifeLayer, riverCount;

test.before(async () => {
  const landscape = await import('../webapp/src/games/tiranastreets/shared/landscape.mjs');
  const deps = {
    three: T,
    '../tiranastreets/shared/landscape.mjs': landscape,
    '../tiranastreets/shared/world.mjs': await import('../webapp/src/games/tiranastreets/shared/world.mjs'),
    '../tiranastreets/shared/streetLayout.mjs': await import('../webapp/src/games/tiranastreets/shared/streetLayout.mjs'),
    '../tiranastreets/shared/streetSafety.mjs': await import('../webapp/src/games/tiranastreets/shared/streetSafety.mjs'),
    '../tirana-street-detail/roadDetailCore.mjs': await import('../webapp/src/games/tirana-street-detail/roadDetailCore.mjs'),
    // The registry re-exports these same sites alongside the unrelated canopy.
    '../tirana-street-life/registry.mjs': await import('../webapp/src/games/tirana-street-life/streetLifeData.mjs'),
  };
  riverCount = Math.min(55, Math.ceil(landscape.RIVER_TREES.length / 11));
  const file = path.resolve(__dirname, '../webapp/src/games/tirana-expansion/UrbanLifeLayer.ts');
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, {exports, require: id => deps[id]});
  UrbanLifeLayer = exports.UrbanLifeLayer;
});

function visible(layer) {
  const items = [];
  layer.group.traverseVisible(mesh => {
    if (!mesh.isInstancedMesh) return;
    const kind = mesh.geometry.parameters.radiusTop ?? 'chair';
    assert.ok(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count);
    for (let i = 0; i < mesh.count; i++) {
      const matrix = mesh.instanceMatrix.array;
      items.push({kind, x: matrix[i*16+12], z: matrix[i*16+14], shadow: mesh.castShadow});
    }
  });
  return items;
}
const table = p => p.kind === .64, bin = p => p.kind === .31;
const contains = (items, p) => items.some(q => q.kind === p.kind && q.x === p.x && q.z === p.z && q.shadow === p.shadow);

test('furniture excludes mapped courtyards without changing free street clearance', async () => {
  const {WORLD} = await import('../webapp/src/games/tiranastreets/shared/world.mjs');
  const {inside} = await import('../webapp/src/games/tirana-city-completion/placementCore.mjs');
  const {insideBuildingEnvelope,clearStreetPoint} = await import('../webapp/src/games/tiranastreets/shared/streetSafety.mjs');
  let checked = 0;
  for (const b of WORLD.buildings) for (const ring of b.holes ?? []) {
    const x = ring.reduce((sum,[px]) => sum+px,0)/ring.length;
    const z = ring.reduce((sum,[,pz]) => sum+pz,0)/ring.length;
    if (inside(x,z,ring) && inside(x,z,b.p) && clearStreetPoint({x,z},0)) {
      assert.ok(insideBuildingEnvelope({x,z}));
      checked++;
    }
  }
  assert.ok(checked > 0);
  assert.equal(insideBuildingEnvelope({x:100000,z:100000}),false);
});

test('all Tirana tables and river bins appear at their own coordinates on both power settings', () => {
  const layer = new UrbanLifeLayer();
  try {
    const all = visible(layer);
    assert.equal(all.filter(table).length, 38);
    assert.equal(all.filter(bin).length, 38 + riverCount);
    assert.equal(all.length, 38 * 13 + riverCount);
    assert.equal(layer.group.children.reduce((n,m) => n + m.instanceMatrix.count, 0), all.length);
    for (const battery of [false, true]) {
      const reach = battery ? 260 : 520;
      for (const p of all.filter(t => table(t) || bin(t))) {
        layer.update(0, p, battery);
        const near = visible(layer);
        assert.ok(contains(near, p), 'own fixture disappears at ' + JSON.stringify(p));
        assert.ok(near.every(t => Math.hypot(t.x-p.x,t.z-p.z) <= reach+4), 'no unrelated distant district');
        for (const q of all.filter(table)) {
          if (Math.hypot(q.x-p.x,q.z-p.z) < reach-.01) assert.ok(contains(near, q));
        }
        assert.equal(near.filter(t => t.kind === 'chair').length, near.filter(table).length * 4);
      }
    }
    layer.update(1);
    assert.deepEqual(visible(layer), all);
  } finally { layer.dispose(); }
});

test('course exclusions and visibility remain private to each city instance', () => {
  const city = new UrbanLifeLayer();
  const all = visible(city), p = all.find(table);
  const track = {width: 8, points: [{x:p.x-20,z:p.z},{x:p.x+20,z:p.z}]};
  const race = new UrbanLifeLayer({track});
  try {
    race.update(0, p);
    assert.ok(!contains(visible(race),p));
    assert.deepEqual(visible(city), all);
    city.update(1,p,true);
    assert.ok(contains(visible(city),p));
    assert.ok(!contains(visible(race),p));
    race.update(1);
    const eligible = visible(race).filter(table);
    assert.ok(eligible.length < 38 && eligible.length > 0);
    assert.ok(eligible.every(t => contains(all,t)), 'no replacement sites added along a course');
  } finally { race.dispose();city.dispose(); }
});

test('crossing a table boundary does not upload the other shadow batch', () => {
  const layer = new UrbanLifeLayer();
  try {
    const all = visible(layer);
    const p = all.filter(table).find(site => !all.some(q => q.shadow !== site.shadow &&
      Math.abs(Math.hypot(q.x-site.x-520,q.z-site.z)-520)<2));
    assert.ok(p);
    layer.update(0,{x:p.x+521,z:p.z});
    assert.ok(!contains(visible(layer),p));
    const other = layer.group.children.filter(mesh=>mesh.castShadow !== p.shadow);
    const versions = other.map(mesh=>mesh.instanceMatrix.version);
    layer.update(.01,{x:p.x+519,z:p.z});
    assert.ok(contains(visible(layer),p));
    assert.deepEqual(other.map(mesh=>mesh.instanceMatrix.version),versions);
  } finally { layer.dispose(); }
});

test('active ranges, bounds and cleanup survive viewer jumps, retirement and double disposal', () => {
  const layer = new UrbanLifeLayer(), scene = new T.Scene();
  scene.add(layer.group);
  const meshes = [...layer.group.children];
  const resources = new Set(meshes.flatMap(m => [m,m.geometry,m.material]));
  const released = new Map();
  for (const r of resources) r.addEventListener('dispose', () => released.set(r,(released.get(r)??0)+1));
  const p = visible(layer).find(table);
  layer.update(0,{x:100000,z:100000});
  assert.deepEqual(visible(layer),[]);
  layer.update(.01,p);
  const versions = meshes.map(m=>m.instanceMatrix.version);
  for (const mesh of meshes.filter(m => m.visible)) {
    assert.equal(mesh.instanceMatrix.updateRanges.at(-1).count,mesh.count*16);
    for (let i=0;i<mesh.count;i++) {
      const point = new T.Vector3().fromArray(mesh.instanceMatrix.array,i*16+12);
      assert.ok(mesh.boundingSphere.containsPoint(point));
    }
  }
  layer.update(8,p);
  assert.deepEqual(meshes.map(m=>m.instanceMatrix.version),versions);
  layer.retire();layer.update(9,{x:100000,z:100000});
  assert.deepEqual(meshes.map(m=>m.instanceMatrix.version),versions);
  layer.dispose();layer.dispose();
  assert.equal(scene.children.length,0);
  for (const r of resources) assert.equal(released.get(r),1);
});
