// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD as tirana} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';
import {MARKET_ID} from './oldTownExterior.mjs';
import {ReferenceFacades} from './ReferenceFacades';

for(const [name,world] of [['Tirana 27',tirana],['Racing',racing]] as const){
 it(name+' keeps Pazari steel inside the glass perimeter with open spans under each girder',()=>{
  const ring=world.buildings.find(b=>b.id===MARKET_ID)!.p;
  const [a,b,,d]=ring;
  const across=new T.Vector3(b[0]-a[0],0,b[1]-a[1]);
  const width=across.length(),vx=d[0]-a[0],vz=d[1]-a[1];
  const det=across.x*vz-across.z*vx;
  const layer=new ReferenceFacades(world,new Set([MARKET_ID]));
  try{
   const meshes=layer.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
   expect(meshes.length).toBeLessThanOrEqual(15);
   expect(meshes.reduce((n,m)=>n+m.geometry.attributes.position.count/3,0)).toBeLessThan(8600);
   const frame=meshes.find(m=>m.material.color.getHex()===0x40494b)!;
   const points=frame.geometry.attributes.position;
   let margin=1;
   for(let i=0;i<points.count;i++){
    const dx=points.getX(i)-a[0],dz=points.getZ(i)-a[1];
    const u=(dx*vz-dz*vx)/det,v=(dz*across.x-dx*across.z)/det;
    margin=Math.min(margin,u,v,1-u,1-v);
   }
   expect(margin).toBeGreaterThan(0);
   // Sight across each longitudinal section halfway between post and rafter.
   const direction=across.clone().normalize();
   for(const [u,y] of [[.012,4.755],[.49,4.76],[.988,4.684]]){
    const hit=(height:number)=>{
     const origin=new T.Vector3(a[0]+vx*.12,height,a[1]+vz*.12)
      .addScaledVector(direction,u*width-.5);
     return new T.Raycaster(origin,direction,0,1).intersectObject(frame,false)[0]?.distance;
    };
    expect(hit(y-.018)).toBeCloseTo(.38,2);
    expect(hit(y-.125)).toBeCloseTo(.465,2);
    expect(hit(y-.232)).toBeCloseTo(.38,2);
    expect(hit(4.3)).toBeUndefined();
    expect(hit(1.7)).toBeUndefined();
   }
  }finally{layer.dispose();}
 });
}
