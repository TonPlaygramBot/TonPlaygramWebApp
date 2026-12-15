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
const appearance={resolveExterior:b=>b,sourceBuildingColour:()=>new T.Color(.7,.7,.7),windowRows:()=>[]};
let shell, wallWindows, facadeDeps, urbanDaylight;
const upper = load('tirana-neighbourhood/upperFacade.ts', {});
const mineral=load('tirana-neighbourhood/mineralFinish.ts',{three:T});
const drape=load('tirana-east/drapeGeometry.ts',{three:T,'./terrainCore.mjs':terrain});
const streetSampling=load('tirana-neighbourhood/streetSampling.ts',{three:T});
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
  './mineralFinish':mineral,
  './partyWalls.mjs':await import('../webapp/src/games/tirana-neighbourhood/partyWalls.mjs'),
  '../tirana-environment/buildingSurfaceUV.mjs':await import('../webapp/src/games/tirana-environment/buildingSurfaceUV.mjs'),
  '../tirana-city-source/reviewedBuildingHeights.mjs':await import('../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs'),
  './siteFormwork':load('tirana-neighbourhood/siteFormwork.ts',{three:T,'../tirana-city-source/sourceCore.mjs':{}}),
  './upperFacade':upper,
  // These synthetic shells have no tags and no window rows. Keep the
  // release/streaming fixture independent from the full map registries.
  './lowRiseFacade':{lowRiseFinish:()=>0},
  './upperWallFinish':{upperWallEligible:()=>false,UPPER_WALL:16},
  './facadePhotomaterials':load('tirana-neighbourhood/facadePhotomaterials.ts',{
   './mineralFinish':mineral,
   three:T,'./upperFacade':upper,'./wallWindows.mjs':wallWindows,
   './upperWallRelief':load('tirana-neighbourhood/upperWallRelief.ts',{}),
   './lowRiseRelief':load('tirana-neighbourhood/lowRiseRelief.ts',{})
  }),
  './districtFacadeCharacter.mjs':await import('../webapp/src/games/tirana-neighbourhood/districtFacadeCharacter.mjs'),
  './reviewedFrontage.mjs':await import('../webapp/src/games/tirana-neighbourhood/reviewedFrontage.mjs'),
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
 const layout={'../tiranastreets/shared/streetLayout.mjs':{SIDEWALK_HEIGHT:.23}};
 const {UrbanRoadCells}=load('tirana-neighbourhood/UrbanRoadCells.ts',{
  ...layout,'../tirana-street-detail/sharedRoadDetails.mjs':{STREET_DETAILS:{decals:[]}},
  './sidewalkLevels':load('tirana-neighbourhood/sidewalkLevels.ts',{three:T,...layout}),
  './streetSampling':streetSampling,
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
  // The strip is indexed now. Verify both edge bytes and the interpolated centre.
  const {position,corridorMaterial}=roofAt(layer,0,0)[0].object.geometry.attributes;
  assert.ok(position.count>6);
  for(let i=0;i<position.count;i++){
   assert.equal(corridorMaterial.getX(i),0);
   assert.equal(corridorMaterial.getY(i),Math.round(127-position.getX(i)*127/4));
  }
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
  const style=x=>{
    const hit=roofAt(layer,x,0)[0],material=hit.object.geometry.attributes.corridorMaterial;
    assert.equal(material.itemSize,2);
    return [hit.face.a,hit.face.b,hit.face.c].map(i=>material.getX(i));
  };
  assert.deepEqual(style(0),[72,72,72]); // Todi Shkurti (8) with two bands
  assert.deepEqual(style(10),[19,19,19]);
  assert.deepEqual(style(20),[8,8,8]);
  assert.equal(roofAt(layer,0,0)[0].object.parent.children.length,2,'one road mesh and one existing walkway mesh');
 }finally{layer.dispose();}
});

test('the city uses the race asphalt finish and a shared curb course with no extra samplers',()=>{
 const layer=roads([]);
 const shader=material=>{
   const program={...T.ShaderLib.standard,uniforms:{}};
   material.onBeforeCompile(program);
   assert.deepEqual(Object.keys(program.uniforms),['urbanWear']);
   assert.ok(!program.fragmentShader.includes('undefined'));
   return program.fragmentShader;
 };
 try{
  const street=shader(layer.asphalt),walk=shader(layer.pavement);
  assert.ok(street.includes(asphaltWear.ASPHALT_WEAR_GLSL));
  assert.ok(street.includes(asphaltWear.ASPHALT_ROUGHNESS_GLSL));
  assert.ok(!walk.includes(asphaltWear.ASPHALT_ROUGHNESS_GLSL));
  assert.ok(walk.includes(pavementFinish.PAVEMENT_FINISH_GLSL));
  assert.equal(walk.match(/tiranaCurbHue\(along\)/g).length,2,'both the top and the face use the same stone');
  for(const source of [asphaltWear.ASPHALT_WEAR_GLSL,asphaltWear.ASPHALT_ROUGHNESS_GLSL,pavementFinish.PAVEMENT_FINISH_GLSL]){
    assert.doesNotMatch(source,/sampler|texture(?:2D)?\s*\(/);
  }
 }finally{layer.dispose();}
});

function sampledArea(geometry,repeat,y){
 const {position:p,normal,uv}=geometry.attributes;
 const count=geometry.index?.count??p.count;
 const at=i=>geometry.index?geometry.index.getX(i):i;
 let area=0;
 for(let i=0;i<count;i+=3){
  const a=at(i),b=at(i+1),c=at(i+2);
  const twice=(p.getZ(b)-p.getZ(a))*(p.getX(c)-p.getX(a))-(p.getX(b)-p.getX(a))*(p.getZ(c)-p.getZ(a));
  assert.ok(twice>0,'no folded or empty faces');
  area+=twice/2;
  for(const [u,v] of [[a,b],[b,c],[c,a]]){
   assert.ok(Math.hypot(p.getX(u)-p.getX(v),p.getZ(u)-p.getZ(v))<=8.001,'edge spacing in metres');
   assert.equal(p.getY(u),Math.fround(y));
   assert.equal(normal.getY(u),1);
   assert.ok(Math.abs(uv.getX(u)*repeat-p.getX(u))<.0002);
   assert.ok(Math.abs(uv.getY(u)*repeat-p.getZ(u))<.0002);
  }
 }
 return area;
}

test('urban strips sample long roads, bent ends, bridges and paths without moving their footprint',()=>{
 const rows=[
  {a:[-390,-300],b:[0,0],w:8,highway:'residential',way:7,nodeB:3},
  {a:[0,0],b:[65,80],w:8,highway:'residential',way:7,nodeA:3},
  {a:[395,147],b:[-222,204],w:3,walk:true},
  {a:[422,475],b:[372,611],w:14,bridge:true}
 ];
 const caps=roadCore.roadBendCaps(rows);
 assert.ok(caps.has(rows[0]));
 for(const row of rows){
  const ring=roadCore.roadRing(row,row.w,.06,caps);
  const expected=Math.abs(ring.reduce((area,[x,z],i)=>{
   const [u,v]=ring[(i+1)%ring.length];return area+x*v-u*z;
  },0))/2;
  const y=row.bridge?.16:row.walk?.071:.09;
  const layer=roads([row]);
  layer.bends=caps;
  try{
   drain(layer,()=>layer.update(0,{x:0,z:0},true));
   const mesh=layer.group.children.find(child=>child.name.startsWith('Complete road')).children[0];
   const geo=mesh.geometry;
   assert.ok(geo.index.array instanceof Uint16Array);
   assert.ok(geo.index.count<=256*6);
   assert.ok(geo.attributes.position.count<geo.index.count);
   const area=sampledArea(geo,row.walk?3:urbanDaylight.URBAN_ASPHALT.repeatMetres,y);
   assert.ok(Math.abs(area-expected)<.02,'same area including original bend cap');
   assert.equal(geo.attributes.corridorMaterial.count,geo.attributes.position.count);
  }finally{layer.dispose();}
 }
});

test('paving subdivision preserves clipped holes, upward winding and metre UVs for the kerb shader',()=>{
 const shape=new T.Shape([[-32,-2],[-32,3],[42,3],[42,-2]].map(v=>new T.Vector2(...v)));
 shape.holes.push(new T.Path([[-1,-1],[2,-1],[2,1],[-1,1]].map(v=>new T.Vector2(...v))));
 const source=new T.ShapeGeometry(shape).rotateX(-Math.PI/2).translate(0,.075,0);
 const geo=source.toNonIndexed(),layer={group:new T.Mesh(geo,new T.MeshBasicMaterial())};
 try{
  streetSampling.samplePaving(geo,3);
  assert.ok(Math.abs(sampledArea(geo,3,.075)-(74*5-6))<.001);
  assert.equal(roofAt(layer,0,0).length,0);
  assert.ok(roofAt(layer,8,0).length>0);
 }finally{source.dispose();geo.dispose();layer.group.material.dispose();}
});

test('a dense boulevard has asphalt on frame one and releases its opening batch on cancellation or replacement',()=>{
 const rows=Array.from({length:1300},(_,i)=>({a:[306+i%300,430],b:[306+i%300,455],w:5}));
 rows.push({a:[89,464],b:[89,539],w:10});
 const layer=roads(rows),eye={x:87,z:491};
 try {
  layer.update(0,eye,true);
  const hit=roofAt(layer,89,500)[0];
  assert.ok(hit,'road under the Piramida camera is present before the partition yields');
  assert.ok(Math.abs(hit.point.y-.08)<.00001);
  assert.equal(layer.group.userData.loadedDistricts,0);
  let disposed=0;
  hit.object.geometry.addEventListener('dispose',()=>disposed++);
  layer.update(1,{x:14000,z:14000},true);
  assert.equal(disposed,1);
  assert.equal(roofAt(layer,89,500).length,0);
  layer.update(2,eye,true);
  const preview=roofAt(layer,89,500)[0].object;
  preview.geometry.addEventListener('dispose',()=>disposed++);
  drain(layer,()=>layer.update(2,eye,true));
  assert.equal(disposed,2);
  assert.equal(preview.parent,null);
  assert.equal(layer.group.children.find(g=>g.name.startsWith('Complete road')).children.length,6);
  assert.ok(roofAt(layer,89,500).length);
 }finally{layer.dispose();}
});

test('first-frame asphalt follows a changed viewpoint even when other layers use the whole work budget',()=>{
 const rows=Array.from({length:700},(_,i)=>({a:[350,300+i*.5],b:[355,300+i*.5],w:5}));
 rows.push({a:[89,464],b:[89,539],w:10},{a:[55,58],b:[55,122],w:7});
 const layer=roads(rows), run=settings.runCityWork;
 try{
  // Begin an old district job before moving from the lobby to the street.
  layer.update(0,{x:55,z:72},true);
  const old=roofAt(layer,55,72)[0].object;
  let released=0;
  old.geometry.addEventListener('dispose',()=>released++);
  settings.runCityWork=()=>{};
  const eye={x:87,z:491};
  layer.update(0,eye,true);
  assert.equal(released,1);
  assert.equal(roofAt(layer,55,72).length,0);
  const arrival=roofAt(layer,89,500)[0].object;
  assert.equal(arrival.name,'Opening road surface');
  arrival.geometry.addEventListener('dispose',()=>released++);
  layer.update(0,eye,true);
  assert.equal(roofAt(layer,89,500)[0].object,arrival);
  assert.equal(layer.group.userData.loadedDistricts,0);
  settings.runCityWork=run;
  drain(layer,()=>layer.update(0,eye,true));
  assert.equal(released,2);
  assert.equal(layer.group.getObjectByName('Opening road surface'),undefined);
  assert.ok(Math.abs(roofAt(layer,89,500)[0].point.y-.09)<.00001);
 }finally{settings.runCityWork=run;layer.dispose();}
});
