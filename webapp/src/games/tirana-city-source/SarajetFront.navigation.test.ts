import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {SARAJET_ID,sarajetFront} from './SarajetFront';

const house=WORLD.buildings.find(b=>b.id===SARAJET_ID)!;

it('rejects altered wings, renamed and reserved shells',()=>{
  const p=house.p.map(([x,z],i)=>[x+(i===17?.1:0),z]);
  for(const b of [undefined,{...house,p},{...house,id:'other'},{...house,h:8},
    {...house,name:'other'},{...house,neighbourhood:true},{...house,special:'other'}]){
    expect(sarajetFront(b)).toBeUndefined();
  }
});

it('dresses both Sarajet wings within one batch clear of the restaurant recess',()=>{
  const group=sarajetFront(house)!;
  expect(group.children).toHaveLength(1);
  const mesh=group.children[0] as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
  try{
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.material.map).toBeNull();
    expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
    expect(mesh.count*mesh.geometry.index!.count/3).toBeLessThan(2000);
    group.updateMatrixWorld(true);
    const matrix=new T.Matrix4(),size=new T.Vector3();
    mesh.geometry.computeBoundingBox();
    let left=0,right=0;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      matrix.premultiply(mesh.matrixWorld);
      size.setFromMatrixScale(matrix);
      const box=mesh.geometry.boundingBox!.clone().applyMatrix4(matrix);
      expect(box.min.y).toBeGreaterThanOrEqual(-.001);
      expect(box.max.y).toBeLessThanOrEqual(house.h);
      if(box.min.y<5.7)expect(box.max.x<203.1||box.min.x>210.4).toBe(true);
      if(size.z>.31&&size.z<.33&&size.y>1.3){
        if(box.max.x<203.1)left++;
        if(box.min.x>210.4)right++;
      }
    }
    expect([left,right]).toEqual([6,6]);
  }finally{
    mesh.dispose();mesh.geometry.dispose();mesh.material.dispose();
  }
});
