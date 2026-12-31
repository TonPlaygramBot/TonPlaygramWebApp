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

const rawBuildings=[...NEIGHBOURHOOD.buildings,...EAST.buildings];
const samples=[['838247433',25.6,8],['1210631491',22.4,7],['1512253127',25.6,8],
  ['173614256',6.4,2],['463111206',6.4,2],['454115131',19.2,6],['289794187',16,5],
  ['1312988322',38.4,12],
  ['1175486093',16,5],
  ['713118668',16,5],
  ['713118669',16,5],
  ['1313225222',19.2,6],
  ['1115505114',19.2,6],
  ['725886387',9.6,3],
  ['725694958',25.6,8],
  ['1313105622',22.4,7],
  ['725919733',19.2,6],
  ['1313105632',22.4,7],
  ['1175780292',22.4,7],['1222377840',16,5],['1222377843',25.6,8],['1290356267',19.2,6],['1177347031',16,5],['479939690',9.6,3],
  ['383063109',6.4,2],['456810062',6.4,2],['474922329',12.8,4],['726001462',6.4,2],['1248895609',6.4,2],
  ['1188700754',25.6,8],['725980211',25.6,8],['443666780',22.4,7],
  ['462428113',16,5],['462428112',16,5],['1264125166',6.4,2],['443666789',19.2,6],
  ['1210708942',19.2,6],
  ['651919188',16,5],
  ['1176728866',28.8,9],['1176728867',28.8,9],['1303992485',9.6,3],['1290434628',22.4,7],
  ['1300707933',9.6,3],['1300707934',9.6,3],['1300707929',9.6,3],
  ['1184338118',16,5],['1539134582',19.2,6],['380042288',9.6,3],['480743939',6.4,2],
  ['1267688573',12.8,4],['449530204',25.6,8],['1307773703',12.8,4],['1232994921',22.4,7],['1317722127',12.8,4],
  ['732730001',9.6,3],['424832544',19.2,6],['1268839477',12.8,4],['1210708944',12.8,4],['1185063314',12.8,4],
  ['682795203',19.2,6],['475693726',12.8,4],['726958441',12.8,4],
  ['713119300',6.4,2],['56015578',9.6,3],['1211063208',9.6,3],['1241934700',12.8,4]] as const;
for(const [id,height,levels] of samples){
 test(`${id} regional shells, visible storeys, collision and distant silhouettes agree`,()=>{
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
   const corners=raw.p.map(()=>-Infinity);
   root.traverse(o=>{
    if(!(o instanceof THREE.Mesh)||o.material!==wall)return;
    o.geometry.computeBoundingBox();
    top=Math.max(top,o.geometry.boundingBox.max.y);
    if(id==='1264125166'){
     const pos=o.geometry.getAttribute('position');
     for(let i=0;i<pos.count;i++)raw.p.forEach(([x,z]:number[],j:number)=>{
      if(Math.hypot(x-pos.getX(i),z-pos.getZ(i))<.001)corners[j]=Math.max(corners[j],pos.getY(i));
     });
    }
   });
   // The central room is higher than all four corners of the restaurant.
   if(id==='1264125166')for(const y of corners)expect(y-buildingGround(raw)).toBeCloseTo(3.2,4);
   expect(top-buildingGround(raw)).toBeCloseTo(id==='480743939'?8.8:height,4);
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
 },30000);
}
