import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from './shared/world.mjs';
import {installBllokuFrontage} from './bllokuFrontageFinish';
import {installSamiLana,markSamiLana,reviewedSamiLana} from './samiLanaFinish';
import {inheritScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

it('retains both exact existing wall geometries and leaves opposite faces unmarked',()=>{
 for(const [id,code,count] of [['414668129',255,24],['256328728',128,6]] as const){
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
it('preserves both distinct registered hooks sharing a city palette after plaster replacement',()=>{
 const source=new T.MeshStandardMaterial();
 installBllokuFrontage(source);
 installSamiLana(source);
 const copy=source.clone();
 inheritScopedWallFinish(source,copy);
 inheritScopedWallFinish(source,copy);
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>',uniforms:{}};
 copy.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 expect(shader.fragmentShader.match(/if\(vSamiLanaFinish.w>.1\)/g)).toHaveLength(1);
 expect(shader.fragmentShader.match(/if\(vBllokuFrontage.w>.5\)/g)).toHaveLength(1);
 expect(copy.customProgramCacheKey()).toMatch(/tirana-blloku-frontage-v1:sami-lana-reviewed-v1$/);
 source.dispose();copy.dispose();
});
