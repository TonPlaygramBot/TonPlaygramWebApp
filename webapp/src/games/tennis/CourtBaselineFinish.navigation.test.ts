// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {courtTexture} from './stadium';
import {installCourtBaselineFinish,courtWearSurface,COURT_WEAR_DEPTH} from './courtBaselineFinish';

it('keeps the same grain size, texture repeat and allocation while removing baked baseline stripes only for the WebGL court',()=>{
 const mockCanvas=()=>{
  const scuffs:number[]=[];
  const ctx={
   fillStyle:'',strokeStyle:'',lineWidth:0,fillRect:vi.fn(),beginPath:vi.fn(),
   ellipse:vi.fn(),stroke:vi.fn(),moveTo:(_x:number,y:number)=>scuffs.push(y),
   lineTo:vi.fn()
  };
  return {canvas:{width:0,height:0,getContext:()=>ctx},ctx,scuffs};
 };
 const made:ReturnType<typeof mockCanvas>[]=[];
 vi.stubGlobal('document',{createElement:()=>{const next=mockCanvas();made.push(next);return next.canvas;}});
 try{
  for(const surface of ['hard','clay','grass'] as const){
   const legacy=courtTexture(surface,false,true)!;
   const webgl=courtTexture(surface,false,false)!;
   const surround=courtTexture(surface,true)!;
   const [a,b,c]=made.slice(-3);
   expect(a.scuffs.length).toBe(1120);
   expect(b.scuffs).toHaveLength(0);expect(c.scuffs).toHaveLength(0);
   expect(b.ctx.fillRect.mock.calls).toEqual(a.ctx.fillRect.mock.calls);
   expect(b.canvas.width).toBe(512);expect(b.canvas.height).toBe(512);
   expect(webgl.repeat.toArray()).toEqual(legacy.repeat.toArray());
   expect(webgl.repeat.toArray()).toEqual([1,2]);
   expect(webgl.anisotropy).toBe(legacy.anisotropy);
   expect(webgl.colorSpace).toBe(legacy.colorSpace);
   legacy.dispose();webgl.dispose();surround.dispose();
  }
 }finally{vi.unstubAllGlobals();}
});

it('binds wear to untransformed top-face UV at both ends without texture sampling, and updates surface choice without recompiling',()=>{
 const m=new T.MeshStandardMaterial({roughness:.91});
 const texture=new T.Texture();m.map=texture;
 const finish=installCourtBaselineFinish(m),key=m.customProgramCacheKey(),compile=m.onBeforeCompile;
 const shader={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 m.onBeforeCompile(shader,{} as T.WebGLRenderer);
 expect(shader.vertexShader).toContain('vCourtWear=vec3(uv,step(.9,normal.y));');
 expect(shader.fragmentShader).toContain('min(vCourtWear.y,1.-vCourtWear.y)*23.77');
 expect(shader.fragmentShader).toContain('insideSingles*(1.-smoothstep(.45,2.4,fromBaseline))');
 expect(shader.fragmentShader).toContain('if(playWear>0.)');
 expect(shader.fragmentShader).toContain('1.-smoothstep(.018,.095,max(footprint.x,footprint.y))');
 expect(shader.fragmentShader).toContain('#include <map_fragment>');
 expect(shader.fragmentShader).toContain('#include <normal_fragment_maps>');
 const taps=(s:string)=>s.match(/texture(?:2D|Cube)\(/g)?.length??0;
 expect(taps(shader.fragmentShader)).toBe(taps(T.ShaderLib.standard.fragmentShader));
 const uniform=shader.uniforms.courtWearSurface;
 for(const surface of ['hard','grass','clay','hard'] as const){
  finish.select(surface);
  expect(uniform.value).toBe(courtWearSurface(surface));
  expect(m.customProgramCacheKey()).toBe(key);expect(m.onBeforeCompile).toBe(compile);
 }
 expect(COURT_WEAR_DEPTH).toBeLessThan(23.77/4);
 expect(m.map).toBe(texture);expect(m.roughness).toBe(.91);
 m.dispose();texture.dispose();
});
