import {expect,it} from 'vitest';
import * as T from 'three';
import {earthTexturePixels,SidewalkTreeSoil,TREE_PAVER_COURSE} from './sidewalkTreeSoil';
import {installTreeSoilRelief} from './treeSoilMaterial';

it('packs deterministic colour and height into the original 128 pixel RGBA allocation',()=>{
 const original=earthTexturePixels(),packed=earthTexturePixels(true);
 expect(packed.size).toBe(original.size);
 expect(packed.data.byteLength).toBe(128*128*4);
 expect(packed.data).toEqual(earthTexturePixels(true).data);
 const values=new Set<number>();let changed=0,inside=0,seam=0,edges=0,interior=0;
 const alpha=(x:number,y:number)=>packed.data[(x+y*128)*4+3];
 for(let y=0;y<128;y++)for(let x=0;x<128;x++){
  const i=(y*128+x)*4;
  values.add(alpha(x,y));
  if(packed.data[i]!==original.data[i])changed++;
  if(x<127){inside+=Math.abs(alpha(x+1,y)-alpha(x,y));interior++;}
  else{seam+=Math.abs(alpha(0,y)-alpha(x,y));edges++;}
  if(y<127){inside+=Math.abs(alpha(x,y+1)-alpha(x,y));interior++;}
  else{seam+=Math.abs(alpha(x,0)-alpha(x,y));edges++;}
 }
 expect(values.size).toBeGreaterThan(80);
 expect(changed).toBeGreaterThan(10000);
 expect(seam/edges).toBeLessThan(inside/interior*1.35);
});

it('retains opaque coverage, bitmap reuse and the existing shader hooks',()=>{
 const mat=new T.MeshStandardMaterial();
 let previousCalled=false;
 mat.onBeforeCompile=()=>{previousCalled=true;};
 mat.customProgramCacheKey=()=>'source';
 installTreeSoilRelief(mat);
 const shader={...T.ShaderLib.standard,uniforms:{}};
 mat.onBeforeCompile(shader as Parameters<typeof mat.onBeforeCompile>[0],{} as T.WebGLRenderer);
 expect(previousCalled).toBe(true);
 expect(shader.vertexShader).toBe(T.ShaderLib.standard.vertexShader);
 expect(mat.customProgramCacheKey()).toBe('source:tree-soil-relief-v1');
 expect(shader.fragmentShader).toContain('soilHeight=sampledDiffuseColor.a*.018;');
 expect(shader.fragmentShader).toContain('diffuseColor.a=soilOpacity;');
 expect(shader.fragmentShader).toContain('float soilDetail=1.-smoothstep(.007,.028,soilPixel);');
 expect(shader.fragmentShader).toContain('soilGradient*=min(1.,.55/');
 expect(shader.fragmentShader).not.toContain('texture2D(');
 expect(Object.keys(shader.uniforms)).toHaveLength(0);
 mat.dispose();
});

it('uses the packed material only on two accepted soil cores, preserving donor areas and shared memory',()=>{
 const layer=new SidewalkTreeSoil([{id:'fixture-a',x:10,z:10,crown:2},{id:'fixture-b',x:14,z:10,crown:2}]);
 const root=new T.Group(),geometry=new T.BufferGeometry();
 const points=[8,9,8,11,16,9,16,9,8,11,16,11];
 geometry.setAttribute('position',new T.Float32BufferAttribute(points.flatMap((x,i)=>i%2?[]:[x,.2+.01*x+.02*points[i+1],points[i+1]]),3));
 layer.setRimMaterial(()=>new T.MeshStandardMaterial());
 const collector=layer.collector('0:0');for(const _ of collector.capture(geometry,[8,9,16,11])){}
 layer.commit('0:0',root,collector.fragments);
 expect(layer.coverage()).toEqual({centers:2,beds:2});
 const soil=root.children.find(x=>x.userData.treeSoilCenters) as T.Mesh;
 const rim=root.children.find(x=>x.userData.treeSoilRim) as T.Mesh;
 const material=soil.material as T.MeshStandardMaterial;
 expect(material.transparent).toBe(false);
 if(!(material.map instanceof T.DataTexture) || !material.map.image.data)throw new Error("Expected a packed soil data texture");
 expect(material.map.image.data).toEqual(earthTexturePixels(true).data);
 expect(material.roughness).toBe(.97);
 expect(material.map.image.data.byteLength).toBe(65536);
 expect((rim.material as T.MeshStandardMaterial).map).toBeNull();
 expect(layer.coverage().beds).toBe(2);
 for(const mesh of [soil,rim]){
  const p=mesh.geometry.getAttribute('position');let area=0;
  for(let i=0;i<p.count;i+=3){
   for(let j=i;j<i+3;j++)expect(p.getY(j)).toBeCloseTo(.2+.01*p.getX(j)+.02*p.getZ(j),5);
   area+=Math.abs((p.getX(i+1)-p.getX(i))*(p.getZ(i+2)-p.getZ(i))-(p.getX(i+2)-p.getX(i))*(p.getZ(i+1)-p.getZ(i)))*.5;
  }
  expect(area).toBeCloseTo(mesh===soil?2*.98*.98:2*((.98+2*TREE_PAVER_COURSE)**2-.98**2),5);
 }
 layer.dispose();geometry.dispose();expect(root.children).toHaveLength(0);
});
