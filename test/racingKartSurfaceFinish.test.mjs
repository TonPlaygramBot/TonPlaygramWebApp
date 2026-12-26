import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import * as T from '../webapp/node_modules/three/build/three.module.js';
import {GLTFLoader} from '../webapp/node_modules/three/examples/jsm/loaders/GLTFLoader.js';
import {applyRacingKartFinish,bindTyreSpin} from '../webapp/src/games/kartroyale/kartSurfaceFinish.mjs';
import {buildFutureKart} from '../webapp/src/games/kartroyale/futureKartModel.mjs';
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
const roster=KARTS.map(k=>k.id);
for(const id of roster)for(const low of [false,true]){
 test(`${id} ${low?'distance':'close'} finish preserves the race rig and draw budget`,async()=>{
  let scene;
  if(FUTURE_KART_BY_ID.has(id))scene=buildFutureKart(id,low);
  else {
   const data=await readFile(new URL(`../webapp/public/assets/kart-royale/karts/${id}${low?'-lod':''}.glb`,import.meta.url));
   scene=(await new GLTFLoader().parseAsync(data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength),'')).scene;
  }
  const before=inspect(scene);applyRacingKartFinish(scene,low);
  const after=inspect(scene);
  assert.deepEqual(after.min,before.min);assert.deepEqual(after.max,before.max);
  assert.deepEqual(after.pivots,before.pivots);assert.equal(after.draws,before.draws);
  if(low)assert.equal(after.triangles,before.triangles);
  else assert.ok(after.triangles>before.triangles&&after.triangles-before.triangles<=1100);
  const wheel=scene.getObjectByName('steering_wheel');
  const trim=wheel.children.filter(m=>m.material?.map?.name==='Steering alignment tape and hub');
  assert.equal(trim.length,low?0:2);
  if(!low){
    const [rim,hub]=trim;
    assert.equal(rim.material.map,hub.material.map);
    assert.equal(rim.material.map.image.data.byteLength,32768);
    scene.traverse(m=>{
      if(m.isMesh&&m.material?.map===rim.material.map)assert.equal(m.parent,wheel);
    });
  }
  let tyres=0,coated=0;const maps=new Set();
  scene.traverse(o=>{if(o.isMesh&&o.material?.name==='Slick vulcanised rubber'){
     tyres++;assert.ok(o.geometry.attributes.color.normalized);
     const shades=o.geometry.attributes.color.array;
     assert.ok(shades.some(v=>v!==shades[0]));
   }
   if(o.isMesh&&o.material?.name==='paint'&&o.material.isMeshPhysicalMaterial)coated++;
   if(o.isMesh&&o.material?.roughnessMap)maps.add(o.material.roughnessMap);
  });
  // The six fixed-livery concepts omit the recolourable paint slot.
  const factoryCoat=!low&&!FUTURE_KART_BY_ID.has(id);
  assert.equal(tyres,4);assert.equal(coated>0,factoryCoat);
  assert.equal(maps.size,factoryCoat?1:0);
  for(const map of maps)assert.equal(map.image.data.byteLength,16384);
  const wheelMaps=new Set(),uniforms=new Set();
  for(const suffix of ['fl','fr','rl','rr']){
    const wheel=scene.getObjectByName('wheel_'+suffix).clone();
    const rubber=wheel.children.find(o=>o.material?.name==='Slick vulcanised rubber');
    rubber.material=rubber.material.clone();
    const uniform=bindTyreSpin(wheel);
    if(low){
      assert.equal(uniform,undefined);
      assert.equal(rubber.material.map,null);
    }else{
      const shader={uniforms:{},fragmentShader:T.ShaderLib.standard.fragmentShader};
      rubber.material.onBeforeCompile(shader);
      assert.equal(shader.uniforms.tyreBlur,uniform);
      assert.match(shader.fragmentShader,/uniform float tyreBlur/);
      uniforms.add(uniform);
      wheelMaps.add(rubber.material.map);
    }
  }
  if(!low){
    assert.equal(uniforms.size,4,'each wheel follows its own angular speed');
    assert.equal(wheelMaps.size,1,'four tyres share one atlas');
    const [{image:{data,width,height}}]=wheelMaps;
    assert.ok(data.byteLength<=128*1024);
    for(let row=0;row<height;row++){
      const base=row*width*4;
      let total=0;
      for(let x=0;x<width;x++)total+=data[base+x*4+1];
      const average=Math.round(total/width);
      assert.equal(data[base+3],average);
      assert.equal(data[base+width*4-1],average);
    }
  }
  applyRacingKartFinish(scene,low);assert.deepEqual(inspect(scene),after);
 });
}
