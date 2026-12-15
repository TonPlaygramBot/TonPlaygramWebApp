import {test,expect} from 'vitest';
import * as THREE from 'three';
import {MappedBuildingCells} from './MappedBuildingCells';
import {NEIGHBOURHOOD} from './data.mjs';
import {EAST} from '../tirana-east/data.mjs';
import {windowRows} from './buildingAppearance';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {WORLD as streets} from '../tiranastreets/shared/world.mjs';
import {WORLD as november} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as racing} from '../kartroyale/racingWorld.mjs';

test('reviewed regional shells, visible storeys, collision and distant silhouettes agree',()=>{
 const rawBuildings=[...NEIGHBOURHOOD.buildings,...EAST.buildings];
 for(const [id,height,levels] of [['838247433',25.6,8],['1210631491',22.4,7],['1512253127',25.6,8],
  ['383063109',6.4,2],['456810062',6.4,2],['474922329',12.8,4],['726001462',6.4,2],['1248895609',6.4,2],
  ['1188700754',25.6,8],['725980211',25.6,8],['443666780',22.4,7]] as const){
  const raw=rawBuildings.find(b=>b.id===id);
  expect(raw.h).toBe(id==='838247433'?1:3.2);
  const wall=new THREE.MeshStandardMaterial(),glass=new THREE.MeshStandardMaterial();
  const cells=new MappedBuildingCells([raw],wall,glass,false,false,true);
  const internal=cells as unknown as {
   buckets:{buildings:typeof raw[]}[];
   districts:{buildings:{building:typeof raw}[];root?:THREE.Group}[];
   buildDistrict(district:unknown):Iterable<void>;
  };
  const [near]=internal.buckets[0].buildings;
  const [district]=internal.districts;
  expect(district.buildings[0].building).toBe(near);
  expect(near.p).toBe(raw.p);
  expect(near.tags).toBe(raw.tags);
  expect(windowRows(near)).toHaveLength(levels);
  const close=cells.build([near]);
  function checkTop(root:THREE.Object3D){
   let top=-Infinity;
   root.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||o.material!==wall)return;
    o.geometry.computeBoundingBox();
    top=Math.max(top,o.geometry.boundingBox.max.y);
   });
   expect(top-buildingGround(raw)).toBeCloseTo(height,4);
  }
  try{
   checkTop(close);
   for(const _ of internal.buildDistrict(district)){/* complete all batches */}
   checkTop(district.root!);
   for(const world of [streets,november,racing]){
    const rows=world.buildings.filter(b=>String(b.id)===id);
    expect(rows).toHaveLength(1);
    expect(rows[0].h).toBe(height);
    expect(rows[0].p).toEqual(raw.p);
   }
  }finally{
   close.traverse(o=>{if(o instanceof THREE.Mesh)o.geometry.dispose();});
   cells.dispose();wall.dispose();glass.dispose();
  }
 }
},30000);
