// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {ReferenceFacades} from './ReferenceFacades';
import {stPaulExterior} from './StPaulExterior';
import {facadeEdges} from './sourceCore.mjs';

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(name+' seats the lancet over the church entrance, away from the parish wing and court',()=>{
    const id='459085861',host=world.buildings.find(b=>b.id===id)!;
    const saved=JSON.stringify(host);
    const layer=new ReferenceFacades(world,new Set([id]));
    try{
      const group=layer.group.children[0];
      expect(group.userData.osmWay).toBe(id);
      expect(group.children.length).toBeLessThanOrEqual(8);
      const parts=group.children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
      let triangles=0;
      for(const {geometry} of parts){
        const pos=geometry.getAttribute('position');
        triangles+=pos.count/3;
        geometry.computeBoundingSphere();
        expect(Number.isFinite(geometry.boundingSphere!.radius)).toBe(true);
        for(let i=0;i<pos.count;i++)if(pos.getY(i)>14.1)expect(pos.getX(i)).toBeGreaterThan(250);
      }
      expect(triangles).toBeLessThan(4000);
      const ray=new T.Raycaster();
      const first=(x:number,y:number)=>{
        ray.set(new T.Vector3(x,y,336),new T.Vector3(0,0,-1));
        return ray.intersectObjects(parts,false)[0]?.object;
      };
      // Both sides of the crease need outward normals. Top tapers above the shaft.
      const glazing=parts.find(m=>m.material.color.getHex()===0x365794);
      expect(glazing).toBeDefined();
      expect(first(263.06,10.22)).toBe(glazing);
      expect(first(266.1,10.22)).toBe(glazing);
      expect(first(266.1,12.67)).not.toBe(glazing);
      ray.set(new T.Vector3(222,60,296),new T.Vector3(0,-1,0));
      expect(ray.intersectObjects(parts,false)).toHaveLength(0);
      expect(JSON.stringify(host)).toBe(saved);
    }finally{layer.dispose();}
  });
  it(name+' streams one stonework batch and releases it when the mosque is removed',()=>{
    const layer=new ReferenceFacades(world,new Set(['461375120']));
    const root=layer.group.getObjectByName('Blender Namazgah exterior')!;
    const screen=()=>root.getObjectByName('Namazgja · pierced stone and entrance landing') as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    try{
      const {x,z}=root.position;
      layer.update({x:x+3000,z},true);
      expect(screen()).toBeUndefined();
      layer.update({x:x+132,z},true);
      const mesh=screen();
      expect(mesh.visible).toBe(true);
      const g=mesh.geometry;
      expect(g.getAttribute('position').count).toEqual(g.getAttribute('color').count);
      expect(g.getAttribute('position').count/3).toBeLessThan(4000);
      g.computeBoundingBox();
      expect(g.boundingBox!.max.y).toBeLessThan(20);
      expect(g.boundingBox!.max.z).toBeCloseTo(40.26,2);
      layer.update({x:x+155,z},true);
      expect(mesh.visible).toBe(false);
      layer.update({x:x+100,z},true);
      expect(screen()).toBe(mesh);
      const freed=[vi.spyOn(g,'dispose'),vi.spyOn(mesh.material,'dispose')];
      layer.dispose();layer.dispose();
      for(const fn of freed)expect(fn).toHaveBeenCalledTimes(1);
    }finally{layer.dispose();}
  });
}
it('avoids adapting a different footprint with the cathedral treatment',()=>{
  expect(stPaulExterior(facadeEdges([[0,0],[20,0],[20,20],[0,20]]),14,()=>{})).toBe(false);
});
