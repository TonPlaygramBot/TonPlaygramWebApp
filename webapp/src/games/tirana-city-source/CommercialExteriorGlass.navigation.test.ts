// @vitest-environment node
import * as T from 'three';
import {expect,test} from 'vitest';
import {commercialGlassMaterial,etcDowntownPane} from './CommercialExteriorGlass';

test('only the original ETC glass and Downtown glass pane palette opts in',()=>{
 const styles=['etc','downtown-one','toptani','plaza','finance','ordinary','taivani'];
 const colours=[0x345663,0x435c68,0x355565,0x3f6370,0x28434a,0x365867,0x354349,0x48605f,0x425864,0xe4e5de,0x97754e];
 for(const style of styles)for(const color of colours){
  const expected=style==='etc'?[0x345663,0x435c68].includes(color):
     style==='downtown-one'&&[0x355565,0x3f6370].includes(color);
  expect(etcDowntownPane(style,color)).toBe(expected);
 }
});
test('commercial pane reuses the original colour, dielectric finish and shared day/night reflection shader',()=>{
 const night={value:0};
 for(const color of [0x345663,0x435c68,0x355565,0x3f6370]){
  const m=commercialGlassMaterial(color,night);
  try{
   expect(m.color.getHex()).toBe(color);
   expect(m.roughness).toBe(.24);expect(m.metalness).toBe(0);
   expect(m.map).toBeNull();expect(m.envMap).toBeNull();
   expect(m.emissive.getHex()).toBe(0);expect(m.transparent).toBe(false);
   expect(m.userData.environmentWindow).toBeUndefined();
   expect(m.customProgramCacheKey()).toBe('tirana-commercial-exterior-glazing-v1');
   const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];
   m.onBeforeCompile(shader,{} as T.WebGLRenderer);
   expect(shader.uniforms.tiranaCommercialGlassNight).toBe(night);
   expect(shader.fragmentShader).toContain('#ifndef USE_ENVMAP');
   expect(shader.fragmentShader).toContain('reflectedLight.indirectSpecular+=');
   night.value=1;expect(shader.uniforms.tiranaCommercialGlassNight.value).toBe(1);
  }finally{m.dispose();}
 }
});
