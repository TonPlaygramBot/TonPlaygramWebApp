import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {facadeEdges} from './sourceCore.mjs';
import {upperWindowCentres} from './centralStoreys.mjs';
import {TORRE_DRIN_ID,torreDrinFront} from './TorreDrinFront';

const tower=WORLD.buildings.find(b=>b.id===TORRE_DRIN_ID)!;

it('requires the original tower, driveway vertex and northern recess',()=>{
  const shifted=tower.p.map(([x,z],i)=>[x+(i===1?.2:0),z]);
  for(const b of [undefined,{...tower,p:shifted},{...tower,id:'other'},
    {...tower,h:40},{...tower,neighbourhood:true},{...tower,name:'other'}]){
    expect(torreDrinFront(b)).toBeUndefined();
  }
});

it('adds one bounded batch, preserves the office bay and fits the mapped private drive',()=>{
  const saved=JSON.stringify(tower);
  const group=torreDrinFront(tower)!;
  expect(group.children).toHaveLength(1);
  const mesh=group.children[0] as T.InstancedMesh<T.BoxGeometry,T.MeshStandardMaterial>;
  try{
    expect(mesh.isInstancedMesh).toBe(true);
    expect(mesh.material.map).toBeNull();
    expect(mesh.count).toBeLessThanOrEqual(mesh.instanceMatrix.count);
    expect(mesh.count*mesh.geometry.index!.count/3).toBeLessThan(7400);
    group.updateMatrixWorld(true);
    const edges=facadeEdges(tower.p),east=edges[9],gate=edges[1];
    const rows=upperWindowCentres(tower,4,tower.h-1,3.3);
    const matrix=new T.Matrix4(),position=new T.Vector3(),size=new T.Vector3();
    const bounds=new T.Box3(),cube=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as T.BufferAttribute);
    let shutters=0,decks=0;
    for(let i=0;i<mesh.count;i++){
      mesh.getMatrixAt(i,matrix);
      matrix.premultiply(mesh.matrixWorld);
      position.setFromMatrixPosition(matrix);
      size.setFromMatrixScale(matrix);
      const box=cube.clone().applyMatrix4(matrix);
      bounds.union(box);
      // Acibadem's mapped storefront occupies a 4.8 m panel on this wall.
      if(box.min.y<5.5)expect(box.max.x).toBeLessThan(east.x-2.4);
      if(size.x>2.65&&size.x<2.67&&size.y<.16){
        const dx=position.x-tower.p[1][0],dz=position.z-tower.p[1][1];
        expect(dx*gate.ux+dz*gate.uz).toBeCloseTo(0,3);
        expect(dx*gate.nx+dz*gate.nz).toBeCloseTo(.056,3);
        shutters++;
      }
      if(size.x>6&&size.z>1.35){
        for(const y of rows){
          const half=y>tower.h*.48?.79:.625;
          expect(box.min.y>=y+half||box.max.y<=y-half).toBe(true);
        }
        if(box.max.y<47)decks++;
      }
    }
    expect(shutters).toBe(15);
    expect(decks).toBe(20);
    expect(bounds.min.y).toBeGreaterThanOrEqual(-.001);
    expect(bounds.max.y).toBeLessThanOrEqual(tower.h+.001);
    expect(JSON.stringify(tower)).toBe(saved);
  }finally{
    mesh.dispose();
    mesh.geometry.dispose();
    mesh.material.dispose();
  }
});
