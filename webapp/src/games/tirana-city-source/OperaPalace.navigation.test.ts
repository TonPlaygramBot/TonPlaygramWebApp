// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {OPERA_WAY,operaFront} from './OperaPalace';

it('locates the western wall independently of winding or first point and skips unrelated small footprints',()=>{
  const footprint=tirana.buildings.find(b=>b.id===OPERA_WAY)!.p;
  const a=operaFront(footprint)!,b=operaFront(footprint.slice().reverse())!;
  expect(a.length).toBeCloseTo(96.41,1);
  expect([a.x,a.z,a.nx,a.nz]).toEqual([b.x,b.z,b.nx,b.nz]);
  expect(operaFront([[0,0],[1,0],[1,1],[0,1]])).toBeUndefined();
});

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' mounts a single retained opera shell with real open bays, stair risers and a raised name',()=>{
    const source=world.buildings.find(b=>b.id===OPERA_WAY)!;
    const saved=JSON.stringify(source),e=operaFront(source.p)!;
    const layer=new ReferenceFacades(world,new Set([OPERA_WAY]));
    try{
      expect(layer.group.children).toHaveLength(1);
      const group=layer.group.children[0];
      expect(group.userData.osmWay).toBe(OPERA_WAY);
      expect(group.name).toBe('Pallati i Kulturës');
      group.updateMatrixWorld(true);
      const parts=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      expect(parts).toHaveLength(4);
      const releases=parts.flatMap(m=>[vi.spyOn(m.geometry,'dispose'),vi.spyOn(m.material,'dispose')]);
      const stone=parts.find(m=>m.name.endsWith(':stone'))!;
      expect(stone.material.map).toBeInstanceOf(T.DataTexture);
      const releaseMap=vi.spyOn(stone.material.map!,'dispose');
      const triangles=parts.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0);
      expect(triangles).toBeLessThan(12000);
      for(const m of parts){
        const {position,color,normal}=m.geometry.attributes;
        expect(color.normalized).toBe(true);
        expect(color.count).toBe(position.count);
        expect(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)).toBe(true);
      }
      const names=parts.find(m=>m.name.endsWith(':letters'))!;
      const windows=parts.find(m=>m.name.endsWith(':windows'))!;
      const detail=parts.find(m=>m.name.endsWith(':fine'))!;
      expect(windows.material.userData.environmentWindow).toBe(true);
      const letters=new T.Box3().setFromObject(names),centre=letters.getCenter(new T.Vector3());
      expect(centre.y).toBeCloseTo(16.27,1);
      expect((centre.x-e.x)*e.nz-(centre.z-e.z)*e.nx).toBeCloseTo(e.length*(.192-.5),0);
      const point=(u:number,y:number,d:number)=>new T.Vector3(
        e.x+(u-e.length/2)*e.nz+e.nx*d,y,e.z-(u-e.length/2)*e.nx+e.nz*d);
      const depth=(u:number,y:number)=>new T.Raycaster(point(u,y,8),new T.Vector3(-e.nx,0,-e.nz))
        .intersectObjects(parts,false)[0].distance-8;
      const pitch=(e.length-4.12)/17;
      // A physically solid wall at the old edge would block all 17 sightlines.
      for(let j=1;j<17;j++)expect(depth(2.06+j*pitch,9.3)).toBeCloseTo(.046,2);
      for(let j=0;j<17;j++)expect(depth(2.06+(j+.5)*pitch,9.3)).toBeGreaterThan(3.5);
      expect(depth(44,16)).toBeLessThan(.1);
      const tread=(d:number)=>new T.Raycaster(point(36,4,d),new T.Vector3(0,-1,0))
        .intersectObjects(parts,false)[0]?.point.y;
      expect(tread(.62)).toBeCloseTo(1.05,1);
      expect(tread(2.32)).toBeLessThan(tread(1.3));
      expect(tread(3.9)).toBeUndefined();
      layer.update({x:e.x+160,z:e.z},true);expect(detail.visible).toBe(false);
      layer.update({x:e.x+160,z:e.z},false);expect(detail.visible).toBe(true);
      layer.update({x:4000,z:5000});expect(group.visible).toBe(false);
      layer.dispose();layer.dispose();
      releases.forEach(release=>expect(release).toHaveBeenCalledTimes(1));
      expect(releaseMap).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(source)).toBe(saved);
    }finally{layer.dispose();}
  },30000);
}
