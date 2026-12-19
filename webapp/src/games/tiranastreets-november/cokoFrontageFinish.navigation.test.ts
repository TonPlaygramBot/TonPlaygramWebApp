import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {expect,it} from 'vitest';
import {WORLD} from './shared/world.mjs';
import {COKO_FRONTAGE_WAY,installCokoFrontage,markCokoFrontage,reviewedCokoFrontage} from './cokoFrontageFinish';
import {inheritScopedWallFinish} from '../tirana-street-detail/wallFinishLifecycle';
const footprint=WORLD.buildings.find(b=>String(b.id)===COKO_FRONTAGE_WAY)!;
it('marks three existing Coko street faces in the unchanged merged shell',()=>{
 const shell=()=>new T.ExtrudeGeometry(new T.Shape(footprint.p.map(([x,z])=>new T.Vector2(x,-z))),{depth:footprint.h,bevelEnabled:false}).rotateX(-Math.PI/2);
 const a=shell(), b=shell();
 const before=['position','normal','uv'].map(k=>a.getAttribute(k).array.slice());
 markCokoFrontage(a,footprint); markCokoFrontage(b,{...footprint,id:'another-way'});
 const merged=mergeGeometries([a,b]);const masks=Array.from(merged.getAttribute('cokoFrontage').array);
 expect(masks.filter(x=>x===255)).toHaveLength(6);
 expect(masks.filter(x=>x===128)).toHaveLength(12);
 expect(['position','normal','uv'].map(k=>a.getAttribute(k).array)).toEqual(before);
 a.dispose(); b.dispose(); merged.dispose();
});
it('rejects a changed envelope, different ID, or reordered footprint',()=>{
 expect(reviewedCokoFrontage(footprint)).toBe(true);
 expect(reviewedCokoFrontage({...footprint,id:'different'})).toBe(false);
 expect(reviewedCokoFrontage({...footprint,h:25})).toBe(false);
 expect(reviewedCokoFrontage({...footprint,p:[...footprint.p].reverse()})).toBe(false);
});
it('carries the upper-only fascia through the live plaster replacement',()=>{
 const base=new T.MeshStandardMaterial();
 installCokoFrontage(base);
 const clone=base.clone();
 inheritScopedWallFinish(base,clone);
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>',uniforms:{}};
 clone.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 expect(shader.fragmentShader).toContain('smoothstep(4.40,4.58,y)*(1.-smoothstep(12.68,12.92,y))');
 expect(shader.fragmentShader).toContain('fascia*.86');
 expect(clone.customProgramCacheKey()).toContain(':tirana-coko-frontage-v1');
 base.dispose(); clone.dispose();
});
