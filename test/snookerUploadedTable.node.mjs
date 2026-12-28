import assert from 'node:assert/strict';
import { test, after } from 'node:test';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { parse } from '@babel/parser';
import { build } from '../webapp/node_modules/esbuild/lib/main.js';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { readSnookerViewMetrics } from '../scripts/read-snooker-view-metrics.mjs';
import { bindSnookerCloth } from '../webapp/src/pages/Games/snookerRoyalCloth.js';
import { POOL_ROYALE_CLOTH_VARIANTS } from '../webapp/src/config/poolRoyaleClothPresets.js';
import { SNOOKER_ROYALE_CLOTH_VARIANTS } from '../webapp/src/config/snookerRoyalClothPresets.js';
import { SNOOKER_ROYALE_DEFAULT_LOADOUT, SNOOKER_ROYALE_DEFAULT_UNLOCKS } from '../webapp/src/config/snookerRoyalInventoryConfig.js';
import { buildSnookerProfile, SNOOKER_PROFILE_URL } from '../webapp/src/pages/Games/snookerProceduralTable.js';

const temp=await mkdtemp(join(tmpdir(),'snooker-table-test-'));
after(()=>rm(temp,{recursive:true,force:true}));
const threePath=new URL('../webapp/node_modules/three/build/three.module.js',import.meta.url).pathname;
await build({entryPoints:[new URL('../webapp/src/pages/Games/snookerUploadedTable.ts',import.meta.url).pathname],bundle:true,format:'esm',platform:'node',outfile:join(temp,'table.mjs'),alias:{three:threePath},external:[threePath]});
const {configureUploadedSnookerTextures,createUploadedSnookerMapping,fitUploadedSnookerModel,reflectUploadedSnookerCushions,uploadedPocketContains,uploadedBallFits}=await import(pathToFileURL(join(temp,'table.mjs')));
const metrics=await readSnookerViewMetrics();
const mapping=createUploadedSnookerMapping(metrics.playW,metrics.playL,metrics.ballR);
const radius=metrics.ballR;
const loader=new GLTFLoader();
loader.register(()=>({name:'TableGeometryTestTextures',loadTexture:()=>Promise.resolve(null)}));
const profile = await readFile(new URL('../webapp/public' + SNOOKER_PROFILE_URL, import.meta.url));
const decodeImage = async () => ({ width: 512, height: 512 });
const bytes=await readFile(new URL('../webapp/public/assets/snooker-royal/mesxwi/snooker-table.glb',import.meta.url));
const gltf=await loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
const source=await readFile(new URL('../webapp/src/pages/Games/SnookerRoyal.jsx',import.meta.url),'utf8');
const ast=parse(source,{sourceType:'module',plugins:['jsx']});
const definitions=new Map();
function walk(node){
  if (!node||typeof node!=='object')return;
  if(node.type==='VariableDeclarator'&&node.id?.name)definitions.set(node.id.name,source.slice(node.init?.start,node.init?.end));
  if(node.type==='FunctionDeclaration'&&node.id?.name)definitions.set(node.id.name,source.slice(node.start,node.end));
  for(const v of Object.values(node)){if(Array.isArray(v))v.forEach(walk);else if(v?.type)walk(v);}
}
walk(ast);

test('real GLB preserves 22 table meshes, original UVs, bed height and grounded feet',()=>{
  let count=0;gltf.scene.traverse(n=>{if(n.isMesh)count++;});assert.equal(count,22);
  const model=gltf.scene.clone(true);
  const bed=model.getObjectByName('Object_107');
  const uv=Array.from(bed.geometry.attributes.uv.array);
  const fitted=fitUploadedSnookerModel(model,mapping,metrics.clothY-metrics.tableY,metrics.floorY-metrics.tableY);
  const bedBox=new THREE.Box3().setFromObject(bed);
  assert.ok(Math.abs(bedBox.max.y-(metrics.ballY-metrics.tableY-radius))<1e-5);
  assert.ok(Math.abs(new THREE.Box3().setFromObject(fitted).min.y-(metrics.floorY-metrics.tableY))<1e-4);
  assert.deepEqual(Array.from(bed.geometry.attributes.uv.array),uv);
  assert.ok(bytes.length < 100_000_000, 'native table stays below GitHub single-file limit');
});

test('all 22 generated components are bit-identical to the authored geometry before and after floor fitting', async () => {
  const generated = await buildSnookerProfile(profile, decodeImage);
  const original = gltf.scene.clone(true);
  function compare() {
    original.updateMatrixWorld(true);
    generated.scene.updateMatrixWorld(true);
    let count = 0;
    original.traverse(expected => {
      if (!expected.isMesh) return;
      const actual = generated.scene.getObjectByName(expected.name);
      assert.ok(actual, expected.name);
      assert.deepEqual(actual.matrixWorld.elements, expected.matrixWorld.elements);
      for (const [name, attribute] of Object.entries(expected.geometry.attributes)) {
        const values = actual.geometry.getAttribute(name);
        assert.equal(values.itemSize, attribute.itemSize);
        assert.deepEqual(values.array, attribute.array, expected.name + ' ' + name);
      }
      assert.deepEqual(actual.geometry.index.array, expected.geometry.index.array);
      for (const key of ['name', 'type', 'transparent', 'depthWrite', 'roughness', 'metalness', 'specularIntensity', 'side']) {
        assert.equal(actual.material[key], expected.material[key], expected.name + ' ' + key);
      }
      count++;
    });
    assert.equal(count, 22);
  }
  compare();
  for (const table of [original, generated.scene]) {
    fitUploadedSnookerModel(table, mapping, metrics.clothY - metrics.tableY, metrics.floorY - metrics.tableY);
  }
  compare();
  generated.dispose();
});

test('six cushion contours come from the actual GLB cross-section, including rounded ends',()=>{
  assert.equal(mapping.contours.length,6);
  assert.ok(mapping.contours.every(c=>c.length>20));
  const model=gltf.scene.clone(true);
  const fitted=fitUploadedSnookerModel(model,mapping,0,-60);
  const cushion=model.getObjectByName('Object_82');
  fitted.updateMatrixWorld(true);
  const positions=cushion.geometry.attributes.position, indices=cushion.geometry.index;
  const triangles=[];
  for(let i=0;i<indices.count;i+=3){
    const points=[0,1,2].map(j=>cushion.localToWorld(new THREE.Vector3().fromBufferAttribute(positions,indices.getX(i+j))));
    triangles.push(new THREE.Triangle(...points));
  }
  const out=new THREE.Vector3();
  for(const contour of mapping.contours)for(const p of contour){
    const sample=new THREE.Vector3(p.x,radius,p.y);
    const distance=Math.min(...triangles.map(t=>t.closestPointToPoint(sample,out).distanceTo(sample)));
    assert.ok(distance<.001,`collision contour left rendered cushion by ${distance}`);
  }
});

test('all six visible mouths accept centered and angled pots without a phantom jaw',()=>{
  for(let index=0;index<6;index++)for(const angle of [-.16,0,.16])for(const speed of [.15, .7, 1.6]){
    const pocket=mapping.pockets[index];
    const direction=index<4?new THREE.Vector2(Math.sign(pocket.center.x),Math.sign(pocket.center.y)).normalize():new THREE.Vector2(Math.sign(pocket.center.x),0);
    direction.rotateAround(new THREE.Vector2(),angle);
    const ball={pos:pocket.center.clone().addScaledVector(direction,-radius*12),vel:direction.clone().multiplyScalar(radius*speed)};
    let potted=false;
    for(let step=0;step<250;step++){
      ball.pos.addScaledVector(ball.vel,.5);
      reflectUploadedSnookerCushions(ball,mapping,.96);
      if(uploadedPocketContains(mapping,index,ball.pos)){potted=true;break;}
    }
    assert.ok(potted,`pocket ${index}, angle ${angle}, speed ${speed}`);
  }
});

test('rail centers rebound, solid cloth never pots, and placements respect actual noses',()=>{
  for(const [x,y,nx,ny] of [
    [mapping.field.minX,-metrics.playL/4,1,0],[mapping.field.minX,metrics.playL/4,1,0],
    [mapping.field.maxX,-metrics.playL/4,-1,0],[mapping.field.maxX,metrics.playL/4,-1,0],
    [0,mapping.field.minY,0,1],[0,mapping.field.maxY,0,-1]
  ]){
    const normal=new THREE.Vector2(nx,ny);
    const ball={pos:new THREE.Vector2(x,y).addScaledVector(normal,radius*.8),vel:normal.clone().negate()};
    assert.ok(reflectUploadedSnookerCushions(ball,mapping,.96));
    assert.ok(ball.vel.dot(normal)>0);
    assert.equal(uploadedBallFits(mapping,new THREE.Vector2(x,y)),false);
  }
  for(const spot of Object.values(mapping.spots))assert.ok(uploadedBallFits(mapping,new THREE.Vector2(...spot)));
  for(let x=-30;x<=30;x+=3)for(let y=-70;y<=70;y+=3)
    for(let i=0;i<6;i++)assert.equal(uploadedPocketContains(mapping,i,{x,y}),false);
});

test('production constructor publishes one mapping; decorative tables cannot overwrite it',async()=>{
  const context={THREE,configureUploadedSnookerTextures,createUploadedSnookerMapping,fitUploadedSnookerModel,
    bindSnookerCloth,CLOTH_QUALITY:{textureSize:128,bumpScaleMultiplier:1},
    loadSnookerTable: () => buildSnookerProfile(profile, decodeImage),
    AbortController, requestAnimationFrame: () => 1, cancelAnimationFrame() {},
    uploadedTableMapping:null,CUSHION_SEGMENTS:[],RAIL_LIMIT_X:0,RAIL_LIMIT_Y:0,
    PLAY_W:metrics.playW,PLAY_H:metrics.playL,BALL_R:radius,BALL_CENTER_Y:metrics.ballY-metrics.tableY,
    TABLE_Y:metrics.tableY,FLOOR_Y:metrics.floorY,TABLE_MODEL_OPENSOURCE_GLB_URL:'asset',console};
  vm.createContext(context);
  const create=vm.runInContext(`(${definitions.get('UploadedTable3D')})`,context);
  const scene=new THREE.Scene(),world=new THREE.Group();scene.add(world);
  const active=create(world,null,true),first=context.uploadedTableMapping;
  const decor=create(world,null,false);
  const applyFinish = vm.runInContext('(' + definitions.get('applyTableFinishToTable') + ')',context);
  const saved = SNOOKER_ROYALE_CLOTH_VARIANTS[0];
  applyFinish(active.group, { clothTextureKey: saved.id });
  assert.equal(context.uploadedTableMapping,first);
  assert.equal(await active.group.userData.ready,true);
  assert.equal(await decor.group.userData.ready,true);
  assert.equal(active.clothMat.color.getHex(), saved.baseColor, 'keep a saved finish selected during load');
  assert.equal(active.cushionMat.color.getHex(), saved.baseColor);
  assert.equal(decor.clothMat.color.getHex(), POOL_ROYALE_CLOTH_VARIANTS[0].baseColor);
  applyFinish(active.group, { clothTextureKey: POOL_ROYALE_CLOTH_VARIANTS[0].id });
  assert.equal(active.clothMat.color.getHex(), decor.clothMat.color.getHex());
  assert.equal(active.group.userData.pockets.length,6);
  context.POCKET_IDS=['TL','TR','BL','BR','TM','BM'];
  const cameraTarget=vm.runInContext(`(${definitions.get('getPocketCenterById')})`,context);
  for(const [index,id] of context.POCKET_IDS.entries())
    assert.ok(cameraTarget(id).distanceTo(first.pockets[index].center)<1e-9);
  const reflect=vm.runInContext(`(${definitions.get('reflectRails')})`,Object.assign(context,{reflectUploadedSnookerCushions,CUSHION_RESTITUTION:.96}));
  const ball={pos:new THREE.Vector2(first.field.maxX-radius*.8,20),vel:new THREE.Vector2(1,0)};
  assert.ok(reflect(ball));assert.ok(ball.vel.x<0);
  active.group.userData.disposeTable();
  decor.group.userData.disposeTable();
});

// Shot ownership and broadcast cuts now match Pool Royal; production parity
// is exercised in snookerBroadcastParity.node.mjs and snookerCharacterCamera.node.mjs.
// Requested swipe height now survives safety clamping; royalCameraSwipe.node.mjs
// exercises applyCameraBlend instead of freezing that helper to September.
test('unchanged manual orbit and overhead helpers match September 11',async()=>{
  const expected=JSON.parse(await readFile(new URL('./fixtures/snooker-morning-cameras.json',import.meta.url),'utf8'));
  for(const [name,hash] of Object.entries(expected.functions))
    assert.equal(createHash('sha256').update(definitions.get(name)).digest('hex'),hash,`${name} diverged from ${expected.commit}`);
});

test('Snooker and Pool share a starter, retain green, and keep paid tones locked', () => {
  const starter = POOL_ROYALE_CLOTH_VARIANTS[0];
  assert.equal(SNOOKER_ROYALE_DEFAULT_LOADOUT.find(item => item.type === 'clothColor').optionId, starter.id);
  assert.deepEqual(SNOOKER_ROYALE_DEFAULT_UNLOCKS.clothColor, [starter.id, SNOOKER_ROYALE_CLOTH_VARIANTS[0].id]);
});

function mockImageData(t) {
  const previous = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(pixels, width, height) {
      if (typeof pixels === 'number') {
        height = width;
        width = pixels;
        pixels = new Uint8ClampedArray(width * height * 4);
      }
      Object.assign(this, { data: pixels, width, height });
    }
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.ImageData;
    else globalThis.ImageData = previous;
  });
}

test('Royal cloth follows the slate and cushions, keeps the baulk D and spots, and skips unused map downloads', async t => {
  mockImageData(t);
  const closed = [];
  const table = await buildSnookerProfile(profile, async () => ({ close: () => closed.push(true) }));
  const slate = table.scene.getObjectByName('Object_107');
  const cushion = table.scene.getObjectByName('Object_82');
  const originalUV = slate.geometry.attributes.uv.array.slice();
  const bed = new THREE.MeshStandardMaterial();
  const rail = new THREE.MeshStandardMaterial();
  const cloth = bindSnookerCloth(table.scene, mapping, bed, rail,
    { textureSize: 128, bumpScaleMultiplier: 1 }, { getMaxAnisotropy: () => 16 });
  assert.equal(closed.length, 3);
  cloth.setFinish();
  const starter = POOL_ROYALE_CLOTH_VARIANTS[0];
  for (const mesh of [slate, cushion]) {
    const { map, normalMap, roughnessMap, color, roughness } = mesh.material;
    assert.equal(color.getHex(), starter.baseColor);
    assert.equal(roughness, 1);
    assert.equal(map.userData.tone, starter.id);
    assert.equal(map.colorSpace, THREE.SRGBColorSpace);
    assert.equal(normalMap.colorSpace, THREE.NoColorSpace);
    assert.equal(roughnessMap.colorSpace, THREE.NoColorSpace);
    assert.equal(map.channel, 1);
    assert.equal(normalMap.channel, 1);
    assert.equal(roughnessMap.channel, 1);
    assert.equal(map.anisotropy, 12);
    assert.deepEqual(map.repeat.toArray(), [1.52, 1.52]);
    assert.equal(rail.normalMap.source, bed.normalMap.source);
    assert.equal(rail.roughnessMap.source, bed.roughnessMap.source);
    assert.equal(normalMap.repeat.x * 16, map.repeat.x * 8);
    assert.deepEqual(normalMap.repeat, roughnessMap.repeat);
    assert.equal(map.flipY, normalMap.flipY, 'normals must follow the dyed fibres');
    assert.equal(mesh.geometry.attributes.uv1.count, mesh.geometry.attributes.position.count);
  }
  const { position, uv1 } = slate.geometry.attributes;
  const origin = new THREE.Vector3().fromBufferAttribute(position, 0);
  const last = new THREE.Vector3().fromBufferAttribute(position, position.count - 1);
  const span = last.applyMatrix4(slate.matrixWorld).sub(origin.applyMatrix4(slate.matrixWorld));
  const texels = (uv1.getX(uv1.count - 1) - uv1.getX(0)) * bed.map.image.width;
  assert.ok(Math.abs(texels - (span.x + span.y) * 2048 * (8.11358 / 2.03993)) < 0.01);
  assert.equal(bed.map.source, rail.map.source);
  assert.deepEqual(slate.geometry.attributes.uv.array, originalUV);
  const { position: lines, uv: ink } = cloth.markings.geometry.attributes;
  const points = Array.from({ length: lines.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(lines, i));
  for (const [x, z] of Object.values(mapping.spots)) {
    const spot = points.findIndex(p => p.distanceTo(new THREE.Vector3(x, 0, z)) < 1e-4);
    assert.ok(spot !== -1 && Math.abs(ink.getX(spot)) < 1e-4, 'the centre of every spot gets ink');
  }
  const [x, z] = mapping.spots.brown;
  const d = z - Math.abs(mapping.spots.green[0] - x);
  const apex = points.findIndex(p => Math.abs(p.x-x) < 1e-4 && Math.abs(p.z-d) < 1e-4);
  assert.ok(apex >= 0 && Math.abs(ink.getX(apex)) < 1e-4);
  assert.ok(Math.abs(ink.getY(apex) - radius * 0.06) < 1e-4, 'retain the full-size D line weight');
  assert.equal(cloth.markings.material.depthWrite, false);
  assert.equal(cloth.markings.material.forceSinglePass, true);
  const requests = [];
  await table.refine(new AbortController().signal, async url => {
    requests.push(url);
    return { ok: false };
  });
  assert.equal(requests.length, 18);
  assert.ok(requests.every(url => !/table-1[234]\.jpg/.test(url)));
  const first = bed.map;
  const relief = bed.normalMap;
  let disposed = 0;
  first.addEventListener('dispose', () => { disposed++; });
  cloth.setFinish({ clothTextureKey: starter.id });
  assert.equal(bed.map, first);
  cloth.setFinish({ clothTextureKey: SNOOKER_ROYALE_CLOTH_VARIANTS[0].id });
  assert.equal(disposed, 1);
  assert.notEqual(bed.map, first);
  assert.equal(bed.normalMap, relief);
  assert.equal(rail.map.source, bed.map.source);
  cloth.dispose();
  table.dispose();
  assert.equal(closed.length, 21);
});

test('Snooker shades the six actual noses and pocket lips without darkening open cloth', async t => {
  mockImageData(t);
  const table = await buildSnookerProfile(profile, decodeImage);
  const bed = new THREE.MeshStandardMaterial();
  const cloth = bindSnookerCloth(table.scene, mapping, bed, new THREE.MeshStandardMaterial(),
    { textureSize: 128, bumpScaleMultiplier: 1 });
  cloth.setFinish();
  const mask = bed.aoMap;
  const { data, width, height } = mask.image;
  assert.equal(mask.channel, 2);
  assert.equal(mask.format, THREE.RedFormat);
  assert.ok(data.byteLength <= 128 * 1024);
  const slate = table.scene.getObjectByName('Object_107');
  const { position, uv2 } = slate.geometry.attributes;
  const { field, cushionHeight, centerX, centerZ, scale } = mapping;
  const density = width / (field.maxX - field.minX + 4 * cushionHeight);
  for (let i = 0; i < position.count; i++) {
    const p = new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(slate.matrixWorld);
    assert.ok(Math.abs((uv2.getX(i) - 0.5) * width - (centerX - p.x) * scale * density) < 1e-4);
    assert.ok(Math.abs((uv2.getY(i) - 0.5) * height - (centerZ - p.z) * scale * density) < 1e-4);
  }
  const sample = ({ x, y }) => data[Math.floor(height / 2 + y * density) * width + Math.floor(width / 2 + x * density)];
  const noses = mapping.segments.filter(({ start, end, normal }) =>
    start.distanceTo(end) > radius * 10 && normal.dot(start) < 0);
  assert.equal(noses.length, 6);
  for (const { start, end, normal } of noses) {
    const p = start.clone().lerp(end, 0.5);
    const contact = sample(p);
    const feather = sample(p.addScaledVector(normal, cushionHeight * 0.65));
    assert.ok(contact < 125 && feather > contact && feather < 255);
    assert.equal(sample(p.addScaledVector(normal, cushionHeight * 2)), 255);
  }
  for (const { lip } of mapping.pockets) assert.ok(sample(lip[Math.floor(lip.length / 2)]) < 195);
  assert.equal(sample(new THREE.Vector2()), 255);
  cloth.setFinish({ clothTextureKey: SNOOKER_ROYALE_CLOTH_VARIANTS[0].id });
  assert.equal(bed.aoMap, mask);
  let disposals = 0;
  mask.addEventListener('dispose', () => { disposals++; });
  cloth.dispose();
  table.dispose();
  assert.equal(disposals, 1);
});

test('all six unfolded Snooker cushion noses preserve the bed thread density on the profile and the GLB', async () => {
  const table = await buildSnookerProfile(profile, decodeImage);
  for (const scene of [table.scene, gltf.scene.clone(true)]) {
    // Isolate the GLB's geometry and shared baize material from other tests.
    if (scene !== table.scene) {
      const baize = scene.getObjectByName('Object_82').material.clone();
      for (const name of ['Object_82', 'Object_107']) {
        const mesh = scene.getObjectByName(name);
        mesh.material = baize;
        mesh.geometry = mesh.geometry.clone();
      }
    }
    const mesh = scene.getObjectByName('Object_82');
    const original = mesh.geometry.attributes.uv.array.slice();
    const cloth = bindSnookerCloth(scene, mapping, new THREE.MeshStandardMaterial(),
      new THREE.MeshStandardMaterial(), { textureSize: 1024, bumpScaleMultiplier: 1 });
    const { position, uv1 } = mesh.geometry.attributes;
    const indices = mesh.geometry.index;
    const point = i => new THREE.Vector3().fromBufferAttribute(position, indices.getX(i)).applyMatrix4(mesh.matrixWorld);
    const uv = i => new THREE.Vector2().fromBufferAttribute(uv1, indices.getX(i));
    // Compare areas, not counts. The long sloping faces use very few triangles.
    const density = 2 * (8.11358 / 2.03993);
    let total = 0;
    let distorted = 0;
    for (let i = 0; i < indices.count; i += 3) {
      const a = point(i), u = uv(i);
      const area = point(i + 1).sub(a).cross(point(i + 2).sub(a)).length();
      if (area < 1e-12) continue;
      const areaUV = Math.abs(uv(i + 1).sub(u).cross(uv(i + 2).sub(u)));
      const ratio = areaUV / (area * density * density);
      assert.ok(ratio > 0.2, 'no folds with a collapsed UV area');
      if (Math.abs(ratio - 1) > 0.4) distorted += area;
      total += area;
    }
    assert.ok(total > 0 && distorted / total < 0.03);
    assert.deepEqual(mesh.geometry.attributes.uv.array, original);
    cloth.dispose();
    if (scene !== table.scene) {
      for (const name of ['Object_82', 'Object_107']) {
        scene.getObjectByName(name).geometry.dispose();
        scene.getObjectByName(name).material.dispose();
      }
    }
  }
  table.dispose();
});

test('a mobile colour swap cancels the old cloth and keeps shared samplers aligned through refinement', async t => {
  mockImageData(t);
  const previous = globalThis.Worker;
  const workers = [];
  globalThis.Worker = class {
    constructor() { workers.push(this); }
    postMessage(job) { this.size = job.size; }
    terminate() { this.stopped = true; }
    reply() { this.onmessage({ data: new Uint8ClampedArray(this.size ** 2 * 4) }); }
  };
  t.after(() => {
    if (previous === undefined) delete globalThis.Worker;
    else globalThis.Worker = previous;
  });
  const table = await buildSnookerProfile(profile, decodeImage);
  const bed = new THREE.MeshStandardMaterial();
  const rail = new THREE.MeshStandardMaterial();
  const cloth = bindSnookerCloth(table.scene, mapping, bed, rail,
    { textureSize: 1024, bumpScaleMultiplier: 0.94 });
  cloth.setFinish();
  const selected = SNOOKER_ROYALE_CLOTH_VARIANTS[0];
  cloth.setFinish({ clothTextureKey: selected.id });
  const [old, current] = workers;
  assert.equal(old.stopped, true);
  old.reply();
  assert.equal(bed.map.image.width, 128);
  for (const size of [512, 1024]) {
    current.reply();
    assert.equal(bed.map.userData.tone, selected.id);
    assert.equal(bed.map.image.width, size);
    assert.equal(bed.map.source, rail.map.source);
    assert.equal(bed.normalMap.source, rail.normalMap.source);
    assert.equal(rail.map.flipY, bed.normalMap.flipY);
    assert.equal(bed.normalMap.image.width, 128);
    assert.equal(bed.roughnessMap.source, rail.roughnessMap.source);
  }
  assert.equal(current.stopped, true);
  cloth.dispose();
  table.dispose();
});
