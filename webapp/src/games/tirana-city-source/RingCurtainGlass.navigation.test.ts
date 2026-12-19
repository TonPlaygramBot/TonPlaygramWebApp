import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {LANDMARK_DATA} from './landmarkData.mjs';
import {RING_GLASS_KEY,RING_WAY,reviewedRingCurtain} from './RingCurtainGlass';
it('keeps Ring’s original mesh and authored grid and scopes one material to its glass',()=>{
 const ids=new Set([RING_WAY]);
 const stock=new ReferenceFacades(WORLD,ids);
 const next=new ReferenceFacades(WORLD,ids,{ringGlass:true});
 const meshes=(f:ReferenceFacades)=>{
  const list:T.Mesh[]=[];
  f.group.traverse(o=>{if(o instanceof T.Mesh)list.push(o)});
  return list;
 };
 const before=meshes(stock),after=meshes(next);
 expect(after.length).toBeGreaterThan(0);
 expect(after.map(m=>m.geometry.getAttribute('position').array)).toEqual(before.map(m=>m.geometry.getAttribute('position').array));
 expect(after.map(m=>m.geometry.index?.array)).toEqual(before.map(m=>m.geometry.index?.array));
 expect(after.map(m=>(m.material as T.Material).customProgramCacheKey().includes(RING_GLASS_KEY)).filter(Boolean)).toHaveLength(1);
 const glass=after.find(m=>(m.material as T.Material).customProgramCacheKey().includes(RING_GLASS_KEY))!.material as T.MeshStandardMaterial;
 expect(glass.transparent).toBe(false);
 expect(glass.roughness).toBe(.31);
 expect(glass.userData.environmentWindow).toBeUndefined();
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>',uniforms:{} as Record<string,{value:number}>};
 glass.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 expect(shader.fragmentShader).toContain('reflect(-eye,normal)');
 next.update({x:-1220,z:-490},false,1);
 expect(shader.uniforms.ringNight.value).toBe(1);
 next.update({x:-1220,z:-490},false,0);
 expect(shader.uniforms.ringNight.value).toBe(0);
 stock.dispose();next.dispose();
});
it('requires the exact archived seven-point Ring Center outline',()=>{
 const b=LANDMARK_DATA.buildings.find(b=>b.id===RING_WAY)!;
 expect(reviewedRingCurtain(b,b.h)).toBe(true);
 expect(reviewedRingCurtain({...b,p:[...b.p].reverse()},b.h)).toBe(false);
 expect(reviewedRingCurtain(b,35.3)).toBe(false);
});
