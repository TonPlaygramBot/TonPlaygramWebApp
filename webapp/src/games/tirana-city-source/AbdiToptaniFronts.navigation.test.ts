// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {CITY_SOURCE} from './sourceData.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {officeFront} from './AbdiOffices';

const ids = new Set(['459085867','470177360','405351517','469424837','469424838','404972895','404972898','459085874']);
const near={x:152,z:26};

it('streams reviewed details once, nearest first, without a second shell or another mode',()=>{
  const layer=new ReferenceFacades(WORLD,ids,{careerDetail:true,abdiToptani:true});
  const stock=new ReferenceFacades(WORLD,ids,{abdiToptani:true});
  const additions=(view:ReferenceFacades)=>view.group.children.filter(o=>o.userData.abdiToptaniWay);
  const far={x:750,z:450};
  try{
    layer.update(far);
    expect(additions(layer)).toHaveLength(0);
    layer.update(near);
    expect(additions(layer)).toHaveLength(1);
    for(let i=0;i<12;i++){layer.update(near);stock.update(near);}
    expect(additions(stock)).toHaveLength(0);
    expect(additions(layer).map(m=>m.userData.abdiToptaniWay).sort()).toEqual([...ids].sort());
    const models=additions(layer);
    const tower=models.find(o=>o.userData.abdiToptaniWay==='470177360')!.children[0] as T.InstancedMesh;
    const release=vi.spyOn(tower,'dispose'),geometry=vi.spyOn(tower.geometry,'dispose');
    const tile=models.find(o=>o.userData.abdiToptaniWay==='459085867')!.children
      .map(m=>(m as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.map).find(Boolean)!;
    const close=vi.spyOn(tile,'dispose');
    layer.update({x:152,z:175},true);
    expect(tower.parent!.visible).toBe(false);
    layer.update(near);
    expect(tower.parent!.visible).toBe(true);
    layer.update(far);
    expect(additions(layer)).toHaveLength(0);
    for(let i=0;i<12;i++)layer.update(near);
    expect(additions(layer)).toHaveLength(ids.size);
    layer.dispose();layer.dispose();
    for(const spy of [release,geometry,close])expect(spy).toHaveBeenCalledTimes(1);
  }finally{layer.dispose();stock.dispose();}
});

it('fits the two street entrances to the mapped nodes, leaving the office outline intact',()=>{
  for(const [way,node] of [['469424837','11173184079'],['469424838','11173184082']]){
    const b=WORLD.buildings.find(b=>b.id===way)!;
    const before=JSON.stringify(b);
    const entry=CITY_SOURCE.entrances.find(e=>e.id==='node/'+node)!;
    expect(b.p[way==='469424837'?6:4]).toEqual(entry.p);
    expect(officeFront({...b,p:b.p.map(([x,z])=>[x+1,z])})).toBeUndefined();
    const root=officeFront(b)!;
    expect(root.userData.entranceNode).toBe(node);
    const mesh=root.children[0] as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
    try{
      root.updateMatrixWorld(true);
      const eye=new T.Vector3(entry.p[0],1.5,entry.p[1]+2);
      const hit=new T.Raycaster(eye,new T.Vector3(0,0,-1),0,2).intersectObject(root,true);
      expect(hit.length).toBeGreaterThan(0);
      expect(hit[0].distance).toBeGreaterThan(1.66);
      expect(mesh.count).toBeLessThan(180);
      expect(JSON.stringify(b)).toBe(before);
    }finally{mesh.dispose();mesh.material.dispose();mesh.geometry.dispose();}
  }
});
