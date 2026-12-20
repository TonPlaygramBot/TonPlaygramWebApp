import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from './shared/world.mjs';
import {AgedHousingLayer} from '../tirana-city-source/AgedHousingLayer';
import {AGED_HOUSING} from '../tirana-city-source/housingRegistry.mjs';
import {installSamiLana,markSamiLana,reviewedSamiLana} from './samiLanaFinish';
import {inheritScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

it('retains both exact existing wall geometries and leaves opposite faces unmarked',()=>{
 for(const [id,code,count] of [['414668129',255,24]] as const){
  const b=WORLD.buildings.find(b=>String(b.id)===id)!;
  const g=new T.ExtrudeGeometry(new T.Shape(b.p.map(([x,z])=>new T.Vector2(x,-z))),{depth:b.h,bevelEnabled:false}).rotateX(-Math.PI/2);
  const snap=['position','normal','uv'].map(n=>g.getAttribute(n).array.slice());
  expect(reviewedSamiLana(b)).toBe(true);
  markSamiLana(g,b);
  expect(Array.from(g.getAttribute('samiLanaFinish').array).filter(x=>x!==0)).toEqual(Array(count).fill(code));
  expect(reviewedSamiLana({...b,p:[...b.p].reverse()})).toBe(false);
  expect(reviewedSamiLana({...b,h:b.h+.01})).toBe(false);
  expect(['position','normal','uv'].map(n=>g.getAttribute(n).array)).toEqual(snap);
  g.dispose();
 }
});
it('retains the one registered tower hook after plaster replacement',()=>{
 const source=new T.MeshStandardMaterial();
 installSamiLana(source);
 const copy=source.clone();
 inheritScopedWallFinish(source,copy);
 inheritScopedWallFinish(source,copy);
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>',uniforms:{}};
 copy.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 expect(shader.fragmentShader.match(/if\(vSamiLanaFinish.w>.8\)/g)).toHaveLength(1);
 expect(copy.customProgramCacheKey()).toMatch(/sami-lana-reviewed-v1$/);
 source.dispose();copy.dispose();
});

it('marks only the real Someg wall owner above retail at render time',()=>{
 const host=AGED_HOUSING.find(b=>String(b.id)==='256328728')!;
 expect(reviewedSamiLana(host)).toBe(true);
 const original=new AgedHousingLayer([host],false);
 const revised=new AgedHousingLayer([host],false,undefined,true);
 original.update(0,host);
 revised.update(0,host);
 const raw=original.group.children[0].children[0] as T.Mesh;
 const paint=revised.group.children[0].children[0] as T.Mesh;
 const attr=paint.geometry.getAttribute('housingWash');
 const before=raw.geometry.getAttribute('housingWash');
 expect(Array.from({length:attr.count},(_,i)=>attr.getW(i)).filter(x=>x>9000)).toHaveLength(6);
 expect(Array.from({length:before.count},(_,i)=>before.getW(i)).every(x=>x<9000)).toBe(true);
 expect(paint.geometry.getAttribute('position').array).toEqual(raw.geometry.getAttribute('position').array);
 expect(revised.group.children[0].children.length).toBe(original.group.children[0].children.length);
 original.dispose();revised.dispose();
});
