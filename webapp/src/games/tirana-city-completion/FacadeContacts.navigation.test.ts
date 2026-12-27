// @vitest-environment node
import {it,expect,vi} from 'vitest';
import * as T from 'three';
import {FacadeContacts} from './FacadeContacts';
import {HousingDetails} from "../tirana-east/HousingDetails";
import {facadeModules} from './facadeCore.mjs';
import {FacadeCompletionLayer} from './FacadeCompletionLayer';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';

const bay={buildingId:'angled',model:'window_bay',x:12,y:7,z:21,yaw:.63,scaleX:1.2,scaleY:.85};
const eye={x:14,y:5,z:24};

it('fits angled, scaled contacts within the actual wall ends, shared roof and eaves',()=>{
  const group=new T.Group(),layer=new FacadeContacts(group);
  layer.mount(bay,.065,.91,.37,.85);
  layer.include(bay,eye);
  layer.flush();
  const mesh=group.children[0] as T.InstancedMesh;
  expect(mesh.count).toBe(1);
  const matrix=new T.Matrix4();
  mesh.getMatrixAt(0,matrix);
  const nx=Math.sin(bay.yaw),nz=Math.cos(bay.yaw);
  for(const i of [-1,1])for(const j of [-1,1]){
    const corner=new T.Vector3(i,j,0).applyMatrix4(matrix);
    const dx=corner.x-bay.x,dz=corner.z-bay.z;
    expect(dx*nx+dz*nz+.065).toBeCloseTo(.004,5);
    expect(dx*nz-dz*nx).toBeCloseTo(i*.898,5);
    expect(corner.y-bay.y).toBeCloseTo(j<0?-.358:.838,5);
  }
  layer.dispose();
});

it('skips unsupported, hidden and distant faces, limits uploads and releases the single non-pickable batch',()=>{
  const group=new T.Group(),layer=new FacadeContacts(group);
  layer.mount(bay,.065,1.4,1.6,2);
  layer.include({...bay},eye);
  layer.include(bay,{x:10,z:18});
  layer.include(bay,{...eye,y:50});
  layer.include(bay,{...eye,z:62});
  layer.flush();
  expect(group.children).toHaveLength(0);
  for(let i=0;i<400;i++)layer.include(bay,eye);
  layer.flush();
  expect(group.children).toHaveLength(1);
  const mesh=group.children[0] as T.InstancedMesh<T.BufferGeometry,T.ShaderMaterial>;
  expect(mesh.count).toBe(256);
  expect(mesh.material.depthWrite).toBe(false);
  expect(mesh.material.depthTest).toBe(true);
  expect(new T.Raycaster(new T.Vector3(12,7,26),new T.Vector3(0,0,-1)).intersectObject(mesh)).toHaveLength(0);
  layer.flush();
  expect(mesh.visible).toBe(false);
  expect(mesh.count).toBe(0);
  const released=vi.fn();
  for(const resource of [mesh.geometry,mesh.material,mesh])resource.addEventListener('dispose',released);
  layer.dispose();layer.dispose();
  expect(released).toHaveBeenCalledTimes(3);
  expect(group.children).toHaveLength(0);
});

it('uses cached fittings across quality switches and leaves civic walls alone',()=>{
  const b=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='316664968')!;
  const wall=vi.fn();
  const windows=facadeModules(b,{allowEstimatedHeight:true,publicShell:true,onWall:wall});
  expect(windows.length).toBeGreaterThan(0);
  expect(wall).not.toHaveBeenCalled();
  const w=facadeModules(b,{allowEstimatedHeight:true}).find(w=>w.model==='window_bay')!;
  const camera=new T.Vector3(w.x+3*Math.sin(w.yaw),w.y,w.z+3*Math.cos(w.yaw));
  const layer=new FacadeCompletionLayer([b]);
  const contacts=()=>layer.group.getObjectByName('Tirana:facade-contact');
  try{
    layer.update(1,camera,true);
    expect(contacts()).toBeUndefined();
    layer.update(2,camera);
    const original=contacts();
    expect(original?.visible).toBe(true);
    layer.update(3,camera,true);
    expect(original?.visible).toBe(false);
    layer.update(4,camera);
    expect(contacts()).toBe(original);
    expect(original?.visible).toBe(true);
  }finally{layer.dispose();}
});

it('keeps just the fitted house kit at Rruga e Kavajës when the city streams both layers',()=>{
  const house=NEIGHBOURHOOD.buildings.find(b=>String(b.id)==='396719982')!;
  const fixture=facadeModules(house,{allowEstimatedHeight:true}).find(p=>p.model==='window_bay')!;
  const camera=new T.Vector3(fixture.x+2*Math.sin(fixture.yaw),fixture.y,fixture.z+2*Math.cos(fixture.yaw));
  const housing=new HousingDetails([house]);
  const fallback=new FacadeCompletionLayer([house]);
  const city=new FacadeCompletionLayer([house],undefined,undefined,undefined,undefined,housing.fittedHouses);
  try{
    expect(housing.fittedHouses.has('396719982')).toBe(true);
    fallback.update(1,camera);
    expect(fallback.group.getObjectByName('Tirana:facade-contact')?.visible).toBe(true);
    for(let second=1;second<=3;second++){
      city.update(second,camera,second===2);
      expect(city.group.getObjectByName('Tirana:facade-contact')).toBeUndefined();
      const active=city.group.children.filter(child=>child instanceof T.InstancedMesh&&child.count);
      expect(active).toHaveLength(0);
    }
  }finally{city.dispose();fallback.dispose();housing.dispose();}
  expect(housing.fittedHouses.size).toBe(0);
});

it('gives the dormitory kit sole ownership of the surveyed and centred campus entrances',()=>{
  const ids=['174188540','344111059','1217286573'];
  const blocks=NEIGHBOURHOOD.buildings.filter(h=>ids.includes(h.id));
  const housing=new HousingDetails(blocks);
  const city=new FacadeCompletionLayer(blocks,undefined,undefined,undefined,undefined,housing.fittedHouses);
  try{
    expect(blocks).toHaveLength(ids.length);
    for(const [i,b] of blocks.entries()){
      expect(housing.fittedHouses.has(b.id)).toBe(true);
      const [x,z]=b.p[0];
      city.update(i+1,{x,z},i===1);
      expect(city.group.userData.visibleBuildings).toBe(0);
    }
  }finally{city.dispose();housing.dispose();}
  expect(housing.fittedHouses.size).toBe(0);
});
