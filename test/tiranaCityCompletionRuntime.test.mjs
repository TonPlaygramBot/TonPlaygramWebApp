import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../webapp/node_modules/esbuild/lib/main.js';
const temp=await mkdtemp(join(tmpdir(),'tirana-completion-'));
let api;
try{
 const file=join(temp,'runtime.mjs');
 await build({stdin:{contents:`
  export {beginCityFrame} from './src/games/tiranastreets/renderSettings';
  export * as T from 'three';
  export {CityCompletionLayer} from './src/games/tirana-city-completion/CityCompletionLayer';
  export {FacadeCompletionLayer} from './src/games/tirana-city-completion/FacadeCompletionLayer';
  export {CITY_COMPLETION} from './src/games/tirana-city-completion/data.mjs';
  export {NEIGHBOURHOOD} from './src/games/tirana-neighbourhood/data.mjs';
  export {MappedBuildingCells} from './src/games/tirana-neighbourhood/MappedBuildingCells';
  export {sourceSurfaceClass,SOURCE_TONE,SOURCE_REVIEWED_PAINT} from './src/games/tirana-neighbourhood/facadePhotomaterials';
  export {WORLD} from './src/games/tiranastreets/shared/world.mjs';
 `,resolveDir:new URL('../webapp/',import.meta.url).pathname,loader:'ts'},outfile:file,bundle:true,platform:'node',format:'esm'});
 api=await import(pathToFileURL(file).href);
}finally{await rm(temp,{recursive:true,force:true});}
const {T,CityCompletionLayer,FacadeCompletionLayer,CITY_COMPLETION:C}=api;
// Model the canvas and the pending image request used by Three's loader.
// Disposing a district must also work before any scan finishes loading.
globalThis.document={
 createElementNS(namespace,tag){
  assert.equal(namespace,'http://www.w3.org/1999/xhtml');
  assert.equal(tag,'img');
  return new EventTarget();
 },
 createElement:()=>({width:0,height:0,getContext:()=>new Proxy({},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)})})};
test('all photo-reviewed shells keep their own upper trim and never acquire a second generic facade',()=>{
 const ids=new Set(['1170406859','1170406860','1170406861','1170406862',
  '400651071','1010185352','1196135047','1196135182',
  '471736071','1243582165','725969177','725983913','726180756',
  '1188700754','725980211','443666780',
  '1210708942',
  '651919188',
  '462428113','462428112','1264125166','443666789']);
 const raw=api.NEIGHBOURHOOD.buildings.filter(b=>ids.has(b.id));
 const active=api.WORLD.buildings.filter(b=>ids.has(b.id));
 assert.equal(raw.length,ids.size);
 assert.equal(active.length,ids.size);
 const extras=new FacadeCompletionLayer(raw,active);
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new api.MappedBuildingCells(raw,wall,glass,true,false);
 try{
  assert.equal(extras.group.userData.eligibleBuildings,0);
  for(const b of active){
   // Reviewed paint has a dedicated finish so the registered tint can use
   // the relief map. A roof must never inherit either wall classification.
   assert.ok(Number.isFinite(b.reviewedWall),b.id);
   assert.equal(api.sourceSurfaceClass(b),api.SOURCE_REVIEWED_PAINT,b.id);
   assert.notEqual(api.sourceSurfaceClass(b,true),api.SOURCE_REVIEWED_PAINT,b.id);
   assert.notEqual(api.sourceSurfaceClass(b,true),api.SOURCE_TONE,b.id);
   const close=cells.build([b],true);
   try{
    const trim=close.getObjectByName('Tirana street balconies and window bands');
    assert.ok(trim?.geometry.getAttribute('position').count>0,b.id);
   }finally{close.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});}
  }
 }finally{cells.dispose();wall.dispose();glass.dispose();extras.dispose();}
});
test('nearby Kavaja trim loads after local walls but before distant shells on both quality settings',()=>{
 const row=api.NEIGHBOURHOOD.buildings.find(b=>b.id==='1170406861');
 const distant=Array.from({length:256},(_,i)=>({
  id:'distant-'+i,p:[[10,i],[16,i],[16,i+.5],[10,i+.5]],h:6
 }));
 for(const battery of [false,true]){
  const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
  const layer=new api.MappedBuildingCells([row,...distant],wall,glass,true,false);
  try{
   // One generator step at a time isolates scheduling from CPU speed.
   const calls=[];
   for(const queue of [layer.districtJobs,layer.jobs]){
    const step=queue.run.bind(queue);
    queue.run=()=>{
     calls.push(queue===layer.jobs?'detail':'shell');
     step(1,1,()=>0);
    };
   }
   const frame=()=>{
    // The actual renderer starts a new CPU budget before each frame,
    // including when the active queue changes from shell to detail.
    api.beginCityFrame();
    const count=calls.length;
    layer.update({x:-1320,z:120},battery);
    assert.equal(calls.length,count+1);
   };
   frame();
   assert.equal(layer.group.userData.pendingJobs,1);
   assert.equal(calls[0],'shell');
   while(layer.group.userData.pendingJobs&&calls.length<100)frame();
   assert.equal(layer.group.userData.pendingJobs,0);
   assert.equal(layer.group.userData.pendingDistricts,1);
   const first=calls.indexOf('detail');
   assert.ok(first>0);
   assert.equal(calls.lastIndexOf('detail')-first,5);
   assert.ok(layer.buckets.some(b=>b.detail?.children.length));
   while(!layer.group.userData.ready&&calls.length<100)frame();
   assert.equal(layer.group.userData.loadedDistricts,2);
  }finally{layer.dispose();wall.dispose();glass.dispose();}
 }
});
test('actual Blender batches remain bounded, finite and disposable across city/quality changes',()=>{
 const streets=new CityCompletionLayer(),facades=new FacadeCompletionLayer();
 const material=streets.signs.material;
 const shader={...T.ShaderLib.standard};
 material.onBeforeCompile(shader);
 assert.equal(material.side,T.DoubleSide);
 assert.ok(material.alphaTest>0);
 assert.match(shader.fragmentShader,/#include <map_fragment>\s+if \(!gl_FrontFacing\) diffuseColor\.rgb = vec3/);
 assert.ok(shader.fragmentShader.indexOf('gl_FrontFacing')<shader.fragmentShader.indexOf('#include <alphatest_fragment>'));
 let tick=0;for(const p of [{x:1182,z:201},{x:-550,z:-320},...C.fixtures.filter(p=>p.kind==='direction').slice(0,3),{x:8000,z:8000}])for(const battery of [false,true]){
  streets.update(++tick,p,battery);facades.update(tick,p,battery);
  for(const layer of [streets,facades])layer.group.traverse(o=>{if(!(o instanceof T.InstancedMesh))return;assert.ok(o.count<=o.instanceMatrix.count,o.name);assert.ok(o.count>=0);const a=o.instanceMatrix.array;for(let i=0;i<o.count*16;i++)assert.ok(Number.isFinite(a[i]));});
  const uv=streets.signs.geometry.getAttribute('instanceAtlas');for(let i=0;i<streets.signs.count;i++){assert.ok(uv.getX(i)>=0&&uv.getX(i)+uv.getZ(i)<=1.00001);assert.ok(uv.getY(i)>=0&&uv.getY(i)+uv.getW(i)<=1.00001);}
 }
 assert.equal(streets.signs.count,0);assert.equal(streets.lenses.count,0);assert.equal(streets.white.count,0);
 for(const layer of [streets,facades]){const resources=new Set();layer.group.traverse(o=>{if(o instanceof T.Mesh){resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){resources.add(m);for(const v of Object.values(m))if(v instanceof T.Texture)resources.add(v);}}});let disposed=0;resources.forEach(r=>r.addEventListener('dispose',()=>disposed++));layer.dispose();layer.dispose();assert.equal(disposed,resources.size);assert.equal(layer.group.children.length,0);}
});
test('late updates cannot resurrect retired layers',()=>{const layer=new CityCompletionLayer();layer.dispose();layer.update(100,C.fixtures[0]);assert.equal(layer.group.children.length,0);});

test('the city draws a single pole on Luigj Gurakuqi and the standalone catalogue keeps its static kit',()=>{
 const position=C.fixtures.find(p=>p.kind==='street_lamp'&&p.x===160.67&&p.z===-106.71);
 assert.ok(position);
 const route=new CityCompletionLayer(),catalogue=new CityCompletionLayer({standalone:true});
 try {
  for(const layer of [route,catalogue])layer.update(1,position);
  const count=layer=>{
   const mesh=layer.batches.get('street_lamp').meshes[0];
   let atSite=0;
   for(let i=0;i<mesh.count;i++){
    const m=new T.Matrix4();mesh.getMatrixAt(i,m);
    if(Math.hypot(m.elements[12]-position.x,m.elements[14]-position.z)<.01)atSite++;
   }
   return atSite;
  };
  assert.equal(count(route),0);
  assert.equal(count(catalogue),1);
 } finally {route.dispose();catalogue.dispose();}
});

test('parking shares asynchronous road scans, respects the streaming cap and does not own the textures',()=>{
 const road=new T.MeshStandardMaterial();
 const layer=new CityCompletionLayer({parkingAsphalt:()=>road});
 const textures=[new T.Texture(),new T.Texture(),new T.Texture()];
 const lot=C.parking.find(l=>l.id==='way/745154694');
 let disposed=0;
 textures.forEach(t=>t.addEventListener('dispose',()=>disposed++));
 try{
  layer.update(1,lot.bays[80],false);
  assert.ok(layer.white.count>90 && layer.white.count<=240);
  assert.equal(layer.white.material.map,null);
  [road.map,road.normalMap,road.roughnessMap]=textures;
  layer.update(2,lot.bays[80],true);
  assert.equal(layer.white.count,90);
  assert.equal(layer.group.userData.visible.bays,layer.white.count);
  for(const key of ['map','normalMap','roughnessMap'])assert.equal(layer.white.material[key],road[key]);
  const v=layer.white.material.version;
  layer.update(3,lot.bays[80],true);
  assert.equal(layer.white.material.version,v);
  layer.update(4,{x:8000,z:8000});
  assert.equal(layer.white.count,0);
  layer.dispose();
  assert.equal(disposed,0);
 }finally{layer.dispose();textures.forEach(t=>t.dispose());road.dispose();}
});

test('the race ribbon still suppresses parking and an isolated bay keeps its full footprint',()=>{
 const bay={x:0,z:0,w:5,d:2.6,yaw:Math.PI/5};
 const data={...C,fixtures:[],trees:[],shrubs:[],arrows:[],parking:[{id:'test/row',bays:[bay]}]};
 const city=new CityCompletionLayer({},data);
 const race=new CityCompletionLayer({track:{width:5,points:[[-12,0],[12,0]]}},data);
 try{
  city.update(1,bay);
  race.update(1,bay);
  assert.equal(race.white.count,0);
  assert.equal(city.white.count,1);
  assert.equal(city.white.geometry.index.count/3,4);
  const m=new T.Matrix4();
  city.white.getMatrixAt(0,m);
  const scale=new T.Vector3().setFromMatrixScale(m);
  assert.ok(Math.abs(scale.x-bay.w)<1e-5 && Math.abs(scale.z-bay.d)<1e-5);
  assert.equal(city.white.material.map,null);
 }finally{race.dispose();city.dispose();}
});
