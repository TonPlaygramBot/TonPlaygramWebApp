import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {expect,it} from 'vitest';
import {WORLD} from './shared/world.mjs';
import {BLLOKU_FRONTAGE_WAY, installBllokuFrontage, markBllokuFrontage, reviewedBllokuFrontage} from './bllokuFrontageFinish';
import {inheritScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';

const building=WORLD.buildings.find(b=>String(b.id)===BLLOKU_FRONTAGE_WAY)!;
const shell=()=>new T.ExtrudeGeometry(new T.Shape(building.p.map(([x,z])=>new T.Vector2(x,-z))),{depth:building.h,bevelEnabled:false}).rotateX(-Math.PI/2);
it('keeps the marked frontage primitive and city batch unchanged',()=>{
 const a=shell(),b=shell();
 const before=['position','normal','uv'].map(n=>a.getAttribute(n).array.slice());
 markBllokuFrontage(a,building);
 markBllokuFrontage(b,{...building,id:'other'});
 const merged=mergeGeometries([a,b]);
 expect(Array.from(merged.getAttribute('bllokuFrontage').array).filter(x=>x!==0)).toHaveLength(54);
 expect(Array.from(b.getAttribute('bllokuFrontage').array).every(x=>x===0)).toBe(true);
 expect(['position','normal','uv'].map(n=>a.getAttribute(n).array)).toEqual(before);
 a.dispose(); b.dispose(); merged.dispose();
});
it('requires the same surveyed footprint ordering and building envelope',()=>{
 expect(reviewedBllokuFrontage(building)).toBe(true);
 expect(reviewedBllokuFrontage({...building,h:building.h+.02})).toBe(false);
 expect(reviewedBllokuFrontage({...building,p:[...building.p].reverse()})).toBe(false);
 expect(reviewedBllokuFrontage({...building,p:[...building.p.slice(1),building.p[0]]})).toBe(false);
});
it('reinstalls exactly once after the asynchronous PBR plaster clone and leaves unrelated clones plain',()=>{
 const raw=new T.MeshStandardMaterial();
 installBllokuFrontage(raw);
 const plated=raw.clone();
 const stock=new T.MeshStandardMaterial();
 const stockClone=stock.clone();
 const apply=(m:T.MeshStandardMaterial)=>{
  const s={vertexShader:'#include <common>\n#include <begin_vertex>',
   fragmentShader:'#include <common>\n#include <color_fragment>',uniforms:{}};
  m.onBeforeCompile(s as never,{} as T.WebGLRenderer);
  return s;
 };
 expect(apply(plated).fragmentShader).not.toContain('vBllokuFrontage');
 plated.map=new T.Texture();
 inheritScopedWallFinish(raw,plated);
 inheritScopedWallFinish(raw,plated);
 inheritScopedWallFinish(stock,stockClone);
 expect(apply(plated).vertexShader).toEqual(apply(raw).vertexShader);
 expect(apply(plated).fragmentShader).toEqual(apply(raw).fragmentShader);
 expect(apply(plated).fragmentShader).toContain('smoothstep(3.39,3.52,y)*(1.-smoothstep(6.20,6.32,y))');
 expect(plated.customProgramCacheKey()).toContain('tirana-blloku-frontage-v1');
 expect(apply(stockClone).fragmentShader).not.toContain('vBllokuFrontage');
 expect(plated.map).toBeInstanceOf(T.Texture);
 plated.map.dispose(); plated.dispose(); raw.dispose(); stock.dispose(); stockClone.dispose();
});
