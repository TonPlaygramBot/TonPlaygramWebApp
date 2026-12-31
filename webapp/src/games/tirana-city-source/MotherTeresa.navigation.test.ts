// @vitest-environment node
import {test} from 'vitest';
import * as T from "three";
import {financeFinishMaterial} from "./FinanceFacadeFinish";
import assert from 'node:assert/strict';
import {facadeEdges} from './sourceCore.mjs';
import {LANDMARK_DATA} from './allLandmarks.mjs';
import {LANDMARK_PROFILES} from './landmarkCatalog.mjs';
import {landmarkDetails} from './LandmarkDetails';
import {civicBuildingDetails} from './CivicBuildingDetails';
import {ReferenceFacades} from './ReferenceFacades';
import {STADIUM_FIN_TONES,isStadiumFin,stadiumFinDetail,stadiumFinMaterial} from './StadiumFinFinish';

test('stadium fins and glazing stay on the mapped faces, including the short Mak returns',()=>{
 let buildings=0,returns=0,fins=0;
 const finColors=new Set<number>();
 for(const b of LANDMARK_DATA.buildings){
  const profile=LANDMARK_PROFILES[b.id];
  if(!['stadium','sheraton'].includes(profile.style))continue;
  buildings++;
  const h=profile.height??b.h,edges=facadeEdges(b.p),palette=new Set<number>();
  const detailed=landmarkDetails(profile,edges,h,()=>assert.fail(),()=>assert.fail(),(e,c,u,y,w,hh,d)=>{
   assert.ok(w>0&&hh>0&&d>0);
   assert.ok(u-w/2>=-1e-6&&u+w/2<=e.length+1e-6,b.id);
   assert.ok(y-hh/2>=-1e-6&&y+hh/2<=h+1e-6,b.id);
   palette.add(c);
   if(profile.style==='sheraton'&&e.length<9&&c===0x233c56)returns++;
   if(profile.style==='stadium'&&d===.35){
     fins++;finColors.add(c);assert.ok(isStadiumFin(profile.style,c));
   }
  },{x:0,z:0});
  assert.ok(detailed);
  assert.ok(palette.size<=6);
 }
 assert.equal(buildings,3);
 assert.ok(returns>5&&fins>500);
 assert.deepEqual([...finColors].sort((a,b)=>a-b),[...STADIUM_FIN_TONES].sort((a,b)=>a-b));
});

test('Polytechnic arches and stone trim, museum and rectorate stay within their existing storeys',()=>{
 let count=0,arcades=0;
 for(const b of LANDMARK_DATA.buildings){
  const profile=LANDMARK_PROFILES[b.id];
  if(!['polytechnic-tower','polytechnic-wing','rectorate','archaeology'].includes(profile.style))continue;
  const h=profile.height??b.h;
  count++;
  assert.equal(civicBuildingDetails(profile,facadeEdges(b.p),h,b.p,[],(_,g)=>{
    if(g.type==='RingGeometry')arcades++;
    g.computeBoundingBox();
    assert.ok(g.boundingBox!.max.y<=h+.001);
    g.dispose();
  },()=>assert.fail(),(e,c,u,y,w,hh,d)=>{
    assert.ok(w>0&&hh>0&&d>0&&Number.isFinite(u));
    assert.ok(y+hh/2<=h+.001,b.id);
    if(profile.style==='rectorate'||profile.style==='archaeology')
      assert.ok(u-w/2>=-1e-6&&u+w/2<=e.length+1e-6,b.id);
  }),true);
 }
 assert.equal(count,8);assert.equal(arcades,8);
});

test('the Polytechnic reuses the stone grain sampler without changing painted ministries',()=>{
 const tile=new T.DataTexture();
 for(const kind of ['limestone','plaster'] as const){
  const surface=financeFinishMaterial(0xd6d0c1,kind,tile);
  const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}};
  surface.onBeforeCompile(shader as Parameters<typeof surface.onBeforeCompile>[0],{} as T.WebGLRenderer);
  assert.equal(shader.fragmentShader.includes('float seam='),kind==='limestone');
  assert.equal(surface.bumpMap,tile);
  surface.dispose();
 }
 tile.dispose();
});

test('stadium fin material is a scoped, opaque, nonemissive satin finish with no texture reads',()=>{
 assert.equal(new Set(STADIUM_FIN_TONES).size,3);
 assert.ok(STADIUM_FIN_TONES.some(color=>color===0x292c32));
 for(const style of ['sheraton','polytechnic-tower','rectorate','presidency','etc','toptani'])
   assert.ok(STADIUM_FIN_TONES.every(color=>!isStadiumFin(style,color)));
 for(const color of [0x365867,0x223445,0x344653,0xe0393e,0x4f7846])
   assert.ok(!isStadiumFin('stadium',color));
 const samples=[0,.15,.24,.47,.7,1,2].map(stadiumFinDetail);
 assert.equal(samples[0],1);assert.equal(samples[2],1);
 assert.ok(Math.abs(samples[3]-.5)<1e-6);
 assert.equal(samples[4],0);assert.equal(samples[6],0);
 assert.ok(samples.every((v,i)=>i===0||v<=samples[i-1]));
 for(const color of STADIUM_FIN_TONES){
   const material=stadiumFinMaterial(color);
   try{
     assert.equal(material.color.getHex(),color);
     assert.equal(material.roughness,.44);
     assert.equal(material.metalness,.28);
     assert.equal(material.transparent,false);
     assert.equal(material.emissive.getHex(),0);
     assert.equal(material.map,null);assert.equal(material.bumpMap,null);
     const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}};
     material.onBeforeCompile(shader as Parameters<typeof material.onBeforeCompile>[0],{} as T.WebGLRenderer);
     assert.ok(shader.vertexShader.includes('vStadiumFinMetres=uv'));
     assert.ok(shader.fragmentShader.includes('float resolved=1.-smoothstep'));
     assert.ok(shader.fragmentShader.includes('diffuseColor.rgb*=1.-.26*hole*resolved'));
     assert.ok(!shader.fragmentShader.includes('sampler2D stadium'));
     assert.ok(!shader.fragmentShader.includes('discard'));
   }finally{material.dispose();}
 }
});

test('both existing stadium volumes route only their three fin batches through the shared material',()=>{
 const ids=new Set(LANDMARK_DATA.buildings.filter(b=>LANDMARK_PROFILES[b.id].style==='stadium').map(b=>b.id));
 const layer=new ReferenceFacades(undefined,ids,{commercialGlassFinish:true});
 try{
   const groups=layer.group.children.filter(child=>ids.has(child.userData.osmWay));
   assert.equal(groups.length,ids.size);
   assert.equal(ids.size,2);
   for(const group of groups){
     const seen=new Set<number>();
     for(const child of group.children){
       if(!(child instanceof T.Mesh))continue;
       const mesh=child as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
       const color=mesh.material.color.getHex();
       if(isStadiumFin('stadium',color)){
         seen.add(color);
         assert.equal(mesh.material.name,'Tirana:stadium:satin-fin');
         assert.equal(mesh.geometry.getAttribute('uv').count,mesh.geometry.getAttribute('position').count);
         assert.equal(mesh.material.transparent,false);
       }else assert.notEqual(mesh.material.name,'Tirana:stadium:satin-fin');
     }
     assert.equal(seen.size,3);
   }
 }finally{layer.dispose();}
});
