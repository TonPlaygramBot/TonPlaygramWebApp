import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {applyRacingKartFinish} from '../webapp/src/games/kartroyale/kartSurfaceFinish.mjs';
import {KARTS} from '../webapp/src/games/kartroyale/vehicleCatalog.mjs';
import {FUTURE_KART_BY_ID} from '../webapp/src/games/kartroyale/futureKartConcepts.mjs';

const nodes=['body','wheel_fl','wheel_fr','wheel_rl','wheel_rr','steer_fl','steer_fr',
  'driver_eye','driver_mount','steering_wheel','pedal_brake','pedal_throttle','exhaust_mount'];
function inspect(root){
 root.updateMatrixWorld(true);
 const b=new T.Box3().setFromObject(root,true);
 let draws=0,triangles=0;
 root.traverse(o=>{if(o.isMesh){draws++;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3;}});
 return {min:b.min.toArray(),max:b.max.toArray(),draws,triangles,
  pivots:nodes.map(n=>{const part=root.getObjectByName(n);assert.ok(part,n);return [part.position.toArray(),part.quaternion.toArray()];})};
}
const roster=KARTS.filter(k=>!FUTURE_KART_BY_ID.has(k.id)).map(k=>k.id);
for(const id of roster)for(const low of [false,true]){
 test(`${id} ${low?'distance':'close'} finish preserves the race rig and draw budget`,async()=>{
  const data=await readFile(new URL(`../webapp/public/assets/kart-royale/karts/${id}${low?'-lod':''}.glb`,import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'');
  const before=inspect(scene);applyRacingKartFinish(scene,low);
  const after=inspect(scene);
  assert.deepEqual(after.min,before.min);assert.deepEqual(after.max,before.max);
  assert.deepEqual(after.pivots,before.pivots);assert.equal(after.draws,before.draws);
  if(low)assert.equal(after.triangles,before.triangles);
  else assert.ok(after.triangles>before.triangles&&after.triangles-before.triangles<=1100);
  let tyres=0,coated=0;const maps=new Set();
  scene.traverse(o=>{if(o.isMesh&&o.material?.name==='Slick vulcanised rubber'){
     tyres++;assert.ok(o.geometry.attributes.color.normalized);
     const shades=o.geometry.attributes.color.array;
     assert.ok(shades.some(v=>v!==shades[0]));
   }
   if(o.isMesh&&o.material?.name==='paint'&&o.material.isMeshPhysicalMaterial)coated++;
   if(o.isMesh&&o.material?.roughnessMap)maps.add(o.material.roughnessMap);
  });
  assert.equal(tyres,4);assert.equal(coated>0,!low);
  assert.equal(maps.size,low?0:1);
  for(const map of maps)assert.equal(map.image.data.byteLength,16384);
  applyRacingKartFinish(scene,low);assert.deepEqual(inspect(scene),after);
 });
}
