import {expect,it} from 'vitest';
import * as T from 'three';
import {Parts,parkGeometry,finishParkEquipmentMaterial,type ParkKit} from './parkEquipment';

const expected:Record<ParkKit,readonly number[]>={bench:[1472,836],rocker:[1410,872],lookout:[3636,2136],swings:[2188,1352]};
it.each(Object.keys(expected) as ParkKit[])('preserves %s original vertex count and triangles, with constant finish per triangle',(kit)=>{
 const geometry=parkGeometry(kit),finish=geometry.getAttribute('parkFinish');
 expect(geometry.attributes.position.count).toBe(expected[kit][0]);
 expect(geometry.index!.count/3).toBe(expected[kit][1]);
 expect(finish.array).toBeInstanceOf(Uint8Array);
 expect(finish.count).toBe(geometry.attributes.position.count);
 for(let i=0;i<geometry.index!.count;i+=3){
  const a=finish.getX(geometry.index!.getX(i));
  expect(a).toBe(finish.getX(geometry.index!.getX(i+1)));
  expect(a).toBe(finish.getX(geometry.index!.getX(i+2)));
 }
 geometry.dispose();
});
it('leaves other users of Parts with their exact original attributes',()=>{
 const p=new Parts();p.box([0,0,0],[1,1,1],0xa56840);const g=p.finish();
 expect(Object.keys(g.attributes).sort()).toEqual(['color','normal','position']);g.dispose();
});
it('separates authored hardware, paint, wood, rubber and stone without map resources',()=>{
 const m=finishParkEquipmentMaterial(new T.MeshStandardMaterial({vertexColors:true,roughness:.76}));
 const shader={vertexShader:'#include <common>\n#include <begin_vertex>',fragmentShader:'#include <common>\n#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>'};
 m.onBeforeCompile(shader as any,{} as any);
 expect(shader.fragmentShader).toContain('roughnessFactor=.96');
 expect(shader.fragmentShader).toContain('metalnessFactor=.65');
 expect(shader.fragmentShader).toContain('dFdx(vParkLocal)');
 expect(shader.fragmentShader).toContain('smoothstep(.4,1.3,footprint)');
 expect(shader.fragmentShader).not.toMatch(/texture2D|texture\(/);
 expect(m.map).toBeNull();expect(m.normalMap).toBeNull();m.dispose();
});
