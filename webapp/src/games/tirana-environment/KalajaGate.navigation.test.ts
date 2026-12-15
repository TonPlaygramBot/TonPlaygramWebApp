// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {KalajaGate} from './KalajaGate';
import {streetProjection,streetSurfaceStyle} from '../tirana-neighbourhood/streetCorridorMaterial.mjs';

for(const [game,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
  it(game+' matches the actual retained walks, including the castle and paving east of the promenade',()=>{
    const paths=world.roads.filter(r=>r.a[0]>25&&r.a[0]<487&&r.a[1]>63&&r.a[1]<246&&streetSurfaceStyle(r)===18);
    expect(paths).toHaveLength(55);
    const bands=paths.filter(r=>!!streetProjection(r,18));
    expect(bands).toHaveLength(16);
    expect(bands.every(r=>r.name==='Shëtitorja Murat Toptani')).toBe(true);
    expect(paths.filter(r=>r.name==='Kalaja e Tiranës')).toHaveLength(18);
    expect(paths.every(r=>r.walk)).toBe(true);
  });

  it(game+' retains a real walk-through gate and only draws it in range',()=>{
    const gate=new KalajaGate(world);
    const group=new T.Group();
    gate.update(group,0,0,150);
    expect(group.children).toHaveLength(0);
    gate.update(group,283,108,150);
    expect(group.children).toHaveLength(1);
    const mesh=group.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
    mesh.updateMatrixWorld(true);
    const p=mesh.geometry.getAttribute('position');
    expect(p.count).toBe(mesh.geometry.getAttribute('color').count);
    expect(p.count).toBeLessThan(36000);
    expect(p.array.every(Number.isFinite)).toBe(true);
    const probe=(x:number,y:number)=>{
      const origin=mesh.localToWorld(new T.Vector3(x,y,2));
      const direction=new T.Vector3(0,0,-1).applyQuaternion(mesh.quaternion);
      return new T.Raycaster(origin,direction,0,4).intersectObject(mesh).length;
    };
    for(const x of [-1.7,0,1.7])expect(probe(x,2.35)).toBe(0);
    for(const x of [-4,0,4])expect(probe(x,6.1)).toBeGreaterThan(0);
    for(const x of [-4,4])expect(probe(x,1.3)).toBeGreaterThan(0);
    gate.update(group,0,0,108);
    expect(mesh.visible).toBe(false);
    gate.update(group,280,100,108);
    expect(mesh.visible).toBe(true);
    expect(group.children).toHaveLength(1);
    const dispose=[vi.spyOn(mesh.geometry,'dispose'),vi.spyOn(mesh.material,'dispose')];
    gate.dispose();
    gate.dispose();
    expect(group.children).toHaveLength(0);
    for(const call of dispose)expect(call).toHaveBeenCalledTimes(1);
  });
}
it('keeps the approach clear when a race ribbon crosses the masonry',()=>{
  const gate=new KalajaGate(racing,(x,z,pad)=>Math.hypot(x-277,z-117)<pad);
  const group=new T.Group();
  gate.update(group,280,100,150);
  expect(group.children).toHaveLength(0);
});
