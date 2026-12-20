// @vitest-environment node
import {expect,test,vi} from 'vitest';
import * as T from 'three';
import {BuildingAccessVisuals} from './BuildingAccessVisuals';
import type {StreetSimulation} from './StreetSimulation.mjs';

test('home flights batch treads and rails nearby, release distant geometry and reuse shared material',()=>{
 const scene=new T.Scene(),view=new BuildingAccessVisuals(scene,undefined,[]);
 const point={x:0,y:0,z:0};
 const flight={id:'tirana-home-stair:fixture',start:point,treads:
  [0,1,2,3,4].map(i=>({x:0,y:.18*Math.min(i+1,4),z:i*.29,ux:1,uz:0,nx:0,nz:1,h:.18,d:.3,w:2.1}))};
 const sim={world:{royaleRoofStairs:[],residentialRoofStairs:[flight]},player:{x:320,z:0},
  body:{y:0},state:{mode:'solo'},access:{parachute:{open:false}}} as unknown as StreetSimulation;
 const frame=(x:number)=>{
  sim.player.x=x;
  view.update(1,sim);
  return scene.getObjectByName(flight.id);
 };
 expect(frame(320)).toBeUndefined();
 const first=frame(6)!;
 expect(first.visible).toBe(true);
 expect(first.children).toHaveLength(3);
 const mesh=first.children[0] as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 const release=vi.spyOn(mesh.geometry,'dispose');
 const releasePaint=vi.spyOn(mesh.material,'dispose');
 expect(frame(171)?.visible).toBe(false);
 expect(frame(162)).toBe(first);
 expect(release).not.toHaveBeenCalled();
 expect(frame(219)).toBeUndefined();
 expect(release).toHaveBeenCalledOnce();
 expect(releasePaint).not.toHaveBeenCalled();
 const second=frame(4)!;
 expect(second).not.toBe(first);
 expect((second.children[0] as T.Mesh).material).toBe(mesh.material);
 view.dispose();
 expect(releasePaint).toHaveBeenCalledOnce();
 expect(scene.children).toHaveLength(0);
});
