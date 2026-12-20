// @vitest-environment node
import * as T from 'three';
import {expect,test,vi} from 'vitest';
import {ReferenceFacades} from './ReferenceFacades';
import {financeFinishKind} from './FinanceFacadeFinish';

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
