import {expect,it} from 'vitest';
import {cityBicycleGeometry,bicycleFinish} from './CityBicycle';
it('keeps original indexed parked bicycle topology and the existing recolor mask',()=>{
 const g=cityBicycleGeometry()!,a=g.attributes;
 expect(a.position.count).toBe(3047);
 expect(g.index!.count/3).toBe(3228);
 expect(a.enamel.count).toBe(a.position.count);
 expect(a.cycleFinish.array).toBeInstanceOf(Uint8Array);
 expect(a.cycleFinish.count).toBe(3047);
 for(let i=0;i<a.enamel.count;i++)expect(a.cycleFinish.getX(i)===5).toBe(a.enamel.getX(i)===1);
 for(let i=0;i<g.index!.count;i+=3){
   const value=a.cycleFinish.getX(g.index!.getX(i));
   expect(value).toBe(a.cycleFinish.getX(g.index!.getX(i+1)));
   expect(value).toBe(a.cycleFinish.getX(g.index!.getX(i+2)));
 }
 expect([...new Set(a.cycleFinish.array)].sort()).toEqual([1,2,3,4,5,6]);g.dispose();
});
it('separates matte rubber and chrome using the original one material without new maps',()=>{
 const mat=bicycleFinish(),shader={vertexShader:'#include <color_vertex>\n#include <begin_vertex>',fragmentShader:'#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>'};
 mat.onBeforeCompile(shader as any,{} as any);
 expect(shader.vertexShader).toContain('mix(color.rgb, vColor.rgb, enamel)');
 expect(shader.fragmentShader).toContain('roughnessFactor=.94');
 expect(shader.fragmentShader).toContain('metalnessFactor=.82');
 expect(shader.fragmentShader).not.toMatch(/texture\(|texture2D|sin\(|cos\(/);
 expect(mat.map).toBeNull();expect(mat.normalMap).toBeNull();expect(mat.roughnessMap).toBeNull();mat.dispose();
});
