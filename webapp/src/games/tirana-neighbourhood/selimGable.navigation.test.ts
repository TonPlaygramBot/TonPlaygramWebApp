import {expect,test} from 'vitest';
import {reviewedBuildingHeight} from '../tirana-city-source/reviewedBuildingHeights.mjs';
import {NEIGHBOURHOOD} from './data.mjs';
import {appendBuildingShell,type ShellBatch} from './buildingShell';
import {hasSelimGable,selimGable} from './selimGable';

const raw=NEIGHBOURHOOD.buildings.find(b=>b.id==='480743939');
const house=reviewedBuildingHeight(raw);

test('the Selim Brahja pitch requires the corrected outline and yields to mapped roof data',()=>{
 expect(hasSelimGable(house)).toBe(true);
 expect(selimGable(raw)).toBeNull();
 const moved=house.p.map(([x,z]:number[],i:number)=>[x,i===2?z+.01:z]);
 for(const patch of [
  {id:'480743940'},{visualLevels:1},{h:3.2},{p:moved},{visualHeightSource:null},
  {part:true},{roofHeight:1},{roofShape:'flat'},
  ...['height','building:levels','building:colour','building:material','roof:shape','roof:material','roof:height','roof:colour']
   .map(k=>({tags:{...house.tags,[k]:'1'}}))
 ])expect(selimGable({...house,...patch})).toBeNull();
});

test('both shell formats share flush eaves and an 8.8 m ridge perpendicular to the street',()=>{
 const base=12.5;
 const draw=(batch?:ShellBatch)=>{
  const p:number[]=[],c:number[]=[],facades:number[]=[],windows:number[]=[];
  appendBuildingShell(house,p,c,facades,windows,undefined,batch,base);
  expect(c.length).toBe(p.length);
  expect(windows.slice(-18*4).every(v=>v===0)).toBe(true);
  return p.slice(-18*3);
 };
 const batch:ShellBatch={indices:[],normals:[],uv:[]};
 const p=draw(batch);
 expect(draw()).toEqual(p);
 const normals=batch.normals.slice(-p.length);
 const ridge=new Set<string>(),eaves=new Set<string>();
 for(let i=0;i<p.length;i+=3){
  const x=p[i],y=p[i+1]-base,z=p[i+2];
  if(i<18)expect(normals[i+1]).toBeCloseTo(0);
  else expect(normals[i+1]).toBeGreaterThan(0);
  if(y>house.h+.001){
   expect(y).toBeCloseTo(8.8);
   ridge.add([x,z].join(','));
  }else{
   expect(y).toBeCloseTo(6.4);
   eaves.add([x,z].join(','));
  }
 }
 expect(eaves).toEqual(new Set(house.p.map((q:number[])=>q.join(','))));
 expect(ridge.size).toBe(2);
 const [[ax,az],[bx,bz]]=house.p;
 const [[x,z],[u,v]]=Array.from(ridge,key=>key.split(',').map(Number));
 expect(x).toBeCloseTo((ax+bx)/2);
 expect(z).toBeCloseTo((az+bz)/2);
 expect((u-x)*(bx-ax)+(v-z)*(bz-az)).toBeCloseTo(0);
});
