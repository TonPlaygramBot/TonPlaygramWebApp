import {expect,it} from 'vitest';
import * as T from 'three';
import {appendBuildingShell,shellGeometry} from './buildingShell';
import {installFacadePhotomaterials} from './facadePhotomaterials';
function render(tags:Record<string,string>,reviewedWall?:number){
 const b={id:'anonymous-ordinary-apartment-test',neighbourhood:true,h:12.8,minHeight:0,p:[[-5,0],[5,0],[5,-4],[-5,-4]],tags,reviewedWall};
 const p:number[]=[],c:number[]=[],f:number[]=[],w:number[]=[],batch={indices:[],normals:[],uv:[]};
 appendBuildingShell(b,p,c,f,w,undefined,batch,0,true);return shellGeometry(p,c,f,w,batch);
}
it('anonymous ordinary residential and apartment surface modes use the existing finer scan class without changing facade low bits',()=>{
 for(const type of ['apartments','residential']){
  const g=render({building:type,'building:levels':'4'}),codes=[...new Set(g.attributes.cityFacadeClass.array)].filter(x=>x!==0);
  expect(codes.length).toBeGreaterThan(0);
  expect(codes.every(v=>v%16===4&&v>=128)).toBe(true);
  expect(g.attributes.cityWindow.count).toBe(g.attributes.position.count);g.dispose();
 }
});
it('retains explicit tagged material and excludes ordinary-shaped operator/name/known exterior records from the scan',()=>{
 for(const tags of [{building:'apartments','building:levels':'4',operator:'anonymous-control'},{building:'apartments','building:levels':'4',name:'anonymous-control'},{building:'apartments','building:levels':'4','building:colour':'#c4b6a3'}]){
  const g=render(tags as any);expect([...g.attributes.cityFacadeClass.array].every(v=>v<128)).toBe(true);g.dispose();
 }
 const g=render({building:'apartments','building:levels':'4'},0xaabbcc);expect([...g.attributes.cityFacadeClass.array].every(v=>v<128)).toBe(true);g.dispose();
});
it('preserves the painted plaster scan exception but excludes it from ordinary ground trim',()=>{
 const mat=new T.MeshStandardMaterial(),ownership=installFacadePhotomaterials(mat,undefined,false,undefined,true);
 const shader={uniforms:{},vertexShader:'#include <common>\n#include <uv_vertex>',fragmentShader:'#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <normal_fragment_maps>'};
 mat.onBeforeCompile(shader as any,{} as any);
 expect(shader.fragmentShader).toContain('(abs(sourceFinish-6.)<.5 || abs(sourceFinish-4.)<.5 || paintedPlaster) && vCityPlasterMode>1.5 && cityOrdinaryPlasterReady>.5');
 expect(shader.fragmentShader).toContain('bool paintedPlaster = sourceFinish==9. && vCityPlasterMode>1.5;');
 expect(shader.fragmentShader).toContain('(lowTrim || streetBase) && useOrdinaryPlaster && !paintedPlaster && !entryFace');
 expect(shader.fragmentShader).toContain('useOrdinaryPlaster&&plasterPane<.5');
 ownership.dispose();mat.dispose();
});
