// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {INTERNATIONAL_HOTEL_WAY,INTERNATIONAL_HOTEL_ROOF,INTERNATIONAL_HOTEL_PODIUM,internationalHotelTower} from './internationalHotelVolumes.mjs';
import {ReferenceFacades} from './ReferenceFacades';

const way=WORLD.buildings.find(b=>b.id===INTERNATIONAL_HOTEL_WAY)!;
const only=new Set([INTERNATIONAL_HOTEL_WAY]);
const original=()=>new ReferenceFacades(WORLD,only);
const revised=()=>new ReferenceFacades(WORLD,only,{internationalHotel:true});
const box=(o:ReferenceFacades)=>new T.Box3().setFromObject(o.group,true);

it('corrects the 21 m placeholder from its existing site without altering shared game data',()=>{
  const snapshot=JSON.stringify(way),a=original(),b=revised();
  try{
    expect(way.h).toBe(21);
    expect(box(a).max.y).toBeLessThan(28);
    expect(box(b).max.y).toBeGreaterThan(INTERNATIONAL_HOTEL_ROOF);
    expect(box(b).max.y).toBeLessThan(58);
    expect(box(b).min.y).toBeCloseTo(0);
    expect(b.group.children[0].userData.osmWay).toBe(INTERNATIONAL_HOTEL_WAY);
    expect(JSON.stringify(way)).toBe(snapshot);
  }finally{a.dispose();b.dispose();}
});

it('retains a narrower upper volume and 12 tower glazing levels with bounded geometry',()=>{
  const o=revised();
  try{
    const p=internationalHotelTower(way.p)!;
    const along=(q:number[])=>p.south.nz*(q[0]-p.centre.x)-p.south.nx*(q[1]-p.centre.z);
    const spans=(ps:number[][])=>Math.max(...ps.map(along))-Math.min(...ps.map(along));
    expect(spans(p.ring)).toBeLessThan(spans(way.p)*.65);
    const meshes=o.group.children[0].children as T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>[];
    expect(meshes.length).toBeLessThanOrEqual(10);
    const levels=new Set<number>();
    let triangles=0;
    for(const m of meshes){
      const g=m.geometry,pg=g.getAttribute('position');triangles+=pg.count/3;
      if(!m.material.userData.internationalHotelGlazing)continue;
      for(let i=0;i<pg.count;i+=3){
        const y=Math.min(pg.getY(i),pg.getY(i+1),pg.getY(i+2));
        if(y>INTERNATIONAL_HOTEL_PODIUM)levels.add(Math.round(y*100));
      }
    }
    expect(levels.size).toBe(12);
    expect(triangles).toBeLessThan(6000);
  }finally{o.dispose();}
});
