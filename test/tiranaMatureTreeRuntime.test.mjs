import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../webapp/node_modules/esbuild/lib/main.js';
const dir=await mkdtemp(join(tmpdir(),'tirana-mature-runtime-'));
let api;
try{const file=join(dir,'api.mjs');await build({stdin:{contents:`export * as T from 'three';export {MatureTreeLayer} from './src/games/tirana-street-life/MatureTreeLayer';`,resolveDir:new URL('../webapp/',import.meta.url).pathname,loader:'ts'},bundle:true,format:'esm',platform:'node',outfile:file});api=await import(pathToFileURL(file));}finally{await rm(dir,{recursive:true,force:true});}
const {T,MatureTreeLayer}=api;
const tick=()=>new Promise(r=>setTimeout(r,0));
const source=()=>{const g=new T.Group();g.add(new T.Mesh(new T.BoxGeometry(3,5,3),new T.MeshStandardMaterial()));return g;};
function fixture(trees){
 const old=globalThis.document;
 globalThis.document={createElement:()=>({width:0,height:0,getContext:()=>({beginPath(){},ellipse(){},fill(){}})})};
 try{return new MatureTreeLayer(trees);}finally{globalThis.document=old;}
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
  assert.equal(far.length,4);
  for(const {shape,wood,leaves} of far){
   assert.equal(wood.count,1);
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
