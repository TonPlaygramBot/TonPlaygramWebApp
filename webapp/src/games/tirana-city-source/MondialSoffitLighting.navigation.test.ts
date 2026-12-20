import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {MONDIAL_SOFFIT_KEY,MONDIAL_WAY,reviewedMondial} from './MondialSoffitLighting';

it('keeps the exact reference shell and pass count and scopes the night only plaster treatment',()=>{
 const ids=new Set([MONDIAL_WAY]);
 const before=new ReferenceFacades(WORLD,ids);
 const after=new ReferenceFacades(WORLD,ids,{mondialLighting:true});
 const meshes=(f:ReferenceFacades)=>{
  const items:T.Mesh[]=[];
  f.group.traverse(o=>{if(o instanceof T.Mesh)items.push(o)});
  return items;
 };
 const old=meshes(before),now=meshes(after);
 expect(now.length).toBeGreaterThan(0);
 expect(now.length).toBe(old.length);
 expect(now.map(m=>m.geometry.getAttribute('position').array)).toEqual(old.map(m=>m.geometry.getAttribute('position').array));
 const refs=now.filter(m=>(m.material as T.Material).customProgramCacheKey().includes(MONDIAL_SOFFIT_KEY));
 expect(refs).toHaveLength(1);
 const m=refs[0].material as T.MeshStandardMaterial;
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <emissivemap_fragment>',uniforms:{} as Record<string,{value:number}>};
 m.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
 expect(shader.uniforms.mondialNight.value).toBe(0);
 after.update({x:-1345,z:65},false,.2);
 expect(shader.uniforms.mondialNight.value).toBe(0);
 after.update({x:-1345,z:65},false,1);
 expect(shader.uniforms.mondialNight.value).toBe(1);
 expect(shader.fragmentShader).toContain('mondialNight>0.');
 after.update({x:-1345,z:65},false,0);
 expect(shader.uniforms.mondialNight.value).toBe(0);
 before.dispose();after.dispose();
});

it('does not assume an existing Hotel name or way ID identifies a revised footprint',()=>{
 const b=WORLD.buildings.find(b=>String(b.id)===MONDIAL_WAY)!;
 expect(reviewedMondial(b,b.h)).toBe(true);
 expect(reviewedMondial({...b,id:'other'},b.h)).toBe(false);
 expect(reviewedMondial({...b,p:[...b.p].reverse()},b.h)).toBe(false);
 expect(reviewedMondial(b,b.h+.2)).toBe(false);
});
