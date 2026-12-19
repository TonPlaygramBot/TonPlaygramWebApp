import * as T from 'three';
import {describe,expect,it} from 'vitest';
import {WORLD} from './shared/world.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {cityFacadeCharacter} from '../tirana-neighbourhood/districtFacadeCharacter.mjs';
import {windowBayDimensions} from '../tirana-neighbourhood/wallWindows.mjs';
import {installUpperGlass} from '../tirana-neighbourhood/upperFacade';
import {
 BLLOKU_CORNER_WAY, BLLOKU_SHUTTER_U, bllokuShutterU,
 installBllokuCornerPlaster, markBllokuCorner, reviewedBllokuCorner
} from './bllokuCornerFinish';

const b=WORLD.buildings.find(b=>String(b.id)===BLLOKU_CORNER_WAY)!;
describe('reviewed Blloku corner finish',()=>{
 it('marks only exact existing wall faces and preserves the surface geometry and UVs',()=>{
  const geometry=new T.ExtrudeGeometry(new T.Shape(b.p.map(([x,z])=>new T.Vector2(x,-z))),
   {depth:b.h,bevelEnabled:false}).rotateX(-Math.PI/2);
  const before=['position','normal','uv'].map(n=>geometry.getAttribute(n).array.slice());
  markBllokuCorner(geometry,b);
  const a=geometry.getAttribute('bllokuCorner');
  expect(Array.from(a.array).filter(x=>x!==0)).toHaveLength(54);
  for(let i=0;i<a.count;i++)if(a.getX(i)>0)
   expect(Math.abs(geometry.getAttribute('normal').getY(i))).toBeLessThan(.001);
  expect(['position','normal','uv'].map(n=>geometry.getAttribute(n).array)).toEqual(before);
  markBllokuCorner(geometry,{...b,p:b.p.map(([x,z],i)=>[x+(i===0?.02:0),z])});
  expect(Array.from(geometry.getAttribute('bllokuCorner').array).every(x=>x===0)).toBe(true);
  expect(reviewedBllokuCorner({...b,h:b.h+.02})).toBe(false);
  expect(reviewedBllokuCorner({...b,p:[...b.p.slice(1),b.p[0]]})).toBe(false);
  expect(reviewedBllokuCorner({...b,p:[...b.p].reverse()})).toBe(false);
  expect(reviewedBllokuCorner({...b,id:'other'})).toBe(false);
  geometry.dispose();
 });
 it('uses the existing lowest return bay and no other window',()=>{
  const edges=facadeEdges(b.p);
  const marked=edges.flatMap(e=>{
   if(e.length<6||e.length>120)return [];
   const {columns}=windowBayDimensions(e.length,cityFacadeCharacter(b)!);
   return [0,1].flatMap(row=>Array.from({length:columns},(_,j)=>bllokuShutterU(b,e,row,j,columns)>0?[b.p.indexOf(e.a),row,j]:null).filter(Boolean));
  });
  expect(marked).toEqual([[10,0,0]]);
  expect(bllokuShutterU(b,edges[10],0,0,1)).toBe(BLLOKU_SHUTTER_U);
 });
 it('keeps the opaque shutter opt-in to the new city and dark at night',()=>{
  const model=(enabled:boolean)=>{
   const material=installUpperGlass(new T.MeshStandardMaterial(),true,enabled);
   const shader={vertexShader:'#include <common>\n#include <uv_vertex>',
    fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <emissivemap_fragment>',uniforms:{}};
   material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
   const result=[material.customProgramCacheKey(),shader.fragmentShader];
   material.dispose();
   return result;
  };
  expect(model(false)[1]).not.toContain('rollerUV');
  expect(model(true)[1]).toMatch(/rollerUV[\s\S]+paneMask=0\.;[\s\S]+totalEmissiveRadiance\*=paneMask/);
  expect(model(true)[0]).not.toBe(model(false)[0]);
 });
 it('applies the plaster effect only at the marked lower upper-storey band',()=>{
  const material=new T.MeshStandardMaterial();
  installBllokuCornerPlaster(material);
  const shader={vertexShader:'#include <common>\n#include <uv_vertex>',
   fragmentShader:'#include <common>\n#include <map_fragment>',uniforms:{}};
  material.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  expect(shader.fragmentShader).toContain('if(vBllokuCorner.z>.5)');
  expect(shader.fragmentShader).toMatch(/smoothstep\(3\.35,3\.52,y\).*smoothstep\(5\.98,6\.30,y\)/);
  expect(shader.fragmentShader).not.toContain('sampler2D');
  material.dispose();
 });
});
