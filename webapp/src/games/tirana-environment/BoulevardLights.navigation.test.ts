// @vitest-environment node
import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { BoulevardLights } from './BoulevardLights';
import { StaticCityView } from '../tiranastreets-november/street-career/StaticCityView';
import { cityAltitude } from '../tirana-east/cityTerrain.mjs';

it('streams the same overhead spans at walking and driving speeds, with independent day and night light',()=>{
  const flag=new T.Texture();
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((url,done)=>{
    expect(url).toMatch(/^data:image\/svg\+xml/);
    done?.(flag);
    return flag;
  });
  const layer=new BoulevardLights();
  try {
    layer.update({x:1700,z:420});
    expect(layer.group.visible).toBe(false);
    expect(load).not.toHaveBeenCalled();
    const viewer={x:48,z:300};
    layer.update(viewer);
    expect(layer.group.children.length).toBe(3);
    const [wire,globes,flags]=layer.group.children as T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    expect(flags.material.map).toBe(flag);
    const full=globes.count;
    expect(full).toBeGreaterThan(3);
    for (const mesh of [wire,globes,flags]) {
      mesh.geometry.computeBoundingBox();
      expect(mesh.geometry.boundingBox!.min.y).toBeGreaterThan(6);
      expect(mesh.count).toBe(full);
    }
    const version=globes.instanceMatrix.version;
    layer.setNight(1);
    layer.update(viewer);
    expect(globes.instanceMatrix.version).toBe(version);
    expect(globes.material.emissiveIntensity).toBeGreaterThan(1);
    layer.update(viewer,true);
    expect(globes.count).toBeLessThan(full);
    layer.update({x:0,z:-300});
    expect(layer.group.visible).toBe(false);
    layer.update(viewer);
    expect(globes.count).toBe(full);
    expect(load).toHaveBeenCalledOnce();
    const disposed=vi.spyOn(flag,'dispose');
    layer.dispose();
    layer.dispose();
    expect(disposed).toHaveBeenCalledOnce();
    expect(layer.group.children).toHaveLength(0);
  } finally {
    load.mockRestore();
    layer.dispose();
  }
});

it('releases a late texture after the boulevard is retired',()=>{
  let complete:((texture:T.Texture)=>void)|undefined;
  const texture=new T.Texture(), disposed=vi.spyOn(texture,'dispose');
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((_,done)=>{
    complete=done;
    return texture;
  });
  try {
    const layer=new BoulevardLights();
    layer.update({x:89,z:500});
    layer.dispose();
    complete?.(texture);
    expect(disposed).toHaveBeenCalledOnce();
    expect(layer.group.visible).toBe(false);
  } finally { load.mockRestore(); }
});

it('keeps every visible, terrain-adjusted span through camera cuts and streams the full set outside Career',()=>{
  const load=vi.spyOn(T.TextureLoader.prototype,'load').mockImplementation((_,done)=>{
    const flag=new T.Texture();
    done?.(flag);
    return flag;
  });
  const layer=new BoulevardLights(), reference=new BoulevardLights();
  const view=new StaticCityView();
  view.overhead=layer;
  const camera=new T.PerspectiveCamera(66,390/844,.035,550);
  const matrix=new T.Matrix4(),point=new T.Vector3(),clip=new T.Frustum();
  try{
    const viewer={x:48,z:300};
    for(const battery of [false,true]){
      reference.update(viewer,battery);
      const all=reference.group.children as T.InstancedMesh[];
      const total=all[0].count;
      for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2,0]){
        layer.setNight(1);
        layer.update(viewer,battery);
        camera.position.set(viewer.x,1.72,viewer.z);
        camera.rotation.set(.14,yaw,0,'YXZ');
        view.select(camera);
        clip.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
        const datum=cityAltitude(viewer.x,viewer.z);
        const visible=layer.group.children as T.InstancedMesh[];
        const n=layer.group.visible?visible[0].count:0;
        expect(n).toBeLessThan(total);
        if(yaw===0||yaw===Math.PI)expect(n).toBeGreaterThan(0);
        // This position is only 2 m from the span at z=302. Looking
        // sideways can still see the end even when the centre is outside.
        if(Math.abs(yaw)===Math.PI/2)expect(n).toBeLessThanOrEqual(1);
        const retained=new Set<number>();
        for(let i=0;i<n;i++){
          visible[0].getMatrixAt(i,matrix);
          retained.add(matrix.elements[14]);
          for(const mesh of visible){
            expect(mesh.count).toBe(n);
            expect(mesh.instanceMatrix.getComponent(i,14)).toBe(matrix.elements[14]);
          }
        }
        // A discarded span must have no visible vertex in any of its
        // three meshes. The renderer lifts every vertex independently.
        for(const mesh of all){
          const p=mesh.geometry.getAttribute('position');
          for(let i=0;i<total;i++){
            mesh.getMatrixAt(i,matrix);
            if(retained.has(matrix.elements[14]))continue;
            let hit=false;
            for(let v=0;v<p.count;v++){
              point.fromBufferAttribute(p,v).applyMatrix4(matrix);
              point.y+=cityAltitude(point.x,point.z)-datum;
              if(clip.containsPoint(point)){hit=true;break;}
            }
            expect(hit).toBe(false);
          }
        }
        view.restore();
      }
    }
    camera.rotation.set(-Math.PI/2,0,0,'YXZ');
    view.select(camera);
    expect(layer.group.visible).toBe(false);
    view.restore();
    camera.rotation.set(.14,0,0,'YXZ');
    view.select(camera);
    expect(layer.group.visible).toBe(true);
    view.restore();
    layer.update({x:1600,z:320});
    view.select(camera);
    expect(layer.group.visible).toBe(false);
  } finally {
    layer.dispose();reference.dispose();load.mockRestore();
  }
});
