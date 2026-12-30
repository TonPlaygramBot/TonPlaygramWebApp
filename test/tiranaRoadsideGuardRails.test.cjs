const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const web=require('node:module').createRequire(path.resolve(__dirname,'../webapp/package.json'));
const ts=web('typescript'),T=web('three');
const src=path.resolve(__dirname,'../webapp/src/games');
let landscape,world,safety,infrastructure,street,verified,pedestrian;
test.before(async()=>{
 [landscape,world,safety,infrastructure,street,verified,pedestrian]=await Promise.all([
  import('../webapp/src/games/tiranastreets/shared/landscape.mjs'),
  import('../webapp/src/games/tiranastreets/shared/world.mjs'),
  import('../webapp/src/games/tiranastreets/shared/streetSafety.mjs'),
  import('../webapp/src/games/tirana-environment/infrastructureCore.mjs'),
  import('../webapp/src/games/tiranastreets/shared/streetLayout.mjs'),
  import('../webapp/src/games/tiranastreets-november/shared/verifiedStreetDecorData.mjs'),
  import('../webapp/src/games/tirana-environment/pedestrianRailData.mjs')
 ]);
});
function infrastructureLayer(blocked){
 const module={exports:{}},dependencies={
  three:T,'./pedestrianRailData.mjs':pedestrian,'../tiranastreets/shared/streetSafety.mjs':safety,
  '../tiranastreets/shared/world.mjs':world,'../tiranastreets/shared/landscape.mjs':landscape,
  '../tiranastreets/shared/streetLayout.mjs':street,'./infrastructureCore.mjs':infrastructure,
  // Keep the VM focused on the four ironwork streams and their bridge queue.
  // The separate ring-road scene and opt-in paving cuts are inactive here.
  './RingRoadLayer':{RingRoadLayer:class{group=new T.Object3D();update(){}dispose(){}}},
  './reviewedBridgePaving.mjs':{reviewedBridgePavingFor:()=>()=>undefined},
  './riverGeometry':{WATER_PATHS:[],BED_LEVEL:-1.6},'three/examples/jsm/loaders/GLTFLoader.js':{},
  './EnvironmentMaterials':{EnvironmentMaterials:class{create(){return new T.MeshStandardMaterial()}dispose(){}}}
 };
 const code=ts.transpileModule(fs.readFileSync(path.join(src,'tirana-environment/InfrastructureLayer.ts'),'utf8'),{
  compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
 }).outputText;
 vm.runInNewContext(code,{module,exports:module.exports,require:id=>dependencies[id]});
 return new module.exports.InfrastructureLayer(false,blocked);
}
test('only physical river banks and the existing source guardrail inventory own ground barriers',()=>{
 const {RAILINGS,MAPPED_ROADSIDE_GUARD_RAILS,CITY_GROUND_RAILINGS,collideRailings}=landscape;
 assert.equal(RAILINGS.length,1692);
 assert.ok(RAILINGS.every(r=>r.river));
 assert.strictEqual(MAPPED_ROADSIDE_GUARD_RAILS,verified.VERIFIED_RAIL_PIECES);
 assert.equal(CITY_GROUND_RAILINGS.length,2185);
 assert.ok(MAPPED_ROADSIDE_GUARD_RAILS.every(r=>safety.clearRoadSegment(r.a,r.b,.32)));
 const rail=MAPPED_ROADSIDE_GUARD_RAILS.find(r=>r.id==='way/1349096664');
 assert.ok(rail&&collideRailings({x:rail.x,z:rail.z},.22),'real Serfain Fanku guardrail blocks the body');
 assert.equal(collideRailings({x:-720.226,z:855.155},.22),false,'unsupported Emin Duraku strip no longer blocks the sidewalk');
 for(const roadName of ['Rruga Sami Frashëri','Rruga Ibrahim Rugova']){
  const bridge=world.WORLD.roads.find(r=>r.name===roadName&&r.bridge&&!r.tunnel&&Math.hypot(r.b[0]-r.a[0],r.b[1]-r.a[1])>20);
  const rails=infrastructure.bridgeRailSections(bridge,safety.clearRoadSegment);
  assert.ok(rails.length>=32,roadName);
  assert.ok(rails.every(r=>safety.clearRoadSegment(r.a,r.b,.12)));
 }
});
test('common Three renderer separates verified low steel rails from bank pickets and obeys course exclusions',()=>{
 const rail=landscape.MAPPED_ROADSIDE_GUARD_RAILS.find(r=>r.id==='way/1349096664');
 const layer=infrastructureLayer(), guard=layer.group.getObjectByName('OSM mapped steel guardrails');
 assert.equal(guard.count,0);
 layer.update(rail,1,true);
 assert.ok(guard.count>0);
 guard.geometry.computeBoundingBox();
 assert.ok(guard.geometry.boundingBox.max.y<1,'the beam is distinct from head-high pedestrian fencing');
 assert.ok(guard.geometry.boundingBox.min.y<=.01,'support post is grounded');
 const blocked=infrastructureLayer((x,z,pad)=>Math.hypot(x-rail.x,z-rail.z)<100+pad);
 blocked.update(rail,1,true);
 assert.equal(blocked.group.getObjectByName(guard.name).count,0);
 const bank=layer.group.getObjectByName('Lana bank safety railings');
 layer.update(landscape.RAILINGS[0],2,true);assert.ok(bank.count>0);
 let destroyed=0;guard.addEventListener('dispose',()=>destroyed++);
 layer.dispose();blocked.dispose();assert.equal(destroyed,1);
});
test('pedestrian bays regenerate from tagged OSM ways with both game maps checked',async()=>{
 const {compilePedestrianRails}=await import('../webapp/scripts/compile-tirana-pedestrian-rails.mjs');
 const rows=pedestrian.PEDESTRIAN_RAILS;
 assert.deepEqual(rows,compilePedestrianRails());
 assert.equal(rows.length,440);
 assert.equal(new Set(rows.map(r=>r[0])).size,19);
 for(const [,,ax,az,bx,bz,h] of rows){
  const length=Math.hypot(bx-ax,bz-az);
  assert.ok(length>=.65&&length<=2.12&&h>=.45&&h<=1.4);
  assert.ok(safety.clearRoadSegment([ax,az],[bx,bz],.32));
 }
});
test('pedestrian metalwork follows source endpoints and switches detail without changing collision or course access',()=>{
 const rows=pedestrian.PEDESTRIAN_RAILS;
 const layer=infrastructureLayer(),blocked=infrastructureLayer(()=>true);
 assert.equal(blocked.group.userData.pedestrianBays,0);
 assert.equal(layer.group.userData.pedestrianBays,rows.length);
 const near=layer.group.getObjectByName('OSM pedestrian railings near');
 const far=layer.group.getObjectByName('OSM pedestrian railings far');
 assert.equal(near.visible,false);
 assert.ok(near.geometry.attributes.position.count>far.geometry.attributes.position.count);
 assert.strictEqual(near.material,far.material);
 const [,,ax,az,bx,bz]=rows[0],viewer={x:ax,z:az};
 const numberWithin=r=>rows.filter(([,,x,z,u,v])=>Math.hypot((x+u)/2-ax,(z+v)/2-az)<r).length;
 layer.update(viewer,1,false);
 assert.ok(near.count&&far.count);
 assert.equal(near.count,numberWithin(47));
 assert.equal(near.count+far.count,numberWithin(160));
 const mat=new T.Matrix4();near.getMatrixAt(0,mat);
 near.geometry.computeBoundingBox();
 const {min,max}=near.geometry.boundingBox;
 assert.equal(min.y,0);assert.equal(max.y,1);
 for(const [x,u,v] of [[min.x,ax,az],[max.x,bx,bz]]){
  const point=new T.Vector3(x,0,0).applyMatrix4(mat);
  assert.ok(Math.hypot(point.x-u,point.z-v)<.001);
 }
 layer.update(viewer,2,true);
 assert.equal(near.count,numberWithin(22));
 assert.equal(near.count+far.count,numberWithin(80));
 layer.update({x:30000,z:30000},3,false);
 assert.equal(near.visible||far.visible,false);
 let destroyed=0;
 for(const asset of [near,far,near.geometry,far.geometry,near.material])asset.addEventListener('dispose',()=>destroyed++);
 layer.dispose();layer.dispose();blocked.dispose();assert.equal(destroyed,5);
});
test('a stationary view completes every nearby bridge without repeatedly uploading the square railings',()=>{
 const layer=infrastructureLayer();
 const [,,ax,az,bx,bz]=pedestrian.PEDESTRIAN_RAILS.find(r=>r[0]===1208147217);
 const viewer={x:(ax+bx)/2,z:(az+bz)/2};
 const bridges=()=>layer.group.children.filter(c=>c.isGroup&&c.visible).length;
 const required=Math.min(36,layer.cells.filter(c=>Math.hypot(c.x-viewer.x,c.z-viewer.z)<1100).length);
 assert.ok(required>3,'the test site spans multiple bridge batches');
 layer.update(viewer,0);
 assert.equal(bridges(),3);
 const rails=layer.group.children.filter(c=>c.isInstancedMesh);
 assert.equal(rails.length,4);
 assert.ok(rails.some(m=>m.visible));
 for(const m of rails){
  const attr=m.instanceMatrix;
  assert.equal(attr.usage,T.DynamicDrawUsage);
  assert.equal(m.visible,m.count>0);
  assert.equal(attr.updateRanges.reduce((total,r)=>total+r.count,0),m.count*16);
  attr.clearUpdateRanges();
 }
 const versions=rails.map(m=>m.instanceMatrix.version);
 layer.update(viewer,.01,false,.5);
 assert.equal(layer.marker.emissiveIntensity,.85);
 assert.equal(bridges(),3,'night lighting is independent of the build budget');
 for(let tick=1;tick<=12;tick++){
  layer.update(viewer,tick/4);
  assert.equal(bridges(),Math.min(required,3*(tick+1)));
 }
 assert.deepEqual(rails.map(m=>m.instanceMatrix.version),versions);
 layer.dispose();
 assert.equal(layer.railRows.size,0);
});
test('camera cuts and power changes show exactly the mapped banks and guardrails even within one frame',()=>{
 const layer=infrastructureLayer();
 const bank=layer.group.getObjectByName('Lana bank safety railings');
 const guard=layer.group.getObjectByName('OSM mapped steel guardrails');
 const start=landscape.RAILINGS.find(r=>Math.abs(r.x)<3);
 const finish=landscape.MAPPED_ROADSIDE_GUARD_RAILS.find(r=>r.id==='way/1349096664');
 const xz=({x,z})=>[Math.fround(x),Math.fround(z)].join(':');
 const matrix=new T.Matrix4();
 const check=(viewer,seconds,battery)=>{
  layer.update(viewer,seconds,battery);
  for(const [mesh,rows] of [[bank,landscape.RAILINGS],[guard,landscape.MAPPED_ROADSIDE_GUARD_RAILS]]){
   const expected=rows.filter(r=>Math.hypot(r.x-viewer.x,r.z-viewer.z)<(battery?80:160));
   const seen=[];
   for(let i=0;i<mesh.count;i++){
    mesh.getMatrixAt(i,matrix);
    seen.push(xz({x:matrix.elements[12],z:matrix.elements[14]}));
   }
   assert.deepEqual(seen.sort(),expected.map(xz).sort());
   assert.equal(mesh.visible,expected.length>0);
   assert.equal(mesh.castShadow,!battery);
   for(const range of mesh.instanceMatrix.updateRanges)assert.ok(range.start+range.count<=mesh.count*16);
   mesh.instanceMatrix.clearUpdateRanges();
  }
 };
 check(start,0,false);
 assert.ok(bank.visible&&!guard.visible);
 check(finish,.01,false);
 assert.ok(!bank.visible&&guard.visible);
 check(finish,.01,true);
 check(start,.02,true);
 check(start,.02,false);
 for(let i=1;i<=12;i++)check({x:start.x-i*4,z:start.z},i*.3,false);
 layer.dispose();
});
