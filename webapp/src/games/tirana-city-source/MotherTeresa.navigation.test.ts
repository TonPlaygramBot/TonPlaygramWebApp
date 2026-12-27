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

test('stadium fins and glazing stay on the mapped faces, including the short Mak returns',()=>{
 let buildings=0,returns=0,fins=0;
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
   if(profile.style==='stadium'&&d===.35)fins++;
  },{x:0,z:0});
  assert.ok(detailed);
  assert.ok(palette.size<=6);
 }
 assert.equal(buildings,3);
 assert.ok(returns>5&&fins>500);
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
