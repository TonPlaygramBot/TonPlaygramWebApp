import {expect,it,vi} from 'vitest';
import {Group,InstancedMesh,Matrix4,MeshStandardMaterial} from 'three';
import {ATM_MOUNTS} from './bankServiceData.mjs';
import {bankPins,mappedBankPlaces,replacesOldPlace} from './BankServiceMap';
import {AtmLayer} from './AtmLayer';

it('keeps one destination per service and separates bank, ATM and game filters',()=>{
 expect(mappedBankPlaces).toHaveLength(305);
 expect(new Set(mappedBankPlaces.map(p=>p.id)).size).toBe(305);
 expect(mappedBankPlaces.filter(p=>p.category==='atm'&&p.name==='ATM')).toHaveLength(3);
 expect(replacesOldPlace('building:360601454')).toBe(true);
 expect(replacesOldPlace('node/5030917633')).toBe(true);
 const view={x:-5000,z:-3500,w:8600,h:6600};
 expect(bankPins(view,10,'all')).toHaveLength(0);
 expect(bankPins(view,2,'property')).toHaveLength(0);
 for(const filter of ['atm','bank']){
  const pins=bankPins(view,2,filter);
  expect(pins.length).toBeGreaterThan(100);
  for(const p of pins){
   expect(p.category===filter||(filter==='atm'&&p.atm===true)).toBe(true);
   expect(pins.every(q=>p===q||Math.hypot(p.x-q.x,p.z-q.z)>=42)).toBe(true);
  }
 }
});

it('streams one bounded batch at wall positions, respects the ribbon and frees the atlas once',()=>{
 const mock=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue({
  fillRect:vi.fn(),fillText:vi.fn()
 } as unknown as CanvasRenderingContext2D);
 const group=new Group(),layer=new AtmLayer(group),race=new AtmLayer(new Group(),()=>true);
 try{
  layer.update(0,{x:1e5,z:1e5});
  expect(group.children).toHaveLength(0);
  race.update(0,ATM_MOUNTS[0]);
  expect(mock).not.toHaveBeenCalled();
  const matrix=new Matrix4();
  for(const [i,m] of ATM_MOUNTS.entries()){
   layer.update(i+1,m,true);
   expect(group.children).toHaveLength(1);
   const mesh=group.children[0] as InstancedMesh;
   expect(mesh.count).toBeLessThanOrEqual(4);
   expect(mesh.count).toBeGreaterThan(0);
   mesh.getMatrixAt(0,matrix);
   expect(matrix.elements[12]).toBeCloseTo(m.x,3);
   expect(matrix.elements[14]).toBeCloseTo(m.z,3);
   expect(matrix.elements[8]).toBeCloseTo(Math.sin(m.yaw));
  }
  expect(mock).toHaveBeenCalledTimes(1);
  const mesh=group.children[0] as InstancedMesh;
  mesh.geometry.computeBoundingBox();
  const box=mesh.geometry.boundingBox!;
  expect(box.max.z).toBeLessThan(.24);
  expect(box.min.z).toBeGreaterThan(0);
  expect(box.max.x).toBeLessThanOrEqual(.41);
  const map=(mesh.material as MeshStandardMaterial).map!;
  const light=(mesh.material as MeshStandardMaterial).emissiveMap!;
  expect(light.source).toBe(map.source);
  expect(light.channel).toBe(1);
  const uv=mesh.geometry.getAttribute('uv'), glow=mesh.geometry.getAttribute('uv1');
  expect(uv.count).toBeLessThan(5000);
  const lit=new Set<number>();
  for(let i=0;i<uv.count;i++){
   const u=glow.getX(i),v=glow.getY(i);
   if(u===uv.getX(i)&&v===uv.getY(i))lit.add(i);
   else expect([u,v]).toEqual([488/512,1-488/512]);
  }
  // The two triangles of each of the three luminous panels.
  expect(lit.size).toBe(18);
  const release=vi.spyOn(map,'dispose');
  const releaseLight=vi.spyOn(light,'dispose');
  layer.update(60,{x:1e5,z:1e5});
  expect(mesh.visible).toBe(false);
  layer.retire();
  layer.update(61,ATM_MOUNTS[0]);
  expect(mesh.visible).toBe(false);
  layer.dispose();layer.dispose();
  expect(group.children).toHaveLength(0);
  expect(release).toHaveBeenCalledTimes(1);
  expect(releaseLight).toHaveBeenCalledTimes(1);
 }finally{layer.dispose();race.dispose();mock.mockRestore();}
});
