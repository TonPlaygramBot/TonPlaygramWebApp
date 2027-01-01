import {test,expect} from 'vitest';
import * as THREE from 'three';
import {NEIGHBOURHOOD} from './data.mjs';
import {EAST} from '../tirana-east/data.mjs';
import {MappedBuildingCells} from './MappedBuildingCells';
import {windowRows} from './buildingAppearance';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {WORLD as streets} from '../tiranastreets/shared/world.mjs';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';

const ids=['1317373407','1317373408','1317373409','1317373413','1317373410','1317373411'];
const raw=[...NEIGHBOURHOOD.buildings,...EAST.buildings];
const source=(id:string)=>raw.find(b=>b.id===id)!;

for(const id of ids)test(`Kaimi ${id}: seven levels in near, far and three real city worlds`,()=>{
 const b=source(id);
 expect(b.h).toBe(3.2);
 expect(b.heightSource).toBe('unknown');
 const r=reviewedBuildingHeight(b,raw);
 expect(r.h).toBe(22.4);
 expect(r.visualLevels).toBe(7);
 expect(r.p).toBe(b.p);
 expect(r.tags).toBe(b.tags);
 expect(r.reviewedWall).toBeUndefined();
 expect(r.visualHeightSource).toBe('https://www.kaimi.kontakt.al/sites/default/files/fotogaleri/8-new.jpg');
 expect(windowRows(r)).toHaveLength(7);
 const wall=new THREE.MeshStandardMaterial(),glass=new THREE.MeshStandardMaterial();
 const cells=new MappedBuildingCells([b],wall,glass,false,false,true);
 const internal=cells as unknown as {buckets:{buildings:typeof raw}[];districts:{buildings:{building:typeof b}[];root?:THREE.Group}[];buildDistrict(district:unknown):Iterable<void>;};
 const [near]=internal.buckets[0].buildings;
 const [district]=internal.districts;
 expect(near.h).toBe(22.4);
 expect(district.buildings[0].building).toBe(near);
 const polygon=b.p.map(p=>new THREE.Vector2(p[0],p[1]));
 const tri=THREE.ShapeUtils.triangulateShape(polygon,[]);
 expect(tri.length).toBeGreaterThan(0);
 const largest=tri.map(t=>({t,area:Math.abs(THREE.ShapeUtils.area(t.map(i=>polygon[i])))})).sort((a,b)=>b.area-a.area)[0].t;
 const [x,z]=largest.reduce((p,i)=>[p[0]+polygon[i].x/3,p[1]+polygon[i].y/3],[0,0]);
 const verify=(root:THREE.Object3D)=>{
  root.updateMatrixWorld(true);
  const ray=new THREE.Raycaster(new THREE.Vector3(x,100,z),new THREE.Vector3(0,-1,0));
  const hit=ray.intersectObject(root,true).find(h=>h.object instanceof THREE.Mesh&&h.object.material===wall);
  expect(hit).not.toBeUndefined();
  expect(hit!.point.y-buildingGround(b)).toBeCloseTo(22.4,4);
 };
 const close=cells.build([near]);
 try{
  verify(close);
  for(const _ of internal.buildDistrict(district)){/* settle actual district batches */}
  verify(district.root!);
  for(const w of [streets,november,racing]){
   const rows=w.buildings.filter(x=>String(x.id)===id);
   expect(rows).toHaveLength(1);
   expect(rows[0].h).toBe(22.4);
   expect(rows[0].p).toEqual(b.p);
  }
 }finally{
  close.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
  cells.dispose();wall.dispose();glass.dispose();
 }
});

test('Kaimi source guards: never apply old Mangalem IDs, moved outline, explicit height or part',()=>{
 for(const id of ids){
  const b=source(id);
  const mutations=[
   {...b,p:b.p.map((p,i)=>i===1?[p[0]+.01,p[1]]:p)},
   {...b,tags:{...b.tags,height:'21'}},
   {...b,tags:{...b.tags,'building:levels':'5'}},
   {...b,tags:{...b.tags,building:'yes'}},
   {...b,tags:{...b.tags,'building:part':'yes'}},
   {...b,part:true}, {...b,roofHeight:2}, {...b,minHeight:1},
  ];
  for(const row of mutations)expect(reviewedBuildingHeight(row,raw)).toBe(row);
 }
 for(let i=1512253120;i<=1512253125;i++){
  const b=source(String(i));
  expect(reviewedBuildingHeight(b,raw)).toBe(b);
  for(const w of [streets,november,racing])expect(w.buildings.find(x=>String(x.id)===b.id)?.h).toBe(3.2);
 }
});
