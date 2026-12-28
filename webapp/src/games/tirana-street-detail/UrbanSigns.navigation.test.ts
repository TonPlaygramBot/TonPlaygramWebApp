import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {EnvironmentMaterialRegistry} from '../tirana-environment/EnvironmentMaterialRegistry';
import {UrbanSigns} from './UrbanSigns';
import {URBAN_SIGNS} from './urbanSignsData.mjs';

afterEach(()=>vi.restoreAllMocks());

function setup(){
 const noop=()=>{};
 const text=vi.fn();
 const ctx={
  createLinearGradient:()=>({addColorStop:noop}),save:noop,restore:noop,translate:noop,scale:noop,
  fillRect:noop,fillText:text,arc:noop,fill:noop,beginPath:noop,moveTo:noop,lineTo:noop,closePath:noop
 };
 vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
 const kinds=[...new Set(URBAN_SIGNS.map(r=>r[3]))];
 const sites=Array.from({length:30},(_,i)=>{
  const row=URBAN_SIGNS.find(r=>r[3]===kinds[i%kinds.length])!;
  return {x:i,z:i,row};
 });
 const near=vi.fn((p:{x:number;z:number},radius:number,n:number)=>
  sites.filter(s=>Math.hypot(p.x-s.x,p.z-s.z)<radius).slice(0,n));
 const signs=new UrbanSigns(near);
 const batches=signs.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
 return {signs,batches,near,text,sites};
}
it('builds grounded three-dimensional signs with a shared atlas and a bare metal back',()=>{
 const {signs,batches,text,sites}=setup();
 signs.update({x:0,z:0});
 expect(batches).toHaveLength(4);
 expect(new Set(batches.map(m=>m.material)).size).toBe(1);
 expect(text.mock.calls.map(([s])=>s).sort()).toEqual(['50','STOP']);
 const matrix=new T.Matrix4();
 for(const mesh of batches){
  const site=sites.find(s=>mesh.name.endsWith(s.row[3]))!;
  mesh.getMatrixAt(0,matrix);
  expect(matrix.elements[12]).toBe(site.x);
  expect(matrix.elements[14]).toBe(site.z);
  expect(matrix.elements[8]).toBeCloseTo(Math.sin(site.row[4]),5);
  expect(matrix.elements[10]).toBeCloseTo(Math.cos(site.row[4]),5);
  mesh.geometry.computeBoundingBox();
  const box=mesh.geometry.boundingBox!;
  expect(box.min.y).toBeLessThan(0);
  expect(box.max.y).toBeGreaterThan(2.9);
  const p=mesh.geometry.getAttribute('position'),uv=mesh.geometry.getAttribute('uv');
  let front=0,back=0;
  for(let i=0;i<p.count;i++){
   // Only the forward enamel carries the artwork. The post and the
   // back sample the same neutral white swatch with metal vertex tints.
   if(p.getZ(i)>.093&&uv.getX(i)!==.5)front++;
   if(p.getZ(i)<.066){expect(uv.getX(i)).toBe(.5);back++;}
  }
  expect(front).toBeGreaterThan(5);
  expect(back).toBeGreaterThan(5);
 }
 signs.dispose();
});

it('tracks street lighting once for all four kinds and limits its response to printed faces',()=>{
 const {signs,batches}=setup();
 const skin=batches[0].material;
 const scene=new T.Scene();
 scene.add(signs.group);
 const register=vi.fn();
 const registry=new EnvironmentMaterialRegistry(scene,register);
 registry.update(0);
 expect(register).toHaveBeenCalledTimes(1);
 expect(register).toHaveBeenCalledWith(skin);
 expect(skin.userData).toMatchObject({environmentLight:'street',nightIntensity:.46});
 expect(skin.emissiveMap).toBe(skin.map);
 expect(skin.emissive.getHex()).toBe(0xffffff);
 const shader={...T.ShaderLib.standard} as Parameters<typeof skin.onBeforeCompile>[0];
 skin.onBeforeCompile(shader,{} as T.WebGLRenderer);
 expect(shader.fragmentShader).toContain('totalEmissiveRadiance*=diffuseColor.rgb*enamel');
 expect(shader.fragmentShader).toContain('step(0.015625,abs(vMapUv.x-0.5))');
 expect(shader.fragmentShader).toContain('roughnessFactor=mix(roughnessFactor,.72,');
 expect(shader.fragmentShader).toContain('metalnessFactor=mix(metalnessFactor,.36,');
 expect(skin.customProgramCacheKey()).toBe('tirana-regulatory-enamel-metal-v2');
 for(const {geometry} of batches){
  const p=geometry.getAttribute('position'),uv=geometry.getAttribute('uv'),n=geometry.getAttribute('normal');
  const mismatches=[];
  for(let i=0;i<p.count;i++){
   const printed=p.getZ(i)>.093&&n.getZ(i)>.999;
   const reflects=Math.abs(uv.getX(i)-.5)>=.015625;
   if(printed!==reflects)mismatches.push(i);
  }
  expect(mismatches).toEqual([]);
 }
 signs.dispose();
 registry.update(3);
 expect(registry.materials.size).toBe(0);
 registry.dispose();
});

it('caps nearby posts, avoids repainting and disposes shared resources once',()=>{
 const {signs,batches,near,text}=setup();
 const count=()=>batches.reduce((n,b)=>n+b.count,0);
 const skin=batches[0].material,map=skin.map!;
 const releases=[skin,map,...batches,...batches.map(b=>b.geometry)].map(o=>vi.spyOn(o,'dispose'));
 signs.update({x:0,z:0},false);
 expect(count()).toBe(24);
 const versions=batches.map(m=>m.instanceMatrix.version);
 signs.update({x:1,z:1},false);
 expect(batches.map(m=>m.instanceMatrix.version)).toEqual(versions);
 signs.update({x:1,z:1},true);
 expect(near).toHaveBeenCalledWith({x:1,z:1},64,12);
 expect(count()).toBe(12);
 expect(text).toHaveBeenCalledTimes(2);
 signs.update({x:160,z:160});
 expect(count()).toBe(0);
 expect(signs.group.visible).toBe(false);
 signs.dispose();signs.dispose();signs.update({x:0,z:0});
 expect(near).toHaveBeenCalledTimes(4);
 for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
});

it('fastens both rear channels inside the existing regulatory plate batches',()=>{
 const {signs,batches}=setup();
 for(const {geometry} of batches){
  const p=geometry.getAttribute('position'),uv=geometry.getAttribute('uv');
  const fasteners=new Set<string>();
  for(let i=0;i<p.count;i++){
   if(p.getZ(i)>-.074)continue;
   expect(uv.getX(i)).toBe(.5);
   expect(Math.abs(p.getX(i))).toBeLessThan(.07);
   fasteners.add([Math.sign(p.getX(i)),Math.sign(p.getY(i)-2.69)].join(','));
  }
  expect(fasteners.size).toBe(4);
  expect(geometry.groups).toHaveLength(0);
 }
 signs.dispose();
});
