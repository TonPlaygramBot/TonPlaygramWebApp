import assert from 'node:assert/strict';
import {test} from 'vitest';
import * as T from 'three';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {appendBuildingShell,shellGeometry,type ShellBatch} from './buildingShell';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {indexPartyWalls} from './partyWalls.mjs';

const bytes=(g:T.BufferGeometry)=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index?.array.byteLength||0);
const dispose=(root:T.Object3D)=>root.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});

test('compact district buffers retain each roof and wall triangle, the courtyard, pane IDs and source colours',()=>{
 const samples=[
  NEIGHBOURHOOD.buildings.find(b=>b.id==='533764314'),
  NEIGHBOURHOOD.buildings.find(b=>b.id==='533764315'),
  NEIGHBOURHOOD.buildings.find(b=>b.id==='410277109'),
  {id:'court',p:[[0,0],[10,2],[8,12],[-2,10]],holes:[[[2,4],[2,6],[4,6],[4,4]]],h:9.6,tags:{building:'residential'}}
 ];
 const walls=indexPartyWalls(samples);
 function build(batch?:ShellBatch){
  const p:number[]=[],rgb:number[]=[],surface:number[]=[],panes:number[]=[];
  for(const b of samples)appendBuildingShell(b,p,rgb,surface,panes,walls,batch);
  return shellGeometry(p,rgb,surface,panes,batch);
 }
 const direct=build(),compact=build({indices:[],normals:[],uv:[]}),expanded=compact.toNonIndexed();
 try{
  assert.ok(bytes(compact)<bytes(direct)*.64);
  assert.deepEqual(expanded.getAttribute('position').array,direct.getAttribute('position').array);
  assert.deepEqual(expanded.getAttribute('cityWindow').array,direct.getAttribute('cityWindow').array);
  assert.deepEqual(expanded.getAttribute('cityFacadeClass').array,direct.getAttribute('cityFacadeClass').array);
  for(const [key,tolerance] of [['normal',.0001],['color',.00001]] as const){
   const a=expanded.getAttribute(key),b=direct.getAttribute(key);
   for(let i=0;i<a.count;i++){
    assert.ok(Math.abs(a.getX(i)-b.getX(i))<tolerance);
    assert.ok(Math.abs(a.getY(i)-b.getY(i))<tolerance);
    assert.ok(Math.abs(a.getZ(i)-b.getZ(i))<tolerance);
   }
  }
  const m=new T.MeshBasicMaterial();
  try{
   const ray=new T.Raycaster(new T.Vector3(3,90,5),new T.Vector3(0,-1,0));
   assert.equal(ray.intersectObject(new T.Mesh(compact,m)).length,0);
   ray.ray.origin.x=1;
   assert.ok(ray.intersectObject(new T.Mesh(compact,m)).length);
  }finally{m.dispose();}
 }finally{direct.dispose();compact.dispose();expanded.dispose();}
});

test('indexed close panes keep winding, UVs, shade and lighting codes, with metric coping UVs',()=>{
 const b={id:'wide',p:[[0,0],[24,18],[15,30],[-9,12]],h:16,tags:{building:'apartments','building:levels':'5'}};
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([b],wall,glass,false,false);
 const direct=cells.build([b],true),compact=cells.build([b],true,true);
 try{
  const glassOf=(g:T.Group)=>(g.children.find(o=>o instanceof T.Mesh&&o.material===glass) as T.Mesh).geometry;
  const a=glassOf(direct),c=glassOf(compact),expanded=c.toNonIndexed();
  try{
   assert.ok(bytes(c)<bytes(a)*.76);
   for(const key of ['position','normal','uv','cityBay'])assert.deepEqual(expanded.getAttribute(key).array,a.getAttribute(key).array);
  }finally{expanded.dispose();}
  const roof=(compact.children.find(o=>o instanceof T.Mesh&&o.material!==glass) as T.Mesh).geometry;
  const p=roof.getAttribute('position'),uv=roof.getAttribute('uv');
  let spans=0;
  for(let i=0;i<p.count;i+=3){
   for(const j of [i+1,i+2]){
    const length=Math.hypot(p.getX(i)-p.getX(j),p.getY(i)-p.getY(j),p.getZ(i)-p.getZ(j));
    const tiles=Math.hypot(uv.getX(i)-uv.getX(j),uv.getY(i)-uv.getY(j));
    // The anonymous concrete cap now uses the scan's physical 1.2 m width.
    // Existing separately generated coping keeps its original 3 m UV pitch.
    const isCap=Math.abs(p.getY(i)-(b.h+.018))<.00001;
    assert.ok(Math.abs(tiles*(isCap?1.2:3)-length)<.00002);
    if(length>29)spans++;
   }
  }
  assert.ok(spans>=8);
 }finally{dispose(direct);dispose(compact);cells.dispose();wall.dispose();glass.dispose();}
});

test('projected glass moves with the close pane at either footprint winding',()=>{
 const p=[[0,0],[24,18],[15,30],[-9,12]],directions=new Set<boolean>();
 for(const ring of [p,[...p].reverse()]){
  const b={id:'oblique',p:ring,h:16,tags:{building:'apartments','building:levels':'5'}};
  const positions:number[]=[],colors:number[]=[],surface:number[]=[],panes:number[]=[];
  const batch:ShellBatch={indices:[],normals:[],uv:[]};
  appendBuildingShell(b,positions,colors,surface,panes,undefined,batch);
  const g=shellGeometry(positions,colors,surface,panes,batch);
  try{
   const {position,normal,uv,cityWindow}=g.attributes;
   for(let i=ring.length;i<position.count;i+=4){
    // In source order the first two vertices span the base of this wall.
    const wallU=uv.getX(i+1)-uv.getX(i),bayU=cityWindow.getX(i+1)-cityWindow.getX(i);
    const reverse=wallU*bayU>0;
    const dx=position.getX(i+1)-position.getX(i),dz=position.getZ(i+1)-position.getZ(i);
    const right=dx*normal.getZ(i)-dz*normal.getX(i);
    directions.add(reverse);
    assert.ok(right*(reverse?-bayU:bayU)>0);
   }
  }finally{g.dispose();}
 }
 assert.equal(directions.size,2);
});

test('mobile facade texture sampling preserves both gradient paths and the bounded atlas uniform budget',()=>{
 const wall=new T.MeshStandardMaterial(),layer=installFacadePhotomaterials(wall,undefined,false);
 try{
  const shader={...T.ShaderLib.standard,uniforms:{}};
  wall.onBeforeCompile(shader as Parameters<typeof wall.onBeforeCompile>[0],{} as T.WebGLRenderer);
  assert.match(shader.fragmentShader,/textureGrad\(cityFacadeAtlas,atlasUv,wallDx\*gradient,wallDy\*gradient\)/);
  assert.match(shader.fragmentShader,/\(useOrdinaryPlasterColor \|\| cityFacadeAtlasReady > 0\.5\) && wallDetail > 0\./);
 assert.match(shader.fragmentShader,/bool useOrdinaryPlasterColor=useOrdinaryPlaster&&plasterPane<\.5;/);
 assert.match(shader.fragmentShader,/textureGrad\(cityOrdinaryPlasterColor,plasterUv,wallDx\*plasterGradient,wallDy\*plasterGradient\)/);
 assert.match(shader.fragmentShader,/textureGrad\(cityOrdinaryPlasterResponse,plasterUv,atlasDx,atlasDy\)/);
  assert.match(shader.fragmentShader,/if\(reversePane\)paneUv.x=1.-paneUv.x/);
  assert.match(shader.fragmentShader,/mix\(normal,surfaceNormal,projectedPane\)/);
  // Plinth, fired brick and panel scans share the existing four maps.
  // Check sampler count independently of scalar readiness flags.
  const samplers=[...shader.fragmentShader.matchAll(/uniform sampler2D (city\w+);/g)].map(m=>m[1]).sort();
  assert.deepEqual(samplers,[
    'cityFacadeAtlas','cityFacadeResponse','cityOrdinaryPlasterColor','cityOrdinaryPlasterResponse'
  ]);
  assert.deepEqual(Object.keys(shader.uniforms).sort(),[
    'cityFacadeAtlas','cityFacadeAtlasReady','cityFacadeResponse','cityFacadeResponseReady',
    'cityOrdinaryFiredReady','cityOrdinaryPanelReady','cityOrdinaryPlasterAtlasHeight',
    'cityOrdinaryPlasterColor','cityOrdinaryPlasterReady','cityOrdinaryPlasterResponse','cityOrdinaryPlinthReady'
  ]);
 }finally{layer.dispose();wall.dispose();}
});

test('two Tirana corridors retain full coverage while reducing streamed buffer size and off-axis draws',()=>{
 const sample=NEIGHBOURHOOD.buildings.filter(b=>{
  const [x,z]=b.p[0];
  return Math.abs(x)>960&&Math.abs(x)<1920&&z>0&&z<960;
 }).sort((a,b)=>a.id.localeCompare(b.id)).slice(0,720);
 assert.equal(sample.length,720);
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const layer=new MappedBuildingCells(sample,wall,glass,false,false);
 type District={buildings:{building:typeof sample[number];bounds:number[]}[]};
 const internals=layer as unknown as {viewer:{x:number;z:number};districts:District[];
  buildDistrict:(d:District)=>Iterable<void>;partyWalls:ReturnType<typeof indexPartyWalls>};
 const baseline=new T.Group(),camera=new T.PerspectiveCamera(68,390/844,.1,2200);
 const clip=new T.Frustum(),matrix=new T.Matrix4();
 function measure(root:T.Group){
  let triangles=0,storage=0,draws=0,visibleDraws=0,visibleTriangles=0;
  const meshes:T.Mesh[]=[];
  const tris=(g:T.BufferGeometry)=>(g.index?.count??g.getAttribute('position').count)/3;
  root.traverse(o=>{
   if(!(o instanceof T.Mesh)||o.material!==wall)return;
   meshes.push(o);
   triangles+=tris(o.geometry);storage+=bytes(o.geometry);draws++;
  });
  for(const [x,z] of [[0,0],[1060,300],[-1100,300]])for(let j=0;j<24;j++){
   camera.position.set(x,2,z);camera.rotation.y=j*Math.PI/12;camera.updateMatrixWorld();
   clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
   for(const mesh of meshes)if(clip.intersectsObject(mesh)){visibleDraws++;visibleTriangles+=tris(mesh.geometry);}
  }
  return {triangles,storage,draws,visibleDraws,visibleTriangles};
 }
 try{
  internals.viewer={x:0,z:0};
  for(const d of internals.districts){
   // Reproduce the original distance-ordered batches with direct geometry.
   const shells=d.buildings.map(({building,bounds:b})=>({building,
    distance:Math.hypot(Math.max(b[0],0,-b[2]),Math.max(b[1],0,-b[3]))})).sort((a,b)=>a.distance-b.distance);
   for(let start=0;start<shells.length;start+=128){
    const p:number[]=[],rgb:number[]=[],f:number[]=[],w:number[]=[];
    for(const {building} of shells.slice(start,start+128))appendBuildingShell(building,p,rgb,f,w,internals.partyWalls);
    baseline.add(new T.Mesh(shellGeometry(p,rgb,f,w),wall));
   }
   for(const _ of internals.buildDistrict(d)){ /* settle streamed batches */ }
  }
  const old=measure(baseline),current=measure(layer.group);
  console.info('Tirana, 720 footprints and 72 portrait frusta',JSON.stringify({old,current}));
  assert.equal(current.triangles,old.triangles);
  assert.equal(current.draws,old.draws);
  assert.ok(current.storage<old.storage*.58);
  assert.ok(current.visibleDraws<old.visibleDraws);
  assert.ok(current.visibleTriangles<old.visibleTriangles);
 }finally{dispose(baseline);layer.dispose();wall.dispose();glass.dispose();}
});
