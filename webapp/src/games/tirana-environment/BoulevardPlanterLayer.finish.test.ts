import assert from 'node:assert/strict';
import {test,vi} from 'vitest';
import * as T from 'three';
import {BoulevardPlanterLayer} from './BoulevardPlanterLayer';
import {EnvironmentMaterials} from './EnvironmentMaterials';
import {applyDecorativeUrbanFinish} from './decorativeUrbanFinish';

const fixture=vi.hoisted(()=>({entries:[] as {x:number;z:number;yaw:number}[]}));
vi.mock('../tirana-east/terrainCore.mjs',()=>({groundHeight:()=>0}));
vi.mock('../tirana-city-source/registry.mjs',()=>({MAPPED_CYCLING:{segments:[]}}));
vi.mock('../tiranastreets/shared/streetLayout.mjs',()=>({pavementHeight:()=>.1}));
vi.mock('../tirana-street-detail/roadDetailCore.mjs',()=>({ribbonExclusion:()=>()=>false}));
vi.mock('./boulevardPlanters.mjs',()=>({BOULEVARD_PLANTER_REFERENCE:{length:1.42,depth:.52,height:.51},boulevardPlanterPlacements:()=>fixture.entries}));

function oldTrough(){
 const w=1.42,d=.52,h=.51;
 const shape=new T.Shape().moveTo(-w/2,-d/2).lineTo(w/2,-d/2).lineTo(w/2,d/2).lineTo(-w/2,d/2).closePath();
 shape.holes.push(new T.Path().moveTo(-w/2+.075,-d/2+.065).lineTo(-w/2+.075,d/2-.065)
   .lineTo(w/2-.075,d/2-.065).lineTo(w/2-.075,-d/2+.065).closePath());
 return new T.ExtrudeGeometry(shape,{depth:h-.054,steps:1,bevelEnabled:true,bevelSegments:1,bevelThickness:.018,bevelSize:.018})
   .rotateX(-Math.PI/2).translate(0,.025,0);
}
type Load={url:string;texture:T.Texture;done?: (texture:T.Texture)=>void};
function trackLoads(){
 const old=T.TextureLoader.prototype.load,calls:Load[]=[];
 T.TextureLoader.prototype.load=function(url,done){
   const texture=new T.Texture();calls.push({url,texture,done});return texture;
 };
 return {calls,settle(rows=calls){for(const row of rows){row.texture.image={width:1024,height:1024};row.done?.(row.texture);}},
  restore(){T.TextureLoader.prototype.load=old;}};
}
const world={roads:[]} as ConstructorParameters<typeof BoulevardPlanterLayer>[0];

test('decorative finishes compose with the original standard shader and keep material identity',()=>{
 const stone=new T.MeshStandardMaterial({color:0xd8cbb2,roughness:.96});
 const bin=new T.MeshStandardMaterial({color:0x375c8e,roughness:.64,metalness:.24});
 try{
  for(const [m,finish] of [[stone,'cast-stone'],[bin,'blue-painted-steel']] as const){
   const color=m.color.getHex(),roughness=m.roughness,metalness=m.metalness;
   assert.equal(applyDecorativeUrbanFinish(m,finish),m);
   assert.equal(m.color.getHex(),color);assert.equal(m.roughness,roughness);assert.equal(m.metalness,metalness);
   const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
   m.onBeforeCompile(shader as Parameters<typeof m.onBeforeCompile>[0],{} as T.WebGLRenderer);
   assert.match(shader.vertexShader,/vUrbanFinishLocal=position/);
   assert.match(shader.fragmentShader,/float urbanNoise\(vec3 p\)/);
   assert.match(shader.fragmentShader,/roughnessFactor=clamp/);
   assert.match(shader.fragmentShader,/metalnessFactor=clamp/);
   assert.match(shader.fragmentShader,/diffuseColor.rgb\*=urbanFinish.tint/);
   if(finish==='cast-stone')assert.match(shader.fragmentShader,/sampledDiffuseColor.rgb\/vec3\(\.49,\.47,\.34\)/);
  }
  assert.notEqual(stone.customProgramCacheKey(),bin.customProgramCacheKey());
 }finally{stone.dispose();bin.dispose();}
});

test('actual trough host retains exact shape, metre UVs, shared maps, and idempotent teardown',()=>{
 const tracking=trackLoads(),{calls}=tracking;let roof:EnvironmentMaterials|undefined,host:BoulevardPlanterLayer|undefined;
 try{
   fixture.entries=[];const empty=new BoulevardPlanterLayer(world,{});assert.equal(empty.group.children.length,0);assert.equal(calls.length,0);empty.dispose();empty.dispose();
   roof=new EnvironmentMaterials(true,true);const roofMaterial=roof.create('rough_concrete');
   fixture.entries=[{x:0,z:0,yaw:0}];host=new BoulevardPlanterLayer(world,{});
   assert.equal(host.group.children.length,2);assert.equal(calls.length,3);
   const mesh=host.group.children[0] as T.InstancedMesh,material=mesh.material as T.MeshStandardMaterial;
   const original=oldTrough();try{
     assert.deepEqual(Array.from(mesh.geometry.attributes.position.array),Array.from(original.attributes.position.array));
     assert.deepEqual(Array.from(mesh.geometry.attributes.normal.array),Array.from(original.attributes.normal.array));
     const p=mesh.geometry.attributes.position,n=mesh.geometry.attributes.normal,uv=mesh.geometry.attributes.uv;
     assert.equal(p.count,uv.count);assert.equal(p.count/3,64);
     for(let i=0;i<p.count;i++){
      const nx=Math.abs(n.getX(i)),ny=Math.abs(n.getY(i)),nz=Math.abs(n.getZ(i));
      const a=ny>=nx&&ny>=nz?[p.getX(i),p.getZ(i)]:nx>=nz?[p.getZ(i),p.getY(i)]:[p.getX(i),p.getY(i)];
      assert.ok(Math.abs(uv.getX(i)-a[0]/1.4)<1e-6);assert.ok(Math.abs(uv.getY(i)-a[1]/1.4)<1e-6);
     }
   }finally{original.dispose();}
   assert.equal(material.map,null);assert.equal(material.normalMap,null);assert.equal(material.roughnessMap,null);
   assert.equal(material.customProgramCacheKey(),'tpg-urban-finish-v1-cast-stone');
   let sourceDisposals=0,viewDisposals=0,materialDisposals=0;
   for(const row of calls)row.texture.addEventListener('dispose',()=>sourceDisposals++);
   tracking.settle();
   for(const k of ['map','normalMap','roughnessMap'] as const){
    const own=material[k]!,shared=roofMaterial[k]!;
    assert.ok(own&&shared);assert.notEqual(own,shared);assert.equal(own.source,shared.source);
    assert.equal(own.anisotropy,shared.anisotropy);assert.equal(own.colorSpace,shared.colorSpace);
    assert.equal(own.wrapS,shared.wrapS);assert.equal(own.minFilter,shared.minFilter);
    own.addEventListener('dispose',()=>viewDisposals++);
   }
   const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader};
   material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
   assert.match(shader.fragmentShader,/sampledDiffuseColor.rgb\/vec3\(\.49,\.47,\.34\)/);
   assert.equal(material.customProgramCacheKey(),'tpg-urban-finish-v1-cast-stone');
   material.addEventListener('dispose',()=>materialDisposals++);
   host.dispose();host.dispose();
   assert.equal(materialDisposals,1);assert.equal(viewDisposals,3);assert.equal(sourceDisposals,0);assert.equal(host.group.children.length,0);
   roof.dispose();assert.equal(sourceDisposals,3);
 }finally{host?.dispose();roof?.dispose();fixture.entries=[];tracking.restore();}
});

test('disposing actual pending host cancels deferred map bindings',()=>{
 const tracking=trackLoads();let host:BoulevardPlanterLayer|undefined;
 try{
   fixture.entries=[{x:0,z:0,yaw:0}];host=new BoulevardPlanterLayer(world,{});
   assert.equal(tracking.calls.length,3);const mat=(host.group.children[0] as T.InstancedMesh).material as T.MeshStandardMaterial;
   let materialDisposals=0,sourceDisposals=0;mat.addEventListener('dispose',()=>materialDisposals++);
   for(const row of tracking.calls)row.texture.addEventListener('dispose',()=>sourceDisposals++);
   host.dispose();host.dispose();tracking.settle();
   assert.equal(materialDisposals,1);assert.equal(sourceDisposals,3);
   assert.equal(mat.map,null);assert.equal(mat.normalMap,null);assert.equal(mat.roughnessMap,null);assert.equal(host.group.children.length,0);
 }finally{host?.dispose();fixture.entries=[];tracking.restore();}
});

test('pavement rows move through the same two batches and honor reduced range',()=>{
 const loads=trackLoads();
 fixture.entries=[0,120,620].map(z=>({x:4,z,yaw:0}));
 const layer=new BoulevardPlanterLayer(world);
 try{
  const [pot,plant]=layer.group.children as T.InstancedMesh[];
  layer.update({x:4,z:0});
  assert.equal(pot.count,2);assert.equal(plant.count,2);
  layer.update({x:4,z:0},true);
  assert.equal(pot.count,1);assert.equal(plant.count,1);
  layer.update({x:4,z:350});assert.equal(layer.group.visible,false);
  layer.update({x:4,z:620});assert.equal(layer.group.visible,true);
  const matrix=new T.Matrix4();pot.getMatrixAt(0,matrix);
  assert.equal(matrix.elements[14],620);
  assert.equal(layer.group.children[0],pot);
  layer.retire();layer.update({x:4,z:620});assert.equal(layer.group.visible,false);
 }finally{layer.dispose();fixture.entries=[];loads.restore();}
});
