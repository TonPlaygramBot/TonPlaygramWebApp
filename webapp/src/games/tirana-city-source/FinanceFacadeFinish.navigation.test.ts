// @vitest-environment node
import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {ReferenceFacades} from './ReferenceFacades';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {financeFinishKind,financeFinishMaterial,financeFinishTile,isMinistryPaintFinish,ministryPaintRoughness} from './FinanceFacadeFinish';

const ways=new Set(['460695437','460695962']);
const meshes=(facade:ReferenceFacades)=>facade.group.children
 .filter(child=>ways.has(child.userData.osmWay)).flatMap(child=>child.children) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];

test('both existing finance façades keep the same positions, palette, bays and draw count',()=>{
 const before=new ReferenceFacades(undefined,ways);
 const after=new ReferenceFacades(undefined,ways,{financeFinish:true});
 try{
   const a=meshes(before),b=meshes(after);
   expect(a.length).toBeGreaterThan(0);
   expect(b).toHaveLength(a.length);
   for(let i=0;i<a.length;i++){
     expect(b[i].geometry.getAttribute('position').array).toEqual(a[i].geometry.getAttribute('position').array);
     expect(b[i].geometry.getAttribute('normal').array).toEqual(a[i].geometry.getAttribute('normal').array);
     expect(b[i].material.color.getHex()).toBe(a[i].material.color.getHex());
     expect(b[i].castShadow).toBe(a[i].castShadow);
   }
   const plaster=b.filter(m=>m.material.name==='Tirana:finance:plaster');
   const shutters=b.filter(m=>m.material.name==='Tirana:finance:shutter');
   expect(plaster.length).toBeGreaterThan(0);expect(shutters.length).toBeGreaterThan(0);
   const tile=plaster[0].material.bumpMap!;
   expect(plaster.every(m=>m.material.bumpMap===tile)).toBe(true);
   expect(tile.colorSpace).toBe(T.NoColorSpace);
   expect(tile.generateMipmaps).toBe(true);
   expect(a.every(m=>m.material.bumpMap!==tile)).toBe(true);
   const release=vi.fn();tile.addEventListener('dispose',release);
   after.dispose();after.dispose();expect(release).toHaveBeenCalledTimes(1);
 }finally{before.dispose();after.dispose();}
});
test('does not decorate glass or unrelated classical façades even when they share a color',()=>{
 expect(financeFinishKind('finance',0x354e58,0xba5e4b,0xe1c586)).toBeUndefined();
 expect(financeFinishKind('finance',0x355545,0xba5e4b,0xe1c586)).toBe('shutter');
 expect(financeFinishKind('agriculture',0x355545,0xba5e4b,0xe1c586)).toBeUndefined();
 expect(financeFinishKind('finance',0xba5e4b,0xba5e4b,0xe1c586)).toBe('plaster');
});

test('uses stock city reflections only for the existing Finance pane batches',()=>{
 const nearby=new Set([...ways,'460696070']);
 const original=new ReferenceFacades(undefined,nearby);
 const upgraded=new ReferenceFacades(undefined,nearby,{financeFinish:true});
 const groups=(layer:ReferenceFacades)=>layer.group.children.filter(group=>nearby.has(group.userData.osmWay));
 try{
   const originalGroups=groups(original),upgradedGroups=groups(upgraded);
   expect(originalGroups).toHaveLength(3);
   for(const [i,b] of upgradedGroups.entries()){
     const a=originalGroups[i];
     expect(b.userData.osmWay).toBe(a.userData.osmWay);
     expect(b.children).toHaveLength(a.children.length);
     const findPane=(g:T.Object3D)=>g.children.find(child=>child instanceof T.Mesh&&
       (child.material as T.MeshStandardMaterial).color.getHex()===0x354e58) as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
     const before=findPane(a), after=findPane(b);
     expect(after.geometry.getAttribute('position').array).toEqual(before.geometry.getAttribute('position').array);
     expect(after.geometry.getAttribute('normal').array).toEqual(before.geometry.getAttribute('normal').array);
     expect(after.geometry.getAttribute('uv').array).toEqual(before.geometry.getAttribute('uv').array);
     expect(after.receiveShadow).toBe(before.receiveShadow);
     expect(after.material.roughness).toBe(ways.has(b.userData.osmWay) ? .29 : before.material.roughness);
     expect(after.material.metalness).toBe(0);
     expect(after.material.transparent).toBe(false);
     expect(after.material.emissive.getHex()).toBe(0);
     expect(after.material.userData.environmentWindow).toBeUndefined();
     expect(after.material.envMap).toBeNull(); // assigned by the existing scene environment
     expect(after.material.map).toBeNull();
     expect(after.material.color.getHex()).toBe(before.material.color.getHex());
   }
 }finally{original.dispose();upgraded.dispose();}
});

test('bounded paint roughness applies only to the existing classical ministry wall and trim finishes',()=>{
 for(const style of ['finance','agriculture','infrastructure','education','interior']){
   expect(isMinistryPaintFinish(style,'plaster')).toBe(true);
   expect(isMinistryPaintFinish(style,'trim')).toBe(true);
   expect(isMinistryPaintFinish(style,'shutter')).toBe(false);
   expect(isMinistryPaintFinish(style,'limestone')).toBe(false);
   expect(isMinistryPaintFinish(style,undefined)).toBe(false);
 }
 for(const style of ['health','city-hall','polytechnic-tower','bank','etc','twin-towers']){
   expect(isMinistryPaintFinish(style,'plaster')).toBe(false);
   expect(isMinistryPaintFinish(style,'trim')).toBe(false);
 }
 expect(ministryPaintRoughness(.89,.5,.5,1)).toBe(.89);
 expect(ministryPaintRoughness(.89,0,.5,0)).toBe(.89);
 expect(ministryPaintRoughness(.89,1,.5,0)).toBe(.89);
 for(const grain of [0,.25,.5,.75,1])for(const broad of [0,.5,1])for(const fade of [0,.5,1]){
   const v=ministryPaintRoughness(.89,grain,broad,fade);
   expect(v).toBeGreaterThanOrEqual(.79);
   expect(v).toBeLessThanOrEqual(.98);
 }
});

test('reuses one procedural tile and its existing shader reads, without touching other materials',()=>{
 const tile=financeFinishTile(),color=0xdfc782;
 const original=financeFinishMaterial(color,'plaster',tile);
 const refined=financeFinishMaterial(color,'plaster',tile,true);
 const other=financeFinishMaterial(color,'limestone',tile,true);
 const shutter=financeFinishMaterial(0x355545,'shutter',tile,true);
 const compile=(m:T.MeshStandardMaterial)=>{
   const shader={vertexShader:T.ShaderLib.standard.vertexShader,fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}} as Parameters<T.Material['onBeforeCompile']>[0];
   m.onBeforeCompile(shader,{} as T.WebGLRenderer);
   return shader;
 };
 try{
   expect(original.bumpMap).toBe(tile);expect(refined.bumpMap).toBe(tile);
   expect(refined.color.getHex()).toBe(original.color.getHex());
   expect(refined.roughness).toBe(original.roughness);
   expect(refined.metalness).toBe(original.metalness);
   expect(refined.bumpScale).toBeGreaterThan(original.bumpScale);
   expect(refined.customProgramCacheKey()).not.toBe(original.customProgramCacheKey());
   const base=compile(original),updated=compile(refined);
   expect(updated.uniforms.tiranaFinanceRender.value).toBe(tile);
   expect(updated.fragmentShader.match(/texture2D\(tiranaFinanceRender/g)?.length).toBe(base.fragmentShader.match(/texture2D\(tiranaFinanceRender/g)?.length);
   expect(updated.fragmentShader).toContain('roughnessFactor=clamp(roughnessFactor+');
   expect(compile(other).fragmentShader).not.toContain('roughnessFactor=clamp(roughnessFactor+');
   expect(compile(shutter).fragmentShader).not.toContain('roughnessFactor=clamp(roughnessFactor+');
 }finally{original.dispose();refined.dispose();other.dispose();shutter.dispose();tile.dispose();}
});

test('Career ReferenceFacades assigns the refined material to each existing ministry style with no new geometry or draws',()=>{
 const styles=['finance','agriculture','infrastructure','education','interior'];
 const representatives=styles.map(style=>Object.entries(REFERENCE_BUILDINGS).find(([,p])=>p.style===style)![0]);
 const ids=new Set(representatives);
 const weather=()=>({value:new T.Vector2()});
 const before=new ReferenceFacades(undefined,ids,{careerDetail:true,financeFinish:false,civicWeather:weather()});
 const after=new ReferenceFacades(undefined,ids,{careerDetail:true,financeFinish:true,civicWeather:weather()});
 const seen=new Set<string>(),tiles=new Set<T.Texture>();
 try{
   expect(after.group.children).toHaveLength(before.group.children.length);
   for(const [i,group] of after.group.children.entries()){
     const original=before.group.children[i];
     expect(group.userData.osmWay).toBe(original.userData.osmWay);
     expect(group.children).toHaveLength(original.children.length);
     for(const [j,child] of group.children.entries()){
       if(!(child instanceof T.Mesh)||!(original.children[j] instanceof T.Mesh))continue;
       const mesh=child as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
       const base=original.children[j] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
       for(const attribute of ['position','normal']){
         expect(Buffer.from(mesh.geometry.getAttribute(attribute).array.buffer).equals(
           Buffer.from(base.geometry.getAttribute(attribute).array.buffer))).toBe(true);
       }
       expect(mesh.material.color.getHex()).toBe(base.material.color.getHex());
       if(mesh.material.customProgramCacheKey().endsWith(':ministry-paint-v1')){
         seen.add(REFERENCE_BUILDINGS[group.userData.osmWay].style);
         expect(mesh.material.bumpMap).not.toBeNull();
         tiles.add(mesh.material.bumpMap!);
       }
     }
   }
   expect([...seen].sort()).toEqual([...styles].sort());
   expect(tiles.size).toBe(1);
 }finally{before.dispose();after.dispose();}
},180000);
