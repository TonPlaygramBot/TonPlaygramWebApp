import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {UpperShades} from './UpperShades';

it('marks only existing canvas fabric, retains fold animation and shares one material',()=>{
 const group=new T.Group(),shades=new UpperShades(group);
 const [canvas,timber]=group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 const material=canvas.material;
 try{
  expect(timber.material).toBe(material);
  expect(canvas.geometry.getAttribute('position').count/3).toBe(145);
  expect(timber.geometry.getAttribute('position').count/3).toBe(100);
  expect(canvas.instanceMatrix.count).toBe(30);
  expect(timber.instanceMatrix.count).toBe(24);
  const cloth=canvas.geometry.getAttribute('shadeCloth'),uv=canvas.geometry.getAttribute('uv');
  let total=0;
  for(let i=0;i<cloth.count;i++){
   const flag=cloth.getX(i);expect([0,1]).toContain(flag);
   if(flag){total++;expect(uv.getY(i)).toBe(1)}
  }
  expect(total).toBe(363);
  expect(Array.from(timber.geometry.getAttribute('shadeCloth').array).every(v=>v===0)).toBe(true);
  const shader={...T.ShaderLib.standard} as Parameters<typeof material.onBeforeCompile>[0];
  material.onBeforeCompile(shader,{} as T.WebGLRenderer);
  expect(shader.vertexShader).toContain('if(uv.x<.5)vColor.xyz=color.xyz;');
  expect(shader.vertexShader).toContain('if(uv.y>.5)transformed.yz=mix(vec2(.86,.2),transformed.yz,extension)');
  expect(shader.fragmentShader).toContain('threadDetail=1.-smoothstep(.22,.75,threadPixel)');
  expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.91,clothMask)');
  expect(material.customProgramCacheKey()).toBe('Tirana:upper-shades-v2-cloth');
  const disposed=vi.fn();material.addEventListener('dispose',disposed);
  shades.dispose();expect(disposed).toHaveBeenCalledTimes(1);expect(group.children).toHaveLength(0);
 }catch(e){shades.dispose();throw e;}
});
