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
  ['1188700754',25.6,8],['725980211',25.6,8],['443666780',22.4,7],
  ['462428113',16,5],['462428112',16,5],['1264125166',6.4,2],['443666789',19.2,6],
  ['1210708942',19.2,6],
  ['651919188',16,5],
  ['1176708948',19.2,6],['1210708945',16,5],['1210708944',12.8,4],['1256330706',25.6,8],
  ['1226927901',16,5],['1307361239',12.8,4],['1307361237',16,5],
  ['478500683',16,5],['1313244486',16,5],['478500680',16,5],
  ['295122366',9.6,3],['318664788',12.8,4],['403520577',19.2,6],
  ['419299141',16,5],['728126297',6.4,2],['730225965',22.4,7],
  ['1115503303',12.8,4],['1172625943',12.8,4],['1184338118',16,5],
  ['1185063311',35.2,11],['1255400269',16,5],['1290356267',19.2,6],
  ['1300707929',9.6,3],['1313105632',22.4,7],['1313105638',16,5],
  ['730235648',6.4,2],['1170399860',22.4,7],['1178662349',12.8,4],
  ['1177347031',16,5],['459234223',9.6,3],['1280989534',28.8,9],['449530204',25.6,8],
  ['380042288',9.6,3],['424832544',19.2,6],['480743939',6.4,2],['732730001',9.6,3],
  ['1185063314',12.8,4],['1232994921',22.4,7],['1268839477',12.8,4],['1317722127',12.8,4],
  ['1539134582',19.2,6],
  ['713119300',6.4,2],['56015578',9.6,3],['1211063208',9.6,3],['1241934700',12.8,4]] as const){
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
  function checkTop(root:THREE.Object3D,expectedTop:number=height){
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
   expect(top-buildingGround(raw)).toBeCloseTo(expectedTop,4);
  }
  try{
   checkTop(close);
   for(const _ of internal.buildDistrict(district)){/* complete all batches */}
   // The Selim Brahja district shell includes the 2.7 m hipped roof above the walls.
   checkTop(district.root!,id==='459234223'?height+2.7:id==='480743939'?height+2.4:height);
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
