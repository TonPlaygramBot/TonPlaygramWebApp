const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const web = require('node:module').createRequire(path.resolve(__dirname,'../webapp/package.json'));
const ts = web('typescript'), T = web('three');
function load(file,deps={},globals={}){
 const module={exports:{}};
 const source=fs.readFileSync(path.resolve(__dirname,'../webapp/src/games/tirana-street-life',file),'utf8');
 vm.runInNewContext(ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText,{
  module,exports:module.exports,require:id=>id==='three'?T:deps[id],...globals,
 });
 return module.exports;
}
const distant=load('DistantBroadleafLayer.ts');
const imported=load('ImportedTreeLayer.ts',{
 './DistantBroadleafLayer':distant,'../tiranastreets/weaponModelResources':{disposeWeaponResources(){}}
});

async function makeCanopy(trees){
 const {MatureTreeLayer}=load('MatureTreeLayer.ts',{
  './treeBarkScan.mjs':await import('../webapp/src/games/tirana-street-life/treeBarkScan.mjs'),
  './DistantTreeGeometry':load('DistantTreeGeometry.ts'),
  './DistantBroadleafLayer':distant,
  './treeLodPolicy.mjs':await import('../webapp/src/games/tirana-street-life/treeLodPolicy.mjs'),
  './ImportedTreeLayer':imported,
  './kavajeCanopy.mjs':{withKavajeCanopy:t=>t},
  '../tirana-environment/publicRealmCore.mjs':{keepSquareTree:t=>t.id!=='excluded'},
  '../tiranastreets/shared/urbanBounds.mjs':{pointInUrbanBounds:()=>true},
  '../tirana-east/terrainCore.mjs':{groundHeight:()=>4},
  'three/examples/jsm/utils/BufferGeometryUtils.js':await import(require('node:url').pathToFileURL(web.resolve('three/examples/jsm/utils/BufferGeometryUtils.js')))
 },{document:{createElement:()=>({getContext:()=>({beginPath(){},ellipse(){},fill(){}})})}});
 return new MatureTreeLayer(trees);
}
const trunk=(id,x,shape='upright')=>Object.freeze({id,x,z:0,height:12,crown:8,shape,seed:1,zone:'test'});

test('fallback buffers reserve only eligible silhouettes and retain the upright default for unknown profiles',async()=>{
 const layer=await makeCanopy([trunk('a',12),trunk('b',95,'other'),{...trunk('c',270,'column'),baseOffset:.12},trunk('excluded',10,'umbrella')]);
 try{
  assert.equal(layer.batches.length,6);
  for(const {shape,wood,leaves} of layer.batches){
   assert.equal(wood.instanceMatrix.count,shape==='upright'?2:1);
   assert.equal(leaves.instanceMatrix.count,wood.instanceMatrix.count);
  }
  for(const [x,battery] of [[0,false],[0,true],[600,false]]){
   layer.update(0,{x,z:0},battery,true);
   assert.equal(layer.batches.reduce((sum,b)=>sum+b.wood.count,0),3);
   for(const {shape,wood,leaves} of layer.batches){
    assert.ok(wood.count<=wood.instanceMatrix.count);
    assert.equal(wood.count,leaves.count);
    // Only the column tree has a raised planting bed above the mocked 4 m terrain.
    const base=shape==='column'?Math.fround(4.12):4;
    for(let i=0;i<wood.count;i++){
     assert.equal(wood.instanceMatrix.array[i*16+13],base);
     assert.equal(leaves.instanceMatrix.array[i*16+13],base);
    }
   }
  }
 }finally{layer.dispose();}
});

test('cache preserves strict radius, stable ties and closest 6000 as the same viewer object moves',async()=>{
 const trees=[trunk('boundary',2200),trunk('a',-1),trunk('b',1),...Array.from({length:6005},(_,i)=>trunk('t'+i,1500-i*.2))];
 const layer=await makeCanopy(trees);
 try{
  const viewer={x:0,z:0};
  for(const x of [0,.01,0,79.99,80,1600,1580,-2200,0]){
   viewer.x=x;
   const expected=trees.filter(t=>Math.abs(t.x-x)<2200).sort((a,b)=>Math.abs(a.x-x)-Math.abs(b.x-x)).slice(0,6000);
   const active=layer.near(viewer);
   assert.deepEqual(Array.from(active,t=>t.id),expected.map(t=>t.id));
   assert.equal(layer.near({...viewer}),active,'stationary pans reuse distance order');
   layer.update(0,viewer,false,true);
   assert.equal(layer.batches.reduce((sum,b)=>sum+b.wood.count,0),expected.length);
  }
  assert.deepEqual(Array.from(layer.batches,b=>b.wood.instanceMatrix.count),[64,384,6000]);
 }finally{layer.dispose();}
});

test('moving through the canopy margin keeps strict 2D distances, ties and entering trees',async()=>{
 const trees=[
  trunk('east',2200),trunk('west',-2200),trunk('next',2280),trunk('a',1),trunk('b',-1),
  {...trunk('corner',1320),z:1760},
  ...Array.from({length:300},(_,i)=>({...trunk('cluster'+i,10+i*.002),z:8}))
 ];
 const layer=await makeCanopy(trees);
 try{
  for(const [x,z] of [[0,0],[.01,0],[-.01,0],[0,0],[10,8],[11,8],[48,64],[80,0],[80.01,0],[-4410,0],[-4399,0],[0,0]]){
   const expected=trees.map(t=>[t.id,Math.hypot(t.x-x,t.z-z)])
    .filter(([,d])=>d<2200).sort((a,b)=>a[1]-b[1]);
   assert.deepEqual(Array.from(layer.near({x,z}),t=>[t.id,t.distance]),expected);
  }
 }finally{layer.dispose();}
});

test('walking reuses the previous tree order with fewer distance reads than sorting the catalogue',async()=>{
 const trees=Array.from({length:1500},(_,i)=>({...trunk('t'+i,(i*577)%2003-1000),z:(i*811)%2503-1251}));
 const layer=await makeCanopy(trees);
 try{
  let reads=0,referenceReads=0;
  // Count actual distance accesses without adding runtime counters or relying on timing.
  for(const row of layer.near({x:0,z:0})){
   let value=row.distance;
   Object.defineProperty(row,'distance',{get(){reads++;return value;},set(d){value=d;}});
  }
  for(let step=1;step<=12;step++){
   const x=step*.3,z=step*.1;
   const ordered=trees.map(t=>({id:t.id,distance:Math.hypot(t.x-x,t.z-z)}))
    .sort((a,b)=>{referenceReads+=2;return a.distance-b.distance;});
   assert.deepEqual(Array.from(layer.near({x,z}),t=>t.id),ordered.map(t=>t.id));
  }
  assert.ok(reads<referenceReads*.5,`walking read ${reads} distances vs ${referenceReads} for a fresh sort`);
 }finally{layer.dispose();}
});

test('same-position cache still swaps visible imported geometry after decode and during a pan',async()=>{
 const layer=await makeCanopy([trunk('left',-18,'garden'),trunk('right',18,'garden')]);
 const part=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
 layer.imported.loadSource=async()=>new T.Group().add(part);
 const camera=new T.PerspectiveCamera(55,390/844,.1,2300);
 const viewer={x:0,z:0};
 try{
  camera.position.set(0,6,0);camera.lookAt(18,6,0);
  layer.update(0,viewer,false,false,camera);
  assert.equal(layer.group.userData.importedTrunks,0);
  await new Promise(resolve=>setImmediate(resolve));
  for(const [time,x] of [[.01,18],[.3,-18]]){
   camera.lookAt(x,6,0);layer.update(time,viewer,false,false,camera);
   assert.equal(layer.group.userData.importedTrunks,1);
   assert.equal(layer.imported.group.children[0].instanceMatrix.array[12],x);
   assert.equal(layer.batches.reduce((sum,b)=>sum+b.wood.count,0),1);
  }
 }finally{layer.dispose();part.geometry.dispose();part.material.dispose();}
});

test('imported tree buffers only mark active matrices dirty and skip empty passes',async()=>{
 const part=new T.Mesh(new T.BoxGeometry(),new T.MeshBasicMaterial());
 const layer=new imported.ImportedTreeLayer(async()=>new T.Group().add(part));
 try{
  layer.request();await new Promise(resolve=>setImmediate(resolve));
  assert.ok(layer.ready);
  const mesh=layer.group.children[0];
  layer.begin();
  assert.ok(layer.add(trunk('a',1,'garden')));
  layer.end();
  assert.equal(mesh.instanceMatrix.updateRanges.at(-1).count,16);
  const version=mesh.instanceMatrix.version;
  layer.begin();layer.end();
  assert.equal(mesh.count,0);assert.equal(mesh.instanceMatrix.version,version);
 }finally{layer.dispose();part.geometry.dispose();part.material.dispose();}
});

test('outbound tree threshold adds six metres, inbound shadow distances remain unchanged',()=>{
 for(const [shape,battery,at] of [['garden',false,65],['upright',true,36],['column',true,36],['umbrella',true,50]]){
  assert.equal(distant.distanceTreeMinDistance(shape,battery),at);
  assert.equal(distant.distanceTreeMinDistance(shape,battery,true),at);
  assert.equal(distant.distanceTreeMinDistance(shape,battery,false),at+6);
 }
});

test('actual MatureTreeLayer switches at most twice through eight threshold oscillations and still restores near shadow geometry',()=>{
 const {MatureTreeLayer}=load('MatureTreeLayer.ts',{
  './DistantBroadleafLayer':distant,'./treeLodPolicy.mjs':{},'./ImportedTreeLayer':{},'./loadCompactTree':{},
  '../tiranastreets/shared/urbanBounds.mjs':{},'../tirana-east/terrainCore.mjs':{},'../tirana-street-detail/roadDetailCore.mjs':{},
  './canopyRegistry.mjs':{},'./streetModels.mjs':{},'three/examples/jsm/utils/BufferGeometryUtils.js':{},
 });
 for(const [battery,threshold] of [[true,36],[false,65]]){
  const g=new T.Group(), tree={id:'t',x:0,y:0,z:0,height:12,crown:8,shape:'upright',seed:1,zone:'test'};
  const near=()=>[tree];
  const meshes=[0,1,2].map(lod=>({
   shape:'upright',lod,wood:new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3),
   leaves:new T.InstancedMesh(new T.BoxGeometry(),new T.MeshStandardMaterial(),3),
  }));
  const noImport={ready:false,begin(){},end(){}};
  const card={ready:true,mesh:{count:0},setSkyLight(){},request(){},begin(){this.mesh.count=0;},end(){},add(){this.mesh.count++;return true;}};
  const layer=Object.assign(Object.create(MatureTreeLayer.prototype),{
   group:g,dead:false,last:-Infinity,viewer:{x:Infinity,z:Infinity},batches:meshes,near,imported:noImport,mediumImported:noImport,mediumIds:new Set(),
   dummy:new T.Object3D(),color:new T.Color(),cameraProjection:new T.Matrix4(),cameraMatrix:new T.Matrix4(),projection:new T.Matrix4(),
   frustum:new T.Frustum(),treeBounds:new T.Sphere(),eye:new T.Vector3(),distanceLayers:[card],cullFarTrees:true,
  });
  const camera=new T.PerspectiveCamera(50,390/844,.1,2300);
  const run=([offset,expected],i)=>{
   const z=-(threshold+offset);
   camera.position.set(0,1.6,z);camera.lookAt(0,6,0);camera.updateMatrixWorld(true);
   layer.update(i*.25,{x:0,z},battery,true,camera);
   assert.equal(Boolean(card.mesh.count),expected);
   assert.equal(meshes.reduce((sum,m)=>sum+m.wood.count,0),Number(!expected));
  };
  [[-1,false],[1,false],[-1,false],[2,false],[-1,false],[6,true],[1,true],[3,true],[-1,false],[2,false]].forEach(run);
 }
});
