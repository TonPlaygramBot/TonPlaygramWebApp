// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {hotelTower} from './InternationalHotel';
import {facadeEdges} from './sourceCore.mjs';
import {face} from './CentralArchitecture';

const hotel='236566876';
for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' preserves the hotel footprint and separates the mapped tower from the terrace',()=>{
    const source=world.buildings.find(b=>b.id===hotel)!;
    const saved=JSON.stringify(source);
    const layer=new ReferenceFacades(world,new Set([hotel]));
    try{
      expect(layer.group.children).toHaveLength(1);
      const group=layer.group.children[0];
      expect(group.userData.osmWay).toBe(hotel);
      group.updateMatrixWorld(true);
      const meshes=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      const releases=meshes.flatMap(m=>[vi.spyOn(m.geometry,'dispose'),vi.spyOn(m.material,'dispose')]);
      expect(meshes.length).toBeLessThanOrEqual(6);
      expect(meshes.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)).toBeLessThan(12000);
      for(const mesh of meshes){
        const {position,normal}=mesh.geometry.attributes;
        expect(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite)).toBe(true);
      }
      const roof=(x:number,z:number)=>new T.Raycaster(new T.Vector3(x,80,z),new T.Vector3(0,-1,0))
        .intersectObjects(meshes,false)[0]?.point.y;
      expect(roof(-17,-259)).toBeCloseTo(56,2);
      expect(roof(-17,-242)).toBeCloseTo(11.2,2);
      expect(roof(11,-259)).toBeCloseTo(11.2,2);
      expect(roof(-18,-229)).toBeUndefined();
      const front=facadeEdges(source.p).find(e=>e.nz>.95&&e.length>40)!;
      const hit=(edge:typeof front,x:number,y:number)=>new T.Raycaster(
        new T.Vector3(...face(edge)(x,y,6)),new T.Vector3(-edge.nx,0,-edge.nz))
        .intersectObjects(meshes,false)[0];
      expect(hit(front,.7,1.3).distance).toBeGreaterThan(7.7);
      expect(hit(front,.7,3.6).distance).toBeLessThan(3.4);
      expect(hit(front,.7,9.4).distance).toBeGreaterThan(7.7);
      const upper=facadeEdges(hotelTower)[0];
      for(let i=0;i<12;i++){
        const y=11.2+(i+.33)*56/15;
        const window=hit(upper,1,y);
        expect((window.object as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>).material.userData.environmentWindow).toBe(true);
        expect(window.distance-hit(upper,1,y+1.7).distance).toBeGreaterThan(.1);
      }
      expect(new T.Box3().setFromObject(group).max.y).toBeGreaterThan(58);
      layer.dispose();layer.dispose();
      for(const release of releases)expect(release).toHaveBeenCalledTimes(1);
      expect(JSON.stringify(source)).toBe(saved);
    }finally{layer.dispose();}
  },30000);
}
