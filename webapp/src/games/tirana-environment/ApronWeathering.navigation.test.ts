// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {apronWeathering} from './apronWeathering';
import {PavementAprons} from './PavementAprons';

const makeMaterial=()=>{const m=new T.MeshStandardMaterial({color:0xd7d2c6,roughness:.95});m.name='Tirana PBR:concrete_pavement';return m;};
it('only adds metre-space color and roughness response, preserving the existing PBR channels and no-map fallback',()=>{
 const m=makeMaterial();
 const compiled={...T.ShaderLib.standard,uniforms:{}} as Parameters<typeof m.onBeforeCompile>[0];
 const map=new T.Texture(),normal=new T.Texture(),roughness=new T.Texture();
 m.map=map;m.normalMap=normal;m.roughnessMap=roughness;
 const color=m.color.clone(),normalStrength=m.normalScale.clone(),baseRoughness=m.roughness;
 apronWeathering(m);
 const key=m.customProgramCacheKey(),compile=m.onBeforeCompile;
 apronWeathering(m);
 expect(m.onBeforeCompile).toBe(compile);
 expect(key).toContain('tirana-apron-mineral-v1');
 m.onBeforeCompile(compiled,{} as T.WebGLRenderer);
 expect(compiled.vertexShader).toContain('vApronMetres=position.xz');
 expect(compiled.fragmentShader).toContain('floor(vApronMetres.y*2.)');
 expect(compiled.fragmentShader).toContain('floor(vApronMetres.x+.5*mod(slabRow,2.))');
 expect(compiled.fragmentShader).toContain('1.-smoothstep(.055,.28,max(footprint.x,footprint.y))');
 expect(compiled.fragmentShader).toContain('#include <color_fragment>\n        #ifdef USE_MAP');
 expect(compiled.fragmentShader).toContain('#include <roughnessmap_fragment>\n        #ifdef USE_MAP');
 expect(compiled.fragmentShader).toContain('#include <normal_fragment_maps>');
 expect(compiled.fragmentShader).toContain('#include <map_fragment>');
 const taps=(str:string)=>str.match(/texture(?:2D|Cube)\(/g)?.length??0;
 expect(taps(compiled.fragmentShader)).toBe(taps(T.ShaderLib.standard.fragmentShader));
 expect(m.map).toBe(map);expect(m.normalMap).toBe(normal);expect(m.roughnessMap).toBe(roughness);
 expect(m.color.equals(color)).toBe(true);expect(m.normalScale.equals(normalStrength)).toBe(true);
 expect(m.roughness).toBe(baseRoughness);m.dispose();
});

it('the real apron layer keeps all geometry, UVs and selection unchanged; untextured or unrelated materials are untouched',()=>{
 const rect=(x:number,z:number,X:number,Z:number)=>[[x,z],[X,z],[X,Z],[x,Z]];
 const world={buildings:[{p:rect(8059,8010,8078,8030),h:24},{p:rect(8082,8010,8100,8030),h:24}]};
 const original=makeMaterial();original.name='control';
 const finished=makeMaterial();
 const before=new PavementAprons(world,original),after=new PavementAprons(world,finished);
 try{
  for(const layer of [before,after]){
   layer.update({x:8080,z:8020},0);
   layer['jobs'].run(1e5,1e4,()=>0);
   layer.group.updateMatrixWorld(true);
  }
  expect(finished.userData.apronWeathering).toBe(true);
  expect(original.userData.apronWeathering).toBeUndefined();
  expect(before.group.children.length).toBeGreaterThan(0);
  expect(after.group.children.length).toBe(before.group.children.length);
  for(let i=0;i<before.group.children.length;i++){
   const a=(before.group.children[i] as T.Mesh).geometry,b=(after.group.children[i] as T.Mesh).geometry;
   for(const key of ['position','uv','normal']) expect(b.attributes[key].array).toEqual(a.attributes[key].array);
   expect(b.index?.array).toEqual(a.index?.array);
  }
 }finally{before.dispose();after.dispose();original.dispose();finished.dispose();}
},30000);
