import {expect,it} from 'vitest';
import * as T from 'three';
import {WindowSills} from './WindowSills';
import type {RoofEdge,Sill} from './rooflineLayout';
const sill=(x:number,design:0|1):Sill=>({x,z:0,y:1.8,width:1.4,height:1.6,yaw:0,tint:0x39524e,design});
const edge=(x:number,gate?:boolean):RoofEdge=>({x,z:0,y:3,width:2,height:1,yaw:0,tint:0xc2ae97,profile:0,ordinarySurface:gate,shades:[],sills:[sill(x,0),sill(x,1)]});
it('preserves mesh topology and bounded shared attributes for existing sill designs',()=>{
 const group=new T.Group(),layer=new WindowSills(group),meshes=group.children as T.InstancedMesh[];
 expect(meshes).toHaveLength(2);
 expect(meshes.map(m=>m.geometry.attributes.position.count)).toEqual([642,1032]);
 expect(meshes.map(m=>m.geometry.attributes.sillOrdinary.count)).toEqual([24,13]);
 for(const m of meshes){
   const a=m.geometry.attributes;
   expect(a.sillSurface.array).toBeInstanceOf(Uint8Array);
   expect(a.sillSurface.count).toBe(a.paint.count);
   for(let i=0;i<a.sillSurface.count;i+=3){
     expect(a.sillSurface.getX(i)).toBe(a.sillSurface.getX(i+1));expect(a.sillSurface.getX(i)).toBe(a.sillSurface.getX(i+2));
   }
 }
 expect(meshes[0].material).toBe(meshes[1].material);
 layer.dispose();expect(group.children).toHaveLength(0);
});
it('carries ordinary and unknown selection through nearest sorting and resets recycled slots',()=>{
 const group=new T.Group(),layer=new WindowSills(group),meshes=group.children as T.InstancedMesh[];
 layer.update([edge(3,true),edge(1,false),edge(2)],{x:0,z:5},false);
 for(const m of meshes){expect(m.count).toBe(3);expect(Array.from(m.geometry.attributes.sillOrdinary.array).slice(0,3)).toEqual([0,0,1]);expect([m.instanceMatrix.array[12],m.instanceMatrix.array[28],m.instanceMatrix.array[44]]).toEqual([1,2,3]);}
 layer.update([edge(3,true)],{x:0,z:5},false);
 for(const m of meshes)expect(m.geometry.attributes.sillOrdinary.getX(0)).toBe(1);
 layer.update([edge(3)],{x:0,z:5},true);
 for(const m of meshes){expect(m.count).toBe(1);expect(m.geometry.attributes.sillOrdinary.getX(0)).toBe(0);}
 layer.dispose();
});
it('uses no texture resources and explicitly gates every changed shader response',()=>{
 const group=new T.Group(),layer=new WindowSills(group),m=(group.children[0] as T.InstancedMesh).material as T.MeshStandardMaterial;
 const shader={vertexShader:'#include <common>\n#include <color_vertex>\n#include <begin_vertex>',fragmentShader:'#include <color_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>'};
 m.onBeforeCompile(shader as any,{} as any);
 expect(shader.vertexShader).toContain('if(paint<.5)vColor.xyz=color.xyz;');
 expect(shader.fragmentShader.match(/vSillOrdinary>.5/g)).toHaveLength(4);
 expect(shader.fragmentShader).toContain('smoothstep(.4,1.4,footprint)');
 expect(shader.fragmentShader).not.toMatch(/texture2D|texture\(/);
 expect(m.map).toBeNull();expect(m.normalMap).toBeNull();expect(m.roughnessMap).toBeNull();layer.dispose();
});
