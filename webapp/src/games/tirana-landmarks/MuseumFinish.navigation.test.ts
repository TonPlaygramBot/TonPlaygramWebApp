// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {NativeLandmarkLayer} from './NativeLandmarkLayer';
import {resolveNativeLandmarks} from './nativeLocations.mjs';
import {WORLD} from '../tiranastreets-november/shared/centralWorld.mjs';

it('keeps the rear, side and courtyard windows aligned when battery mode changes the museum LOD',()=>{
  const site=resolveNativeLandmarks(WORLD).landmarks.find(item=>item.id==='museum')!;
  const layer=new NativeLandmarkLayer([site]);
  try{
    const [lod]=layer.lods, camera=new T.PerspectiveCamera();
    camera.position.set(site.x+95,site.groundY+13,site.z-98);
    camera.updateMatrixWorld(true);
    layer.group.updateMatrixWorld(true);
    lod.update(camera);
    expect(lod.getCurrentLevel()).toBe(0);
    layer.setBatteryMode(true);
    lod.update(camera);
    expect(lod.getCurrentLevel()).toBe(1);
    const [near,far]=lod.levels.map(level=>level.object);
    const mesh=far.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    const {data,width,height}=(mesh.material.map as T.DataTexture).image;
    if(!data)throw Error("Missing museum projection");
    expect(data.byteLength).toBe(752*160*4);
    expect(far.children.every(child=>(child as T.Mesh).material===mesh.material)).toBe(true);
    expect(mesh.material.transparent).toBe(false);

    // Read the actual near glass quads so future changes to the bays,
    // transoms or wall axes cannot be masked by two matching formulas.
    const glass=near.children.find(o=>o.name==='museum:near:glass') as T.Mesh;
    const {position,normal}=glass.geometry.attributes;
    const counts=[0,0,0,0,0];
    for(let i=0;i<position.count;i+=6){
      const outward=new T.Vector3().fromBufferAttribute(normal,i);
      if(Math.abs(outward.y)>.001)continue;
      const centre=new T.Vector3().fromBufferAttribute(position,i)
        .lerp(new T.Vector3().fromBufferAttribute(position,i+2),.5);
      const wall=Math.abs(centre.x)>45 ? (centre.x<0?0:1) :
        centre.z< -30 ? 2 : centre.z<0 ? 3 : centre.z<14 ? 4 : -1;
      if(wall<0||Math.abs(outward.x)>.99&&Math.abs(centre.x)<45)continue;
      counts[wall]++;
      const start=centre.clone().add(outward);
      const inward=outward.negate();
      const ray=new T.Raycaster(lod.localToWorld(start),inward.transformDirection(lod.matrixWorld));
      expect(ray.intersectObject(near,true)[0]?.object).toBe(glass);
      const uv=ray.intersectObject(far,true)[0].uv!;
      expect(uv.x).toBeLessThan(0);
      const x=Math.floor(-uv.x*width),y=Math.floor(uv.y*height);
      const sample=(dx:number)=>data[4*(y*width+x+dx)+3];
      expect(sample(0)).toBe(28);
      // The widest courtyard recess ends at 1.695 m. Probe the piers at 2 m. A dark strip
      // across the wall could otherwise satisfy all the centre samples.
      expect(sample(-8)).toBeGreaterThan(128);
      expect(sample(8)).toBeGreaterThan(128);
    }
    expect(counts).toEqual([39,39,60,33,33]);
  }finally{layer.dispose();}
});
