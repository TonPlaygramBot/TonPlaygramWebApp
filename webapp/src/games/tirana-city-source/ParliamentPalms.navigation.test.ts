// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {ReferenceFacades} from './ReferenceFacades';

it('keeps the two planters off the entrance path and batches the Career foliage',()=>{
  const ids=new Set(['256162012']);
  const base=new ReferenceFacades(undefined,ids);
  const career=new ReferenceFacades(undefined,ids,{careerDetail:true});
  const name='Parliament entrance fan palms';
  try{
    const group=career.group.getObjectByName(name)!;
    const old=base.group.getObjectByName(name)!;
    expect(old.children).toHaveLength(3);
    expect(group.children).toHaveLength(1);
    expect(group.parent!.position.equals(old.parent!.position)).toBe(true);
    expect(group.parent!.scale.equals(old.parent!.scale)).toBe(true);
    const tree=group.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const mesh=tree.geometry,point=mesh.getAttribute('position');
    expect(mesh.index!.count/3).toBeLessThan(1450);
    expect(tree.material.vertexColors).toBe(true);
    expect(tree.material.map).toBeNull();
    expect(tree.castShadow&&tree.receiveShadow).toBe(true);
    expect(mesh.getAttribute('color').count).toBe(point.count);
    expect(mesh.getAttribute('normal').array.every(Number.isFinite)).toBe(true);
    const left=new T.Box3(),right=new T.Box3();
    const v=new T.Vector3();
    let overlaps=0;
    for(let i=0;i<point.count;i++){
      v.fromBufferAttribute(point,i);
      (v.x<0?left:right).expandByPoint(v);
      if(Math.abs(v.x)<10.4||v.z<0||v.y<0)overlaps++;
    }
    expect(overlaps).toBe(0);
    expect(left.min.y).toBe(0);
    expect(right.min.y).toBe(0);
    expect(left.max.y).toBeGreaterThan(4);
    expect(right.max.y).toBeGreaterThan(left.max.y+.7);
    const release=vi.spyOn(mesh,'dispose');
    career.dispose();
    expect(release).toHaveBeenCalledTimes(1);
  }finally{base.dispose();career.dispose();}
});
