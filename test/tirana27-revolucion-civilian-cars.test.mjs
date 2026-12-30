import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { registerHooks } from 'node:module';
import test from 'node:test';
import draco3d from '../webapp/node_modules/draco3d/draco3d.js';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import { DRACOLoader } from '../webapp/node_modules/three/examples/jsm/loaders/DRACOLoader.js';
import { GLTFLoader } from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import { cityAssetBytes } from '../webapp/src/games/tiranastreets-november/cityAssetBytes.mjs';
import { COLLECTION_BY_ID } from '../webapp/src/games/tiranastreets-november/shared/vehicleCollection.mjs';

// Mirror Vite's extensionless TypeScript resolution for the three shared Career helpers.
const moduleUrl = new URL('../webapp/src/games/tiranastreets-november/revolucion/civilianCars.ts',import.meta.url);
const hooks = registerHooks({ resolve(specifier,context,next) {
  if (context.parentURL === moduleUrl.href && specifier.startsWith('../') && !specifier.endsWith('.mjs'))
    specifier += '.ts';
  if (specifier==='../tirana-environment/vehicleSky' && context.parentURL?.endsWith('/vehicleMaterials.ts'))
    specifier+='.ts';
  return next(specifier,context);
}});
const { createCivilianCar } = await import(moduleUrl.href).finally(()=>hooks.deregister());

// Exercise the actual compressed positions, triangles and Career wheel
// partitions. Only the browser's worker and image decoder are substituted.
async function localAssets(t) {
  const draco = await draco3d.createDecoderModule();
  const parse = GLTFLoader.prototype.parseAsync;
  const fetches = t.mock.method(globalThis,'fetch',async url=>
    new Response(await readFile(new URL('../webapp/public'+url,import.meta.url))));
  t.mock.method(GLTFLoader.prototype,'parseAsync',function(...args) {
    this.register(()=>({name:'HEADLESS_TEXTURES',loadTexture:async()=>new T.Texture()}));
    return parse.apply(this,args);
  });
  t.mock.method(DRACOLoader.prototype,'preload',function(){return this;});
  t.mock.method(DRACOLoader.prototype,'decodeGeometry',async(buffer,{attributeIDs})=>{
    const decoder = new draco.Decoder(), mesh = new draco.Mesh();
    try {
      const status = decoder.DecodeArrayToMesh(new Int8Array(buffer),buffer.byteLength,mesh);
      assert.ok(status.ok());
      const geometry = new T.BufferGeometry();
      const points = decoder.GetAttributeByUniqueId(mesh,attributeIDs.position);
      const positions = new Float32Array(mesh.num_points()*3);
      const faces = new Uint32Array(mesh.num_faces()*3);
      const ptr = draco._malloc(Math.max(positions.byteLength,faces.byteLength));
      try {
        decoder.GetAttributeDataArrayForAllPoints(mesh,points,draco.DT_FLOAT32,positions.byteLength,ptr);
        positions.set(new Float32Array(draco.HEAPF32.buffer,ptr,positions.length));
        decoder.GetTrianglesUInt32Array(mesh,faces.byteLength,ptr);
        faces.set(new Uint32Array(draco.HEAPU32.buffer,ptr,faces.length));
      } finally { draco._free(ptr); }
      geometry.setAttribute('position',new T.BufferAttribute(positions,3));
      geometry.setIndex(new T.BufferAttribute(faces,1));
      return geometry;
    } finally { draco.destroy(mesh); draco.destroy(decoder); }
  });
  t.after(()=>cityAssetBytes.clear());
  return fetches;
}

test('both Career cars load on demand, share GPU data, face down the lane and roll independently',async t=>{
  const fetches = await localAssets(t);
  for (const [kind,id] of [['hatch','fiat'],['sedan','audi']]) {
    const asset = COLLECTION_BY_ID.get(id);
    const a = createCivilianCar(kind), b = createCivilianCar(kind);
    const before = fetches.mock.callCount();
    a.group.visible = false;
    a.update(1,false,0,0,false);
    assert.equal(fetches.mock.callCount(),before);
    a.group.visible = true;
    a.update(1,true,1,0,false);
    b.update(0,false,0,0,false);
    assert.ok(a.group.getObjectByName('Street car · preview'));
    await Promise.all([a.whenIdle(),b.whenIdle()]);
    assert.equal(fetches.mock.callCount(),before+1);
    assert.equal(fetches.mock.calls[before].arguments[0],asset.url);
    assert.equal(a.group.getObjectByName('Street car · preview'),undefined);
    const model = a.group.getObjectByName(asset.name);
    assert.ok(model);
    const bounds = new T.Box3().setFromObject(model,true);
    assert.ok(Math.abs(bounds.min.y)<.02);
    assert.ok(Math.abs(bounds.min.z+2.25)<.02 && Math.abs(bounds.max.z-2.25)<.02);
    assert.ok(Math.abs(bounds.min.x+.95)<.02 && Math.abs(bounds.max.x-.95)<.02);
    const wheels = [];
    model.traverse(o=>{ if(o.userData.rollingWheel) wheels.push(o); });
    assert.equal(wheels.length,4);
    for (const wheel of wheels) {
      const second = b.group.getObjectByName(wheel.name);
      const location = wheel.getWorldPosition(new T.Vector3());
      assert.equal(location.z<0,wheel.userData.rollingWheel.front);
      assert.notDeepEqual(wheel.quaternion.toArray(),second.quaternion.toArray());
    }
    const left=a.group.getObjectByName('Front door left'),right=a.group.getObjectByName('Front door right');
    assert.equal(left.rotation.y,-1);
    assert.equal(right.rotation.y,1);
    const lamp = a.group.getObjectByName('Brake lights').children[0];
    const lit = lamp.material.color.getHex();
    a.update(1.5,false,0,0,true);
    assert.notEqual(lamp.material.color.getHex(),lit);
    assert.equal(left.parent.visible,false);
    for (const wheel of wheels) assert.ok(wheel.quaternion.equals(b.group.getObjectByName(wheel.name).quaternion));
    const first = model.getObjectsByProperty('isMesh',true)[0];
    assert.equal(first.geometry,b.group.getObjectByName(first.name).geometry);
    const disposals = new Set();
    for (const resource of [first.geometry,first.material,lamp.material]) {
      resource.addEventListener('dispose',()=>{assert.ok(!disposals.has(resource));disposals.add(resource);});
    }
    a.dispose();
    assert.equal(a.group.children.length,0);
    assert.deepEqual([...disposals],[lamp.material]);
    b.dispose();
    b.dispose();
    await b.whenIdle();
    assert.equal(disposals.size,3);
  }
});

test('cancelling the last in-flight car aborts its load and never mounts a late model',async t=>{
  let signal;
  t.mock.method(globalThis,'fetch',(_,options)=>new Promise((_,reject)=>{
    signal=options.signal;
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  }));
  const a=createCivilianCar('hatch'), b=createCivilianCar('hatch');
  a.update(1,false,0,0,false);
  b.update(0,false,0,0,false);
  a.dispose();
  assert.equal(signal.aborted,false);
  b.dispose();
  assert.equal(signal.aborted,true);
  await Promise.all([a.whenIdle(),b.whenIdle()]);
  assert.equal(a.group.children.length+b.group.children.length,0);
});

test('a missing optional car keeps a visible rolling fallback and does not retry per frame',async t=>{
  const fetches=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:404}));
  t.mock.method(console,'warn',()=>{});
  const car=createCivilianCar('sedan');
  car.update(0,false,0,0,false);
  await car.whenIdle();
  car.update(2,true,.5,0,false);
  assert.equal(fetches.mock.callCount(),1);
  const preview=car.group.getObjectByName('Street car · preview');
  assert.equal(preview.visible,true);
  assert.equal(car.group.getObjectByName('Front door right').rotation.y,.5);
  const wheel=preview.children.find(m=>m.userData.rollingWheel);
  assert.notEqual(wheel.quaternion.x,0);
  car.dispose();
});
