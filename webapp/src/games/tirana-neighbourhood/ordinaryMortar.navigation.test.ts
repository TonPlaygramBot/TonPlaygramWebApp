import {expect,it} from 'vitest';
import * as T from 'three';
import {installFacadePhotomaterials} from './facadePhotomaterials';
import {upperWallReliefGLSL} from './upperWallRelief';

// Independent numerical integration of the smooth strip's screen coverage.
// It verifies that the GLSL normalization term restores physical width at
// progressively coarser pixels without changing the existing resolved case.
const clamp=(x:number)=>Math.min(1,Math.max(0,x));
const legacy=(p:number,r:number,a:number)=>{
 const t=clamp((Math.abs(p)-r+a)/(2*a));
 return 1-t*t*(3-2*t);
};
const normalized=(p:number,r:number,a:number)=>{
 if(a<=r)return legacy(p,r,a);
 const ratio=r/a,t=.5*(1-ratio),integral=2*(.5-t+t*t*t*(1-.5*t));
 return legacy(p,r,a)*clamp(ratio/integral);
};
function integrate(fn:(p:number,r:number,a:number)=>number,r:number,a:number,phase:number){
 const n=10000,step=2*(r+a)/n;
 let sum=0;
 for(let i=0;i<n;i++)sum+=fn(-r-a+(i+phase)*step,r,a)*step;
 return sum;
}
it('restores physical coverage of subpixel mortar without thickening it or altering resolved trim',()=>{
 for(const r of [.009,.035])for(const ratio of [.25,.5,1,1.2,2,5,10,20]){
  const a=r*ratio;
  expect(integrate(normalized,r,a,.37)).toBeCloseTo(2*r,6);
  expect(integrate(normalized,r,a,.81)).toBeCloseTo(2*r,6);
  if(a<=r)for(const p of [0,r/2,r,r+a])expect(normalized(p,r,a)).toBe(legacy(p,r,a));
  else expect(integrate(legacy,r,a,.37)).toBeGreaterThan(2*r);
 }
 expect(integrate(legacy,.009,.18,.5)/(2*.009)).toBeGreaterThan(4);
});
it('installs mortar normalization only on existing ordinary-plaster ground skirts, with same four map samplers',()=>{
 const wall=new T.MeshStandardMaterial();
 const release=installFacadePhotomaterials(wall,undefined,false,undefined,true);
 try{
  const shader={...T.ShaderLib.standard,uniforms:{}};
  wall.onBeforeCompile(shader as Parameters<typeof wall.onBeforeCompile>[0],{} as T.WebGLRenderer);
  expect(shader.fragmentShader).toContain('bool ordinaryMortar=abs(sourceFinish-6.)<.5 && vCityPlasterMode>1.5;');
  expect(shader.fragmentShader).toContain('mod(finish,16.),ordinaryMortar);');
  expect(shader.fragmentShader).toContain('if(aa<=radius)return resolved;');
  expect(upperWallReliefGLSL).toContain('max(trimStrip(seam.x,.009,jointAA.x),trimStrip(seam.y,.035,jointAA.y))');
  expect(shader.fragmentShader.match(/uniform sampler2D city\w+;/g)).toHaveLength(4);
  expect(upperWallReliefGLSL.match(/ordinaryMortarStrip\(/g)).toHaveLength(3);
 }finally{release.dispose();wall.dispose();}
});
