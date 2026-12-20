import * as T from 'three';
import {expect,it} from 'vitest';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {LANDMARK_DATA} from './landmarkData.mjs';
import {RING_CURTAIN_CLASS,RING_WAY,reviewedRingCurtain} from './RingCurtainGlass';
import {appendBuildingShell,shellGeometry} from '../tirana-neighbourhood/buildingShell';
import {installFacadePhotomaterials} from '../tirana-neighbourhood/facadePhotomaterials';
function shell(host:typeof WORLD.buildings[number],opts:boolean){
 const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[],b={normals:[],uv:[],indices:[]};
 appendBuildingShell(host,p,c,f,w,undefined,b,undefined,opts);
 return shellGeometry(p,c,f,w,b);
}
it('marks exactly the production shell wall vertices without touching indices, positions, roof, or a neighbour',()=>{
 const host=WORLD.buildings.find(x=>String(x.id)===RING_WAY)!;
 const a=shell(host,false),b=shell(host,true),other=shell({...host,id:'other'},true);
 expect(reviewedRingCurtain(host,host.h)).toBe(true);
 for(const attr of ['position','normal','uv','color','cityWindow'])expect(a.getAttribute(attr).array).toEqual(b.getAttribute(attr).array);
 expect(a.index?.array).toEqual(b.index?.array);
 const flags=b.getAttribute('cityFacadeClass');
 const changed=Array.from(flags.array).map((v,i)=>(v%16===RING_CURTAIN_CLASS)?i:-1).filter(i=>i>=0);
 expect(changed).toHaveLength(28);
 for(const i of changed)expect(Math.abs(b.getAttribute('normal').getY(i))).toBe(0);
 expect(Array.from(other.getAttribute('cityFacadeClass').array).some(v=>v%16===15)).toBe(false);
 a.dispose();b.dispose();other.dispose();
});
it('ships the glass shader only in the optical city opt-in and retains an exact surveyed host',()=>{
 const b=LANDMARK_DATA.buildings.find(b=>b.id===RING_WAY)!;
 expect(reviewedRingCurtain(b,b.h)).toBe(true);
 expect(reviewedRingCurtain({...b,p:[...b.p].reverse()},b.h)).toBe(false);
 expect(reviewedRingCurtain(b,35.3)).toBe(false);
 const m=new T.MeshStandardMaterial();
 m.userData.tiranaStreetGlass=true;
 const condition=(review:boolean)=>{
  const r=new T.MeshStandardMaterial();
  r.userData.tiranaStreetGlass=true;
  const mounted=installFacadePhotomaterials(r,undefined,false,undefined,review);
  const shader={vertexShader:'#include <common>\n#include <uv_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <emissivemap_fragment>',uniforms:{}};
  r.onBeforeCompile(shader as never,{} as T.WebGLRenderer);
  mounted.dispose();r.dispose();return shader.fragmentShader;
 };
 expect(condition(true)).toContain('abs(sourceFinish-15.)<.5');
 expect(condition(false)).not.toContain('abs(sourceFinish-15.)<.5');
 m.dispose();
});
