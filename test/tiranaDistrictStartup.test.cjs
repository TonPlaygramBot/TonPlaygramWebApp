const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const web=require('node:module').createRequire(path.resolve(__dirname,'../webapp/package.json')),ts=web('typescript'),T=web('three');
const root=path.resolve(__dirname,'../webapp/src/games');
function load(file,deps){
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:id=>{if(!(id in deps))throw Error('Missing fixture '+id);return deps[id];},performance,console});return module.exports;
}
class Finish{create(){return new T.MeshStandardMaterial();}apply(){}dispose(){}}
const terrain={buildingGround:()=>0,groundHeight:()=>0,urbanDistance:()=>0};
const appearance={sourceBuildingColour:()=>new T.Color(.7,.7,.7),windowRows:()=>[]};
let shell, wallWindows, facadeDeps, urbanDaylight;
const upper = load('tirana-neighbourhood/upperFacade.ts', {});
const drape=load('tirana-east/drapeGeometry.ts',{three:T,'./terrainCore.mjs':terrain});
let CellWorkQueue,roadCore,corridorMaterials,asphaltWear,pavementFinish;
test.before(async()=>{
 ({CellWorkQueue}=await import('../webapp/src/games/tirana-neighbourhood/cellWorkQueue.mjs'));
 roadCore=await import('../webapp/src/games/tirana-environment/roadSurfaceCore.mjs');
 pavementFinish=await import('../webapp/src/games/tirana-environment/pavementFinish.mjs');
 asphaltWear=await import('../webapp/src/games/tirana-environment/asphaltWear.mjs');
 corridorMaterials=await import('../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs');
 wallWindows=await import('../webapp/src/games/tirana-neighbourhood/wallWindows.mjs');
 urbanDaylight=await import('../webapp/src/games/tirana-environment/urbanDaylight.mjs');
 facadeDeps={
  './upperFacade':upper,
  './facadePhotomaterials':load('tirana-neighbourhood/facadePhotomaterials.ts',{three:T,'./upperFacade':upper,'./wallWindows.mjs':wallWindows}),
  './districtFacadeCharacter.mjs':await import('../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs'),
  './gorenjeBalconyParts.mjs':await import('../webapp/src/games/tirana-neighbourhood/gorenjeBalconyParts.mjs'),
  '../tirana-city-source/neighbourhoodProfiles.mjs':{OBSERVED_HEIGHTS:{}}
 };
 const kodra=await import('../webapp/src/games/tirana-neighbourhood/kodraPriftit.mjs');
 shell=load('tirana-neighbourhood/buildingShell.ts',{three:T,'../tirana-east/terrainCore.mjs':terrain,'./buildingAppearance':appearance,'../tirana-east/housingCore.mjs':{housingProfile:()=>null},'../tirana-city-source/housingRegistry.mjs':{AGED_HOUSING_IDS:new Set()},'./wallWindows.mjs':wallWindows,'./kodraPriftit.mjs':kodra,...facadeDeps});
});
// One actual generator step per frame makes cooperative progress observable.
const settings={CITY_RADIUS:{battery:2200,high:3200},CITY_CACHE:{battery:320,high:700},runCityWork:q=>q.run(1,1,()=>0)};
function buildings(rows){
 const {MappedBuildingCells}=load('tirana-neighbourhood/MappedBuildingCells.ts',{
  three:T,'../tiranastreets/renderSettings':settings,'../tirana-east/housingCore.mjs':{housingProfile:()=>null},
  '../tirana-east/terrainCore.mjs':terrain,'./cellWorkQueue.mjs':{CellWorkQueue},'./buildingShell':shell,'./buildingAppearance':appearance,'./wallWindows.mjs':wallWindows,...facadeDeps,
  '../tiranastreets/shared/rooftopSiteConfig.mjs':{DEDICATED_ACCESS_BUILDING_IDS:new Set(),ROOFTOP_HEIGHT_ESTIMATES:{}},
  '../tirana-environment/EnvironmentMaterials':{EnvironmentMaterials:Finish},'../tirana-environment/riverGeometry':{},
  'three/examples/jsm/utils/BufferGeometryUtils.js':{},'../tirana-city-source/sourceCore.mjs':{},'../tirana-city-source/housingRegistry.mjs':{AGED_HOUSING_IDS:new Set()}
 });
 return new MappedBuildingCells(rows,new T.MeshStandardMaterial(),new T.MeshStandardMaterial(),false,false);
}
function roads(rows){
 const {UrbanRoadCells}=load('tirana-neighbourhood/UrbanRoadCells.ts',{
  '../tirana-environment/pavementFinish.mjs':pavementFinish,
  '../tirana-environment/asphaltWear.mjs':asphaltWear,
  three:T,'../tirana-environment/urbanDaylight.mjs':urbanDaylight,'./streetCorridorMaterial.mjs':corridorMaterials,'../tiranastreets/renderSettings':settings,'../tirana-east/drapeGeometry':drape,'./cellWorkQueue.mjs':{CellWorkQueue},
  '../tirana-east/terrainCore.mjs':terrain,
  '../tirana-environment/EnvironmentMaterials':{EnvironmentMaterials:Finish},'../tiranastreets/shared/world.mjs':{WORLD:{roads:rows}},
  '../tirana-environment/riverGeometry':{},'../tirana-environment/roadSurfaceCore.mjs':roadCore,
  '../tirana-environment/roadSurfaceRegistry':{prepareRoadSurfaceIndex(){throw Error('Detailed road mask must not block initial coverage');}},
  'three/examples/jsm/utils/BufferGeometryUtils.js':{}
 });
 return new UrbanRoadCells(false);
}
function drain(layer,update){for(let i=0;i<10000;i++){update();if(layer.group.userData.ready)return;}assert.fail('District work did not finish');}
const roofAt=(layer,x,z)=>{layer.group.updateMatrixWorld(true);return new T.Raycaster(new T.Vector3(x,30,z),new T.Vector3(0,-1,0)).intersectObject(layer.group,true);};
test('constructor indexes distant buildings without triangulating; queued boundary blocks keep roofs and courtyards',()=>{
 const far={id:'far',p:[[8000,0],[8010,0],[8010,10],[8000,10]],get h(){throw Error('Distant height must not be evaluated');}};
 const near={id:'boundary',p:[[1990,-15],[2450,-15],[2450,15],[1990,15]],holes:[[[2100,-5],[2200,-5],[2200,5],[2100,5]]],h:12};
 const layer=buildings([near,far]);assert.equal(layer.group.children.length,0);assert.equal(layer.group.userData.ready,false);
 layer.update({x:0,z:0},true);assert.equal(layer.group.userData.pendingDistricts,1);assert.ok(roofAt(layer,2445,0).length,"a complete small boundary block appears on its first budgeted step");
 drain(layer,()=>layer.update({x:0,z:0},true));assert.equal(layer.group.userData.loadedDistricts,1);
 assert.ok(roofAt(layer,1995,0).length);assert.ok(roofAt(layer,2445,0).length,'whole block extends beyond 2 km');
 assert.equal(roofAt(layer,2150,0).length,0,'courtyard remains open');
 let disposed=0;layer.group.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
 layer.update({x:12000,z:0},true);assert.ok(disposed>0);assert.equal(layer.group.userData.cachedDistricts,0);
 drain(layer,()=>layer.update({x:0,z:0},true));assert.ok(roofAt(layer,2445,0).length);layer.dispose();
});
test('roads stream through 2 km with complete boundary surfaces and report progress',()=>{
 const layer=roads([{a:[1990,0],b:[2450,0],w:8},{a:[1990,20],b:[2450,20],w:3,walk:true},{a:[8000,0],b:[8010,0],w:8}]);
 assert.equal(layer.group.children.length,0);assert.equal(layer.group.userData.ready,false);
 layer.update(0,{x:0,z:0},true);assert.equal(layer.group.userData.pendingDistricts,1);assert.equal(layer.group.children.length,0);
 drain(layer,()=>layer.update(0,{x:0,z:0},true));assert.equal(layer.group.userData.loadedDistricts,1);
 assert.ok(roofAt(layer,1995,0).length);assert.ok(roofAt(layer,2445,0).length);assert.ok(roofAt(layer,2445,20).length,'complete walkway too');
 assert.equal(roofAt(layer,8005,0).length,0,'distant geometry was not generated');
 let disposed=0;layer.group.traverse(o=>o.geometry?.addEventListener('dispose',()=>disposed++));
 layer.update(1,{x:12000,z:0},true);assert.ok(disposed>0);assert.equal(layer.group.userData.cachedDistricts,0);layer.dispose();
});
test('nearby complete footprints render before the whole district, and teleport disposes partial coverage',()=>{
 const rows=Array.from({length:256},(_,i)=>({id:String(i),p:[[2000,i],[2010,i],[2010,i+.5],[2000,i+.5]],h:10})).reverse();
 const layer=buildings(rows),dispose=T.BufferGeometry.prototype.dispose;let released=0;
 T.BufferGeometry.prototype.dispose=function(){released++;return dispose.call(this);};
 try{
  for(let i=0;i<18;i++)layer.update({x:0,z:0},true);
  assert.ok(roofAt(layer,2005,.25).length,'nearest buildings are visible despite reversed source order');
  assert.equal(roofAt(layer,2005,255.25).length,0,'distant half is still streaming');
  assert.equal(layer.group.userData.ready,false);assert.equal(layer.group.userData.pendingDistricts,1);
  layer.update({x:12000,z:0},true);assert.ok(released>0,'staged mesh released');assert.equal(layer.group.userData.pendingDistricts,0);
  assert.equal(layer.group.children.length,0);
  drain(layer,()=>layer.update({x:0,z:0},true));
  assert.ok(roofAt(layer,2005,255.25).length,'re-entry completes the canceled district');
  const district=layer.group.children.find(child=>child.name.startsWith('Mapped block'));
  assert.equal(district.children.length,2,'same two batches and draw budget after settling');layer.dispose();
 }finally{T.BufferGeometry.prototype.dispose=dispose;}
});
test('closest street is paved before distant segments, with no extra settled mesh and no stale coverage on teleport',()=>{
 const rows=Array.from({length:300},(_,i)=>({a:[210+i,0],b:[210+i,24],w:6}));
 rows.push({a:[0,-10],b:[0,20],w:8});
 const layer=roads(rows);
 try{
  layer.update(0,{x:0,z:0},true);
  assert.ok(roofAt(layer,0,0).length,'near paint has a road underneath on the first work step');
  assert.equal(layer.group.userData.ready,false);
  assert.deepEqual([...roofAt(layer,0,0)[0].object.geometry.attributes.corridorMaterial.array].slice(0,6),[0,254,0,254,0,0]);
  let released=0;
  layer.group.traverse(o=>o.geometry?.addEventListener('dispose',()=>released++));
  layer.update(2,{x:12000,z:0},true);
  assert.equal(released,1);
  assert.equal(roofAt(layer,0,0).length,0);
  drain(layer,()=>layer.update(3,{x:0,z:0},true));
  const district=layer.group.children.find(g=>g.name.startsWith('Complete road'));
  assert.equal(district.children.length,2,'same two batches as 301 original roads');
  assert.ok(roofAt(layer,0,0).length && roofAt(layer,509,12).length);
 } finally {layer.dispose();}
});
test('asphalt packs its wear into the existing stream while concrete and pavement retain exact materials',()=>{
 const road={a:[0,-10],b:[0,20],w:6.2,name:'Rruga Todi Shkurti',tags:{surface:'asphalt',lanes:'2'}};
 const layer=roads([road,{...road,a:[10,-10],b:[10,20],name:'',tags:{surface:'concrete'}},
  {...road,a:[20,-10],b:[20,20],walk:true}]);
 try{
  drain(layer,()=>layer.update(0,{x:0,z:0},true));
  const style=x=>roofAt(layer,x,0)[0].object.geometry.attributes.corridorMaterial;
  assert.equal(style(0).itemSize,2);
  assert.equal(style(0).getX(0),8+32*2);
  assert.equal(style(10).getX(6),19);
  assert.equal(style(20).getX(0),8);
  assert.equal(roofAt(layer,0,0)[0].object.parent.children.length,2,'one road mesh and one existing walkway mesh');
 }finally{layer.dispose();}
});
