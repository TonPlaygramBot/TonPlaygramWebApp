import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../webapp/node_modules/esbuild/lib/main.js';
const dir=await mkdtemp(join(tmpdir(),'tirana-mature-runtime-'));
let api;
try{const file=join(dir,'api.mjs');await build({stdin:{contents:`export * as T from 'three';export {MatureTreeLayer} from './src/games/tirana-street-life/MatureTreeLayer';export {StaticCityView} from './src/games/tiranastreets-november/street-career/StaticCityView';`,resolveDir:new URL('../webapp/',import.meta.url).pathname,loader:'ts'},bundle:true,format:'esm',platform:'node',outfile:file});api=await import(pathToFileURL(file));}finally{await rm(dir,{recursive:true,force:true});}
const {T,MatureTreeLayer}=api;
const tick=()=>new Promise(r=>setTimeout(r,0));
const source=()=>{const g=new T.Group();g.add(new T.Mesh(new T.BoxGeometry(3,5,3),new T.MeshStandardMaterial()));return g;};
function fixture(trees,options){
 const old=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({beginPath(){},ellipse(){},fill(){}})})};
 try{return new MatureTreeLayer(trees,options);}finally{globalThis.document=old;}
}
const tree=(id,x,shape='garden')=>({id,x,z:0,shape,height:8,crown:4,seed:1,zone:'mapped'});
const generated=l=>l.batches.reduce((n,b)=>n+b.wood.count,0);
test('actual mature layer handles delayed medium readiness, hysteresis and exact single ownership',async()=>{
 const layer=fixture([tree('one',60)]);let finishMedium,nearCalls=0,mediumCalls=0;
 layer.imported.loadSource=async()=>{nearCalls++;return source();};
 layer.mediumImported.loadSource=()=>{mediumCalls++;return new Promise(r=>{finishMedium=r;});};
 try{
  layer.update(0,{x:0,z:0});assert.equal(generated(layer),1);
  await tick();layer.update(.01,{x:0,z:0}); // readiness change must bypass movement throttle
  assert.equal(layer.group.userData.importedTrunks,1);assert.equal(layer.group.userData.mediumImportedTrunks,0);assert.equal(generated(layer),0);
  finishMedium(source());await tick();layer.update(.02,{x:0,z:0});
  assert.equal(layer.group.userData.mediumImportedTrunks,1);assert.equal(layer.imported.group.userData.visibleTrees,0);assert.equal(generated(layer),0);
  layer.update(1,{x:10,z:0},false,true);assert.equal(layer.group.userData.mediumImportedTrunks,1); // 50 m dead band
  layer.update(2,{x:16,z:0},false,true);assert.equal(layer.group.userData.mediumImportedTrunks,0); //44m returns close
  assert.equal(layer.imported.group.userData.visibleTrees,1);assert.equal(nearCalls,1);assert.equal(mediumCalls,1);
 }finally{layer.dispose();layer.dispose();}
 assert.equal(layer.group.children.length,0);
});
test('actual mature layer combines both LOD budgets and preserves unsupported species fallback',async()=>{
 const trees=[...Array.from({length:12},(_,i)=>tree('g'+i,5+i*7)),tree('cypress',2,'column')];
 const layer=fixture(trees);
 layer.imported.loadSource=async()=>source();layer.mediumImported.loadSource=async()=>source();
 try{
  layer.update(0,{x:0,z:0});await tick();layer.update(1,{x:0,z:0},false,true);await tick();layer.update(2,{x:0,z:0},false,true);
  assert.equal(layer.group.userData.importedTrunks,8);assert.equal(generated(layer),5);
  assert.equal(layer.imported.group.userData.visibleTrees+layer.mediumImported.group.userData.visibleTrees,8);
  layer.update(3,{x:0,z:0},true,true);assert.equal(layer.group.userData.importedTrunks,3);assert.equal(generated(layer),10);
  for(const child of [...layer.imported.group.children,...layer.mediumImported.group.children])if(child.count)assert.equal(child.castShadow,false);
  layer.retire();layer.update(4,{x:1000,z:0},true,true);assert.equal(layer.group.userData.importedTrunks,3);
 }finally{layer.dispose();}
});

test('all fallback crowns meet their trunks even before distance textures resolve',()=>{
 const shapes=['umbrella','garden','upright','column'];
 const layer=fixture(shapes.map((shape,i)=>({...tree(shape,370+i,shape),height:14,crown:10.6})));
 try{
  layer.update(0,{x:0,z:0});
  const far=layer.batches.filter(b=>b.lod===2);
  // The upright and garden silhouettes share one distant geometry.
  assert.equal(far.length,3);
  assert.equal(far.find(b=>b.shape==='upright').alias,'garden');
  assert.equal(far.reduce((n,b)=>n+b.wood.count,0),shapes.length);
  for(const [i,shape] of shapes.entries()){
   const {wood,leaves}=far.find(b=>b.shape===shape||b.alias===shape);
   assert.equal(leaves.count,wood.count);
   const slot=Array.from({length:wood.count},(_,j)=>wood.instanceMatrix.array[16*j+12]).indexOf(370+i);
   assert.notEqual(slot,-1,shape);
   assert.equal(leaves.instanceMatrix.array[16*slot+12],370+i);
   const trunk=wood.geometry,canopy=leaves.geometry;
   const triangles=g=>(g.index?.count??g.attributes.position.count)/3;
   assert.ok(triangles(trunk)+triangles(canopy)<=30);
   trunk.computeBoundingBox();
   assert.ok(Math.abs(trunk.boundingBox.min.y)<1e-6);
   // Test the actual underside on the trunk axis, not the canopy bounds.
   const material=new T.MeshBasicMaterial({side:T.DoubleSide});
   const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,1,0));
   const hit=ray.intersectObject(new T.Mesh(canopy,material))[0];
   material.dispose();
   assert.ok(hit&&hit.distance<trunk.boundingBox.max.y,shape);
  }
 }finally{layer.dispose();}
});

test('near and medium trunks use one tapered base, bounded wood, and a disposable bark map',()=>{
 const layer=fixture([tree('one',12,'umbrella')]);
 const batches=layer.batches.filter(b=>b.lod<2);
 const map=batches[0].wood.material.map;
 let released=0;
 map.addEventListener('dispose',()=>released++);
 try{
  assert.equal(batches.length,2);
  // The red channel must not overflow into dark cyan spots on the bark.
  const pixels=map.image.data;
  for(let i=0;i<pixels.length;i+=4)assert.ok(pixels[i]>=pixels[i+1]);
  for(const {wood,lod} of batches){
   assert.equal(wood.material.map,map);
   const g=wood.geometry,p=g.attributes.position;
   const sides=lod===0?7:5;
   assert.ok(g.index.count/3<=(2+12)*4*sides);
   const radius=i=>Math.hypot(p.getX(i),p.getZ(i));
   assert.ok(radius(4*(sides+1))>radius(3*(sides+1)));
   for(let i=0;i<p.count;i++)assert.ok(Number.isFinite(p.getX(i)+p.getY(i)+p.getZ(i)));
  }
 }finally{layer.dispose();layer.dispose();}
 assert.equal(released,1);
});

test('Career trims only the eye draw of near trees, retaining every caster and camera-edge crown',()=>{
 const trees=Array.from({length:64},(_,i)=>({
  ...tree('t'+i,i===1?7:0,'upright'),z:i<12?-20-i:4+i*.7,seed:i+1
 }));
 const camera=new T.PerspectiveCamera(60,390/844,.1,120);
 camera.position.set(0,1.7,0);
 const layer=fixture(trees,{careerDetail:true,cullFarTrees:true});
 const original=fixture(trees,{cullFarTrees:true});
 const viewer={x:0,z:0};
 const instances=({wood,leaves})=>Array.from({length:wood.count},(_,i)=>{
  const matrix=[...wood.instanceMatrix.array.slice(16*i,16*i+16)];
  assert.deepEqual(matrix,[...leaves.instanceMatrix.array.slice(16*i,16*i+16)]);
  return {matrix,color:[...leaves.instanceColor.array.slice(i*3,i*3+3)]};
 }).sort((a,b)=>a.matrix[14]-b.matrix[14]);
 try{
  for(const l of [original,layer])l.update(0,viewer,false,true,camera);
  const batch=layer.batches[0];
  assert.deepEqual(instances(batch),instances(original.batches[0]));
  for(const mesh of [batch.wood,batch.leaves]){
   const version=mesh.instanceMatrix.version;
   assert.equal(mesh.castShadow,true);
   mesh.onBeforeShadow();
   assert.equal(mesh.count,64);
   mesh.onBeforeRender(null,null,camera);
   assert.equal(mesh.count,12,'keep a crown even when the trunk lies outside the portrait frame');
   for(let i=0;i<mesh.count;i++)assert.ok(mesh.instanceMatrix.array[i*16+14]<0);
   mesh.onAfterRender();
   assert.equal(mesh.count,64);
   const reverse=camera.clone();
   reverse.rotation.y=Math.PI;
   reverse.updateMatrixWorld();
   mesh.onBeforeRender(null,null,reverse);
   assert.equal(mesh.count,64,'stale partition does not clip a second camera');
   mesh.onAfterRender();
   mesh.onBeforeRender(null,null,camera);
   mesh.onBeforeShadow();
   assert.equal(mesh.count,64,'shadow pass is safe even after an interrupted draw');
   assert.equal(mesh.instanceMatrix.version,version);
   assert.equal(mesh.instanceMatrix.updateRanges[0].count,64*16);
  }
  original.batches[0].wood.onBeforeRender(null,null,camera);
  assert.equal(original.batches[0].wood.count,64,'other modes retain original draws');
  layer.update(1,viewer,true,true,camera);
  assert.equal(batch.wood.count,0);
  batch.wood.onBeforeRender(null,null,camera);
  assert.equal(batch.wood.count,0);
  assert.equal(generated(layer),64);
 }finally{layer.dispose();original.dispose();}
});

test('near tree clipping follows translated sectors, elevation and the current camera projection',()=>{
 const layer=fixture([{...tree('near',25,'column'),z:-20}],{careerDetail:true});
 const camera=new T.PerspectiveCamera(60,360/800,.1,200);
 const mesh=layer.batches[0].leaves;
 try{
  layer.group.position.x=-10;
  camera.position.y=80;
  layer.update(0,{x:0,z:0},false,true,camera);
  layer.group.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera);
  assert.equal(mesh.count,0);
  mesh.onAfterRender();
  assert.equal(mesh.count,1);
  camera.aspect=1.8;
  camera.updateProjectionMatrix();
  mesh.onBeforeRender(null,null,camera);
  assert.equal(mesh.count,1,'do not assume the vertical position before the terrain shader');
  mesh.onAfterRender();
  camera.aspect=.45;
  camera.updateProjectionMatrix();
  layer.group.position.x=-25;
  layer.group.updateMatrixWorld();
  mesh.onBeforeRender(null,null,camera);
  assert.equal(mesh.count,1,'a moved sector must be rechecked without a layer update');
  mesh.onAfterRender();
 }finally{layer.dispose();}
});

test('Career packs near and medium canopies against the final lens on the first frame and on rapid turns',()=>{
 const trees=[-25,15,33,-90,95].map((z,i)=>({...tree('view'+i,0,'column'),z,seed:i+1}));
 const layer=fixture(trees,{careerDetail:true});
 const view=new api.StaticCityView();
 view.trees=[layer.useDrawCamera()];
 const camera=new T.PerspectiveCamera(65,390/844,.1,250);
 const viewer={x:0,z:0};
 const near=layer.batches.find(b=>b.lod===0),medium=layer.batches.find(b=>b.lod===1);
 const check=(batch,expected,total)=>{
  for(const mesh of [batch.wood,batch.leaves]){
   mesh.onBeforeRender(null,null,camera);
   assert.equal(mesh.count,expected.length);
   assert.deepEqual(expected,Array.from({length:mesh.count},(_,i)=>mesh.instanceMatrix.array[16*i+14]));
   mesh.onAfterRender();
   assert.equal(mesh.count,total);
   mesh.onBeforeShadow();
   assert.equal(mesh.count,total);
  }
 };
 try{
  // At the layer tick the camera is still facing backwards. The final
  // render looks down -Z, and must not draw all the stale +Z candidates.
  camera.rotation.y=Math.PI;
  layer.update(0,viewer,false,false,camera);
  viewer.x=1000; // No reference to a subsequently mutated simulation point.
  camera.rotation.y=0;
  view.select(camera);
  check(near,[-25],3);check(medium,[-90],2);
  const version=near.leaves.instanceMatrix.version;
  view.restore();
  view.select(camera);
  assert.equal(near.leaves.instanceMatrix.version,version);
  viewer.x=0;
  layer.update(.01,viewer,false,false,camera);
  camera.rotation.y=Math.PI;
  view.select(camera);
  check(near,[15,33],3);check(medium,[95],2);
  // Same lens, changed pool. A cached clip count must not leak across LODs.
  layer.update(.02,viewer,true,true,camera);
  view.select(camera,false);
  check(near,[],0);check(medium,[15,33,95],5);
  layer.update(.03,viewer,false,true,camera);
  layer.retire();
  view.select(camera);
  check(near,[],0);
 }finally{layer.dispose();}
});

test('an unregistered view keeps ordinary and no-camera tree updates synchronous',()=>{
 const camera=new T.PerspectiveCamera(65,360/800,.1,150);
 const trees=[tree('one',10,'column')];
 const classic=fixture(trees).useDrawCamera(),career=fixture(trees,{careerDetail:true}).useDrawCamera();
 try{
  classic.update(0,{x:0,z:0},false,false,camera);
  assert.equal(generated(classic),1);
  career.update(0,{x:4000,z:0},false,true,camera);
  career.update(1,{x:0,z:0});
  assert.equal(generated(career),1);
  career.selectTreeView(camera);
  assert.equal(generated(career),1);
 }finally{classic.dispose();career.dispose();}
});
