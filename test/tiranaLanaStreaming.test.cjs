const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const {pathToFileURL} = require('node:url');
const web = require('node:module').createRequire(path.resolve(__dirname, '../webapp/package.json'));
const ts = web('typescript'), T = web('three');
const root = path.resolve(__dirname, '../webapp/src/games/tirana-environment');

function load(file, deps) {
  const exports = {};
  const code = ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'), {
    compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS}
  }).outputText;
  vm.runInNewContext(code, {exports,require: id => id==='three' ? T : deps[id]});
  return exports;
}

let LanaBanks, lamps, benches, plants;
test.before(async () => {
  const data = await import('../webapp/src/games/tirana-environment/lanaBankData.mjs');
  const utils = 'three/examples/jsm/utils/BufferGeometryUtils.js';
  const geometry = await import(pathToFileURL(web.resolve(utils)));
  ({LanaBanks} = load('LanaBanks.ts',{
    './lanaBankModels': load('lanaBankModels.ts',{[utils]:geometry}),
    './lanaBankData.mjs': data,
    '../tirana-street-life/streetModels.mjs': await import('../webapp/src/games/tirana-street-life/streetModels.mjs')
  }));
  const fixtures = type => data.LANA_VERGE.filter(([kind])=>kind===type).map(([,x,z])=>({x,z}));
  lamps = fixtures('lamp');
  benches = fixtures('bench');
  plants = data.LANA_PLANTS.map(([x,z,y])=>({x,z,y}));
});

const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const at = ({x,z,y=0}) => [x,y,z].map(Math.fround).join(',');
const positions = mesh => Array.from({length:mesh.count},(_,i)=>
  mesh.instanceMatrix.array.slice(16*i+12,16*i+15).join(',')).sort();
const attributes = layer => layer.group.children.flatMap(m=>[m.instanceMatrix,m.instanceColor].filter(Boolean));
const versions = layer => attributes(layer).map(a=>a.version);

test('a fast camera jump swaps to the correct bank, even on a paused clock', () => {
  const layer = new LanaBanks();
  try {
    const viewer = {...lamps[0]};
    const next = lamps.find(p=>distance(p,viewer)>500);
    layer.update(0,viewer);
    const [,poles,glass] = layer.group.children;
    assert.ok(positions(poles).includes(at(viewer)));
    Object.assign(viewer,next);
    layer.update(0,viewer);
    assert.ok(positions(poles).includes(at(next)));
    assert.deepEqual(positions(poles),positions(glass));
    assert.ok(!positions(poles).includes(at(lamps[0])));
    layer.update(.05,{x:10000,z:10000});
    assert.equal(layer.group.visible,false);
    assert.ok(layer.group.children.every(m=>!m.visible&&!m.count));
    layer.update(.06,viewer,true);
    assert.ok(positions(poles).includes(at(next)));
    layer.update(.07,{x:NaN,z:1},true);
    assert.equal(layer.group.visible,false);
    layer.update(.08,viewer,true);
    assert.equal(layer.group.visible,true);
  } finally { layer.dispose(); }
});

test('stationary sunset updates glass without rewriting any fixture or plant attributes', () => {
  const layer = new LanaBanks();
  const viewer = {x:0,z:442};
  try {
    layer.update(0,viewer);
    const glass = layer.group.children[2];
    const initial = versions(layer);
    assert.equal(initial.length,7);
    for (let i=1;i<=600;i++) layer.update(i*.05,viewer,false,i/600);
    assert.equal(glass.material.emissiveIntensity,3.6);
    assert.deepEqual(versions(layer),initial);
    layer.update(30.01,viewer,false,0);
    assert.equal(glass.material.emissiveIntensity,0);
    layer.update(30.02,viewer,true);
    const meshes = layer.group.children;
    assert.ok(meshes[3].count+meshes[4].count<=46);
    for (const mesh of meshes.filter(m=>m.visible)) {
      for (const attr of [mesh.instanceMatrix,mesh.instanceColor].filter(Boolean)) {
        assert.equal(attr.updateRanges.length,1);
        assert.equal(attr.updateRanges[0].start,0);
        assert.equal(attr.updateRanges[0].count,mesh.count*attr.itemSize);
      }
    }
  } finally { layer.dispose(); }
});

test('all promenade viewpoints retain nearby fixtures, registered bank heights and power budgets', () => {
  const layer = new LanaBanks();
  try {
    for (const battery of [false,true]) for (const p of lamps) {
      layer.update(1,p,battery);
      const [seats,poles,lenses,grass,shrubs] = layer.group.children;
      const nearest = (source,radius,limit) => source.filter(q=>distance(p,q)<radius)
        .sort((a,b)=>distance(p,a)-distance(p,b)).slice(0,limit).map(at).sort();
      assert.deepEqual(positions(seats),nearest(benches,battery?58:122,battery?5:10));
      assert.deepEqual(positions(poles),nearest(lamps,battery?100:186,battery?7:14));
      assert.deepEqual(positions(lenses),positions(poles));
      const roots = new Set(nearest(plants,battery?61:124,battery?46:96));
      const drawn = [...positions(grass),...positions(shrubs)];
      assert.equal(new Set(drawn).size,drawn.length);
      assert.ok(drawn.every(key=>roots.has(key)));
      assert.ok(shrubs.count<=(battery?15:36) && grass.count<=60);
    }
  } finally { layer.dispose(); }
});

test('crossing between two lamps does not reorder unchanged geometry, and race exclusions stay private', () => {
  const a = lamps[0], b = lamps.find(p=>distance(a,p)>500);
  const other = lamps.find(p=>distance(a,p)>30&&distance(a,p)<180);
  assert.ok(other);
  const pair = new LanaBanks((x,z)=>![a,b,other].some(p=>p.x===x&&p.z===z));
  const blocked = new LanaBanks(()=>true);
  try {
    blocked.update(0,a);
    assert.equal(blocked.group.children.length,0);
    pair.update(0,a);
    const poles = pair.group.children[1];
    const initial = versions(pair);
    assert.deepEqual(positions(poles),[at(a),at(other)].sort());
    pair.update(.3,other);
    assert.deepEqual(positions(poles),[at(a),at(other)].sort());
    assert.deepEqual(versions(pair),initial);
    pair.update(.6,b);
    assert.deepEqual(positions(poles),[at(b)]);
    assert.ok(poles.instanceMatrix.version>initial[1]);
  } finally { pair.dispose();blocked.dispose(); }
});

test('retirement freezes streaming and releases each shared bank resource once', () => {
  const layer = new LanaBanks(), scene = new T.Scene();
  scene.add(layer.group);
  layer.update(0,lamps[0]);
  const resources = new Set(layer.group.children.flatMap(m=>[m,m.geometry,m.material]));
  const released = new Map();
  for (const r of resources) r.addEventListener('dispose',()=>released.set(r,(released.get(r)??0)+1));
  const before = versions(layer);
  layer.retire();
  layer.update(1,lamps.at(-1),true);
  assert.equal(layer.group.visible,false);
  assert.deepEqual(versions(layer),before);
  layer.dispose();layer.dispose();
  assert.equal(scene.children.length,0);
  for (const r of resources) assert.equal(released.get(r),1);
});
