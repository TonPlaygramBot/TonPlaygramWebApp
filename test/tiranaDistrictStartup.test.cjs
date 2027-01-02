const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const web=require('node:module').createRequire(path.resolve(__dirname,'../webapp/package.json')),ts=web('typescript'),T=web('three');
const root=path.resolve(__dirname,'../webapp/src/games');
const compiled=new Map();
function load(file,deps){
 const module={exports:{}};
 if(!compiled.has(file))compiled.set(file,ts.transpileModule(fs.readFileSync(path.join(root,file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText);
 vm.runInNewContext(compiled.get(file),{module,exports:module.exports,require:id=>{if(!(id in deps))throw Error('Missing fixture '+id);return deps[id];},performance,console});return module.exports;
}
class Finish{create(){return new T.MeshStandardMaterial();}apply(){}dispose(){}}
const terrain={buildingGround:()=>0,groundHeight:()=>0,urbanDistance:()=>0};
const appearance={allRoof:()=>false,taggedRoofColour:()=>undefined,ordinaryRoofTint:()=>undefined,resolveExterior:b=>b,sourceBuildingColour:()=>new T.Color(.7,.7,.7),windowRows:()=>[],splitRestaurant:()=>null};
let shell, wallWindows, facadeDeps, urbanDaylight;
const sky=load('tirana-neighbourhood/streetSky.ts',{});
const civic=load('tirana-city-source/CivicExteriorSites.ts',{});
const upper = load('tirana-neighbourhood/upperFacade.ts', {three:T,'./streetSky':sky});
const ringGlass=load('tirana-city-source/RingCurtainGlass.ts',{});
const drape=load('tirana-east/drapeGeometry.ts',{three:T,'./terrainCore.mjs':terrain});
const streetSampling=load('tirana-neighbourhood/streetSampling.ts',{three:T});
let fixture,CellWorkQueue,roadCore,corridorMaterials,asphaltWear,pavementFinish;
test.before(async()=>{
 ({CellWorkQueue}=await import('../webapp/src/games/tirana-neighbourhood/cellWorkQueue.mjs'));
 roadCore=await import('../webapp/src/games/tirana-environment/roadSurfaceCore.mjs');
 pavementFinish=await import('../webapp/src/games/tirana-environment/pavementFinish.mjs');
 asphaltWear=await import('../webapp/src/games/tirana-environment/asphaltWear.mjs');
 corridorMaterials=await import('../webapp/src/games/tirana-neighbourhood/streetCorridorMaterial.mjs');
 wallWindows=await import('../webapp/src/games/tirana-neighbourhood/wallWindows.mjs');
 urbanDaylight=await import('../webapp/src/games/tirana-environment/urbanDaylight.mjs');
 const heights=await import('../webapp/src/games/tirana-city-source/reviewedBuildingHeights.mjs');
 fixture=await require('./tiranaRoadFixture.cjs')(load,T,roadCore,terrain.groundHeight);
 const plain={plainCivilianWall:()=>false};
 facadeDeps={
  './durresRetailFinish':fixture.dependencies['./durresRetailFinish'],
  './plainCivilianWall.mjs':plain,
  '../tirana-city-source/CivicExteriorSites':civic,
  './narrowFacadeBay':load('tirana-neighbourhood/narrowFacadeBay.ts',{
   '../tirana-city-source/CivicExteriorSites':civic,
   '../tirana-east/housingCore.mjs':{housingProfile:()=>null},
   './plainCivilianWall.mjs':plain,'./wallWindows.mjs':wallWindows,
   './mappedApartmentWindowRows.mjs':{mappedApartmentWindowRows:()=>undefined}
  }),
  './selimGable':load('tirana-neighbourhood/selimGable.ts',{three:T,'../tirana-city-source/reviewedBuildingHeights.mjs':heights}),
  '../tirana-city-source/RingCurtainGlass':ringGlass,
  './streetTrimFinish':load('tirana-neighbourhood/streetTrimFinish.ts',{}),
  './partyWalls.mjs':await import('../webapp/src/games/tirana-neighbourhood/partyWalls.mjs'),
  '../tirana-environment/buildingSurfaceUV.mjs':await import('../webapp/src/games/tirana-environment/buildingSurfaceUV.mjs'),
  '../tirana-city-source/reviewedBuildingHeights.mjs':heights,
  './siteFormwork':load('tirana-neighbourhood/siteFormwork.ts',{three:T,'../tirana-city-source/sourceCore.mjs':{}}),
  './upperFacade':upper,
  // These synthetic shells have no tags and no window rows. Keep the
  // release/streaming fixture independent from the full map registries.
  './lowRiseFacade':{lowRiseFinish:()=>0,lowRiseFront:()=>undefined},
  './upperWallFinish':{upperWallEligible:()=>false,UPPER_WALL:16},
  './facadePhotomaterials':load('tirana-neighbourhood/facadePhotomaterials.ts',{
   './streetSky':sky,'../tirana-city-source/CivicExteriorSites':civic,
   './optionalStartupPair':load('tirana-neighbourhood/optionalStartupPair.ts',{}),
   '../tirana-city-source/RingCurtainGlass':ringGlass,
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
  ...fixture.dependencies,'../tirana-environment/squarePavingContact':{},
  './ministryApproaches':load('tirana-neighbourhood/ministryApproaches.ts',{}),
  ...layout,'../tirana-street-detail/sharedRoadDetails.mjs':{streetDetailsFor:()=>({decals:[]})},
  './sidewalkLevels':load('tirana-neighbourhood/sidewalkLevels.ts',{three:T,...layout}),
  './streetSampling':streetSampling,
  '../tirana-environment/pavementFinish.mjs':pavementFinish,
  '../tirana-environment/asphaltWear.mjs':asphaltWear,
  three:T,'../tirana-environment/urbanDaylight.mjs':urbanDaylight,'./streetCorridorMaterial.mjs':corridorMaterials,'../tiranastreets/renderSettings':settings,'../tirana-east/drapeGeometry':drape,'./cellWorkQueue.mjs':{CellWorkQueue},
  '../tirana-east/terrainCore.mjs':terrain,
  '../tirana-environment/EnvironmentMaterials':{EnvironmentMaterials:Finish},'../tiranastreets/shared/world.mjs':{WORLD:{roads:rows}},
  '../tirana-environment/riverGeometry':{},'../tirana-environment/roadSurfaceCore.mjs':roadCore,
  '../tirana-environment/roadSurfaceRegistry':{groundFootprints:fixture.groundFootprints,prepareRoadSurfaceIndex(){throw Error('Detailed road mask must not block initial coverage');}},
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

test('streamed roads and pavements have independent relief and reuse the standard material texture budget',()=>{
 const layer=roads([]);
 const program=material=>{
  const shader={...T.ShaderLib.standard,uniforms:{}};
  material.onBeforeCompile(shader);
  assert.deepEqual(Object.keys(shader.uniforms),['urbanWear']);
  return shader.fragmentShader;
 };
 try{
  const road=program(layer.asphalt),path=program(layer.pavement);
  assert.notEqual(layer.asphalt.customProgramCacheKey(),layer.pavement.customProgramCacheKey());
  assert.doesNotMatch(path,/asphaltTilt|vStreetBands/);
  assert.doesNotMatch(road,/jointTilt|vPaving/);
  assert.match(path,/pavementTilt\+=jointTilt\*vec2\(1\.,orientation\)/);
  assert.match(path,/normal=normalize\(normal\+tbn\*vec3\(pavementTilt,0\.\)\)/);
  assert.match(road,/tiranaAsphaltWear\(vUrbanSurface,.*vStreetBands,asphaltTilt\)/);
  assert.match(road,/normalScale \+ asphaltTilt/);
  // Both object-space and tangent-space branches stay selectable.
  // Preprocessing will retain only one normal tap in either case.
  assert.equal((road.match(/texture2D\s*\(/g)??[]).length,
   ['map_fragment','normal_fragment_maps','roughnessmap_fragment'].reduce(
    (n,name)=>n+(T.ShaderChunk[name].match(/texture2D\s*\(/g)??[]).length,0));
 }finally{layer.dispose();}
});

function sampledArea(geometry,repeat,y,maxEdge=8){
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
   assert.ok(Math.hypot(p.getX(u)-p.getX(v),p.getZ(u)-p.getZ(v))<=maxEdge+.001,'edge spacing in metres');
   assert.equal(p.getY(u),Math.fround(y));
   assert.equal(normal.getY(u),1);
   assert.ok(Math.abs(uv.getX(u)*repeat-p.getX(u))<.0002);
   assert.ok(Math.abs(uv.getY(u)*repeat-p.getZ(u))<.0002);
  }
 }
 return area;
}

test('skewed strips take the shorter diagonal without adding rows on either turn',()=>{
 for(const shift of [-2,2]){
  const batch={positions:[],indices:[],styles:[]};
  const ring=[[0,2.5],[12,2.5],[12+shift,-2.5],[shift,-2.5]];
  streetSampling.appendStreetStrip(batch,ring,5,.09,0);
  assert.equal(batch.indices.length,12);
  const p=batch.positions;
  for(let i=0;i<batch.indices.length;i++){
   const a=3*batch.indices[i],b=3*batch.indices[i%3===2?i-2:i+1];
   assert.ok(Math.hypot(p[a]-p[b],p[a+2]-p[b+2])<=streetSampling.STREET_EDGE);
  }
 }
});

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
   // UrbanRoadCells gives the base walk strip 30 m before adaptive
   // relief subdivision. The flat fixture needs no terrain cuts. Verify
   // its exact topology as well as keeping the 8 m bound everywhere else.
   const baseWalk=row.walk&&y===.071;
   if(baseWalk){
    const coarse={positions:[],indices:[],styles:[]};
    streetSampling.appendStreetStrip(coarse,ring,row.w,y,0,undefined,30);
    assert.deepEqual(geo.attributes.position.array,new Float32Array(coarse.positions));
    assert.deepEqual(geo.index.array,new Uint16Array(coarse.indices));
   }
   const area=sampledArea(geo,row.walk?3:urbanDaylight.URBAN_ASPHALT.repeatMetres,y,baseWalk?30:8);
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

test('shared asphalt has one top at a narrow side street in either district order',()=>{
 const road=(a,b,nodeA,nodeB,w,way,surface)=>({a,b,w,nodeA,nodeB,way,highway:'residential',tags:{surface}});
 const left=road([3,20],[20,20],1,2,7,'major','asphalt');
 const right=road([20,20],[44,20],2,3,7,'major','asphalt');
 const side=road([20,20],[22,34],2,4,4,'minor','concrete');
 for(const rows of [[left,right,side],[side,left,right]]){
  const layer=roads(rows),d=layer.districts[0];
  try{
   layer.selectedDistricts.add(d);
   for(const _ of layer.buildDistrict(d)){}
   for(const [x,z] of [[20.5,21.85],[20.33,23.45],[20.33,23.55],[21.02,27.24]]){
    const hits=roofAt(layer,x,z);
    assert.equal(hits.length,1,'no second top or hole at '+x+','+z);
    const styles=hits[0].object.geometry.attributes.corridorMaterial;
    assert.equal(styles.getX(hits[0].face.a)%32,z<23.5?23:19);
   }
  }finally{layer.dispose();}
 }
});

test('Ibrahim Dervishi side street retains a watertight midpoint after Float32 upload',()=>{
 // Mapped ways 459473467 and 1290354623. The cap extends nearly to the
 // midpoint of the branch where two neighbouring triangles share a seam.
 const turn=[-1446.32,1012.21],end=[-1437.33,1010.74];
 const main={w:6.2,highway:'residential',way:'459473467'};
 const layer=roads([
  {...main,a:[-1450.28,987.69],b:turn,nodeA:1,nodeB:2},
  {...main,a:turn,b:[-1442.42,1036.3],nodeA:2,nodeB:3},
  {a:turn,b:end,nodeA:2,nodeB:4,way:'1290354623',w:4,highway:'service'}
 ]);
 try{
  const d=layer.districts[0];layer.selectedDistricts.add(d);
  for(const _ of layer.buildDistrict(d)){}
  const x=(turn[0]+end[0])/2,z=(turn[1]+end[1])/2;
  for(const dx of [-.0001,-.00001,0,.00001,.0001]){
   assert.equal(roofAt(layer,x+dx,z).length,1,'exactly one face at offset '+dx);
  }
 }finally{layer.dispose();}
});

test('junction trim conserves the projected road union across mapped districts',async t=>{
 const {WORLD}=await import('../webapp/src/games/tiranastreets/shared/world.mjs');
 const {urbanDistance}=await import('../webapp/src/games/tirana-east/terrainCore.mjs');
 const {roadRing,signedArea,subtractConvex,staticRoadBends,junctionCutSteps,cutJunctionStrip}=roadCore;
 const bends=staticRoadBends(WORLD.roads),districts=new Map();
 for(const road of WORLD.roads){
  const {a,b}=road,key=Math.floor((a[0]+b[0])/1920)+':'+Math.floor((a[1]+b[1])/1920);
  if(!districts.has(key))districts.set(key,[]);
  districts.get(key).push(road);
 }
 function outside(p,masks){
  let parts=[p];
  for(const mask of masks)parts=parts.flatMap(part=>subtractConvex(part,mask));
  return parts.reduce((sum,p)=>sum+Math.abs(signedArea(p)),0);
 }
 let affected=0,joined=0,removed=0,residual=0,collapsedArea=0,triangles=0,vertices=0;
 const flat=([x,z])=>urbanDistance(x,z)===0;
 for(const rows of districts.values()){
  const gen=junctionCutSteps(rows,bends,flat);
  let step=gen.next();while(!step.done)step=gen.next();
  if(step.value.size)affected++;
  for(const [r,masks] of step.value){
   const ring=roadRing(r,r.w,.06,bends);
   if(!ring.every(flat))continue;
   const expected=outside(ring,masks);
   removed+=Math.abs(signedArea(ring))-expected;
   const batch={positions:[],indices:[],styles:[]};
   const style=corridorMaterials.streetSurfaceStyle(r);
   const projection=corridorMaterials.streetProjection(r,style);
   streetSampling.appendStreetStrip(batch,ring,r.w,.09,style,projection);
   cutJunctionStrip(batch,0,masks,.09,style,projection);
   assert.equal(batch.styles.length/2,batch.positions.length/3);
   let area=0;
   for(let i=0;i<batch.indices.length;i+=3){
    const tri=batch.indices.slice(i,i+3).map(j=>[batch.positions[j*3],batch.positions[j*3+2]]);
    const a=-signedArea(tri);
    assert.ok(a>=-1e-7,r.id);
    area+=a;residual+=Math.abs(a-outside(tri,masks));
   }
   assert.ok(Math.abs(area-expected)<1e-5,r.id);
   streetSampling.compactStreetIndices(batch,0);
   triangles+=batch.indices.length/3;
   vertices+=batch.positions.length/3;
   let uploaded=0;
   for(let i=0;i<batch.indices.length;i+=3){
    const p=batch.indices.slice(i,i+3).map(j=>[batch.positions[j*3],batch.positions[j*3+2]]);
    assert.ok(signedArea(p.map(v=>v.map(Math.fround)))<0,'float32 face '+r.id);
    uploaded-=signedArea(p);
   }
   collapsedArea+=Math.abs(uploaded-area);
   joined++;
  }
 }
 t.diagnostic(JSON.stringify({districts:districts.size,affected,joined,removed,residual,collapsedArea,triangles,vertices}));
 assert.ok(affected>74&&joined>7200&&removed>105000);
 assert.ok(residual<.0001);
 assert.ok(collapsedArea<.01,'only fragments invisible on upload may be dropped');
});

test('junctions keep independently streamed, unverified and elevated road strips intact',()=>{
 const left={a:[-17,0],b:[0,0],w:7,way:1,nodeA:1,nodeB:2};
 const right={a:[0,0],b:[19,0],w:7,way:1,nodeA:2,nodeB:3};
 const branch={a:[0,0],b:[0,13],w:4,way:2,nodeA:2,nodeB:4};
 const cuts=(rows,flat=()=>true)=>{
  const gen=roadCore.junctionCutSteps(rows,roadCore.roadBendCaps(rows),flat);
  let out=gen.next();while(!out.done)out=gen.next();
  return out.value;
 };
 const rows=[left,right,branch],snapshot=structuredClone(rows);
 assert.equal(cuts(rows).get(branch).length,2);
 assert.equal(cuts(rows,([x])=>x>=-12).size,0,'through road leaves the terrain plane');
 assert.equal(cuts([left,branch]).size,0,'other half of junction still unloaded');
 assert.equal(cuts([left,{...right,way:3},branch]).size,0,'unrelated through roads');
 for(const patch of [{nodeA:null},{nodeA:5},{w:7},{a:[0,.05]},{walk:true},{layer:1},
  {tunnel:true},{bridge:true},{cycle:true},{tags:{covered:'yes'}},{b:[10,1]}]){
  assert.equal(cuts([left,right,{...branch,...patch}]).size,0,JSON.stringify(patch));
 }
 assert.deepEqual(rows,snapshot);
});

test('an equal-width T follows the mapped through way, including a bend and reversed source direction',()=>{
 const street=(a,b,nodeA,nodeB,way,surface)=>({a,b,nodeA,nodeB,w:6,way,highway:'residential',tags:{surface}});
 const left=street([4,20],[20,20],1,2,1,'asphalt');
 const right=street([20,20],[40,22],2,3,1,'asphalt');
 const side=street([20,20],[20,37],2,4,2,'concrete');
 const rows=[left,right,side];
 const reverse=r=>({...r,nodeA:r.nodeB,nodeB:r.nodeA,a:r.b,b:r.a});
 for(const records of [rows,rows.toReversed().map(reverse)]){
  const layer=roads(records),d=layer.districts[0];
  try{
   layer.selectedDistricts.add(d);
   for(const _ of layer.buildDistrict(d)){}
   for(const [x,z,style] of [[18.54,22.95,23],[18.54,23.05,19],[21.33,23.09,23],[21.33,23.24,19]]){
    const hits=roofAt(layer,x,z);
    assert.equal(hits.length,1,'one material at '+[x,z]);
    const hit=hits[0],data=hit.object.geometry.attributes.corridorMaterial;
    assert.equal(data.getX(hit.face.a)%32,style);
   }
  }finally{layer.dispose();}
 }
});

test('equal-width end cuts require shared caps and avoid a second claim on a short through arm',()=>{
 const street=(a,b,nodeA,nodeB,way)=>({a,b,nodeA,nodeB,w:6,way,highway:'residential'});
 const a=street([-20,0],[0,0],1,2,1),b=street([0,0],[20,0],2,3,1);
 const link=street([0,0],[0,4],2,4,2),extension=street([0,4],[0,18],4,5,2);
 const other=street([0,4],[19,4],4,6,3);
 const cuts=(rows,bends=roadCore.roadBendCaps(rows))=>{
  const gen=roadCore.junctionCutSteps(rows,bends,()=>true);
  let step=gen.next();while(!step.done)step=gen.next();
  return step.value;
 };
 assert.ok(cuts([a,b,link]).has(link));
 assert.equal(cuts([a,b,link],new WeakMap()).size,0);
 assert.equal(cuts([a,{...b,way:7},link]).size,0);
 assert.equal(cuts([a,b,link,street([0,-10],[0,0],7,2,9)]).size,0);
 const both=cuts([a,b,link,extension,other]);
 assert.ok(both.has(other));assert.ok(!both.has(link));
 const twoEnded=cuts([a,b,link,street([-20,4],[0,4],8,4,3),other]);
 assert.equal(twoEnded.get(link).length,4);
});

test('upload precision only removes invisible junction fragments from the appended strip',()=>{
 const positions=[0,0,0, 0,0,1, 1,0,1, 5000,0,0, 5000,0,1, 5000.000001,0,1];
 const batch={positions,indices:[0,1,2,3,4,5,5,4,3,0,1,2],styles:[]};
 streetSampling.compactStreetIndices(batch,3);
 assert.deepEqual(batch.indices,[0,1,2,0,1,2]);
});

test('a collapsed clipping triangle cannot remove an exterior kerb at a junction',()=>{
 const {CurbBatch,CrossingSlopes}=load('tirana-neighbourhood/sidewalkLevels.ts',{
  three:T,'../tiranastreets/shared/streetLayout.mjs':{SIDEWALK_HEIGHT:.23}
 });
 const a=[0,.23,3.02],b=[0,.23,4.9],c=[2,.23,3.02];
 // At Pjetër Budi / Sejdi Avdia a C-C-A remnant followed the true
 // A-B-C top, cancelling the kerb from C to A. Exercise both exact and
 // grid-rounded duplicates, and either order of the two triangles.
 for(const d of [c,[2.00001,.23,3.02]])for(const first of [true,false]){
  const main=[a,b,c],sliver=[c,d,a],points=first?main.concat(sliver):sliver.concat(main);
  const top=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  const batch=new CurbBatch([-10,-10,10,10],3,new CrossingSlopes([],[]));
  batch.add(top,6,{x:0,z:1/3,bias:0});
  const gen=batch.geometry();let result=gen.next();while(!result.done)result=gen.next();
  const wall=new T.Mesh(result.value,new T.MeshBasicMaterial());
  try{
   const hits=new T.Raycaster(new T.Vector3(.75,.14,0),new T.Vector3(0,0,1)).intersectObject(wall);
   assert.equal(hits.length,1);
   assert.ok(Math.abs(hits[0].point.z-3)<.0001);
  }finally{wall.geometry.dispose();wall.material.dispose();top.dispose();}
 }
});

test('one slice per side of an intersection publishes actual roofs before distant blocks',()=>{
 const viewer={x:960,z:960};
 const rows=[];
 for(const sx of [-1,1])for(const sz of [-1,1])for(let i=0;i<130;i++){
  const x=960+sx*(8+12*(i%12)),z=960+sz*(8+12*Math.floor(i/12));
  rows.push({id:String(rows.length),p:[[x-3,z-3],[x+3,z-3],[x+3,z+3],[x-3,z+3]],h:9});
 }
 const layer=buildings(rows.toReversed()),step=()=>layer.update(viewer,true);
 const districts=()=>layer.group.children.filter(child=>child.name.startsWith('Mapped block'));
 const count=()=>rows.filter(b=>layer.hasWall(b.id)).length;
 let released=0;
 try{
  for(let i=1;i<=4;i++){step();assert.equal(count(),i*8,'one generator per slice');}
  for(const x of [952,968])for(const z of [952,968])assert.equal(roofAt(layer,x,z).length>0,true);
  const partial=districts().map(d=>d.children[0]);
  assert.equal(partial.length,4);
  for(const mesh of partial)mesh.geometry.addEventListener('dispose',()=>released++);
  drain(layer,step);
  assert.equal(released,4);
  assert.equal(count(),rows.length);
  for(const d of districts()){
   assert.equal(d.children.length,2,'same draw count for 130 buildings');
   assert.ok(partial.includes(d.children[0]),'first mesh reused');
  }
  layer.update({x:9000,z:9000},true);
  assert.equal(count(),0);
  step();assert.equal(count(),8);
  districts()[0].children[0].geometry.addEventListener('dispose',()=>released++);
  layer.update({x:-9000,z:-9000},true);
  assert.equal(count(),0);
  assert.equal(released,5,'cancelled first slice released');
 }finally{layer.dispose();}
});

test('district first slices share the time limit and cancel stale work',()=>{
 const seen=[],closed=[];
 function* work(id){
  try{for(let i=0;i<4;i++){seen.push(id+i);yield;}}
  finally{closed.push(id);}
 }
 const task=(key,startFirst)=>({key,startFirst,create:()=>work(key)});
 const q=new CellWorkQueue();
 try{
  q.sync([task('far',false),task('A',true),task('B',true)]);
  q.run(0,20,()=>0);
  assert.deepEqual(seen,[]);
  let time=0;
  q.run(2,20,()=>time++);
  assert.deepEqual(seen,['A0']);
  q.sync([task('far',false),task('C',true)]);
  assert.deepEqual(closed,['A']);
  q.run(1,2,()=>0);
  assert.deepEqual(seen,['A0','C0','far0']);
 }finally{q.dispose();}
 assert.deepEqual(closed,['A','far','C']);
 assert.equal(q.length,0);
});
