// @vitest-environment node
import {expect,it,vi,afterEach} from 'vitest';
import * as T from 'three';
import {shopOpen,weeklyIntervals,weekMinute,shutterTravel,signPower} from './retailClock';
import {doorHours,schedules} from './shopHours';
import {ShopLettering} from './ShopLettering';
import {ProjectingSigns,projectingSign} from './ProjectingSigns';
import {windowPlan} from './shopWindows.mjs';

afterEach(()=>vi.unstubAllGlobals());
const idFor=(hours:string)=>[...doorHours.keys()].find(k=>schedules[doorHours.get(k)!]===hours)!;
const cafe={id:'abc',buildingId:'1',width:4,kind:'cafe'};
const plan=windowPlan(cafe)!;
const matrix=new T.Matrix4();

it('covers only sourced schedules and carries an overnight shift across the weekly boundary',()=>{
 expect(doorHours.size).toBe(318);
 expect(schedules.length).toBeLessThanOrEqual(144);
 expect(shopOpen('absent',0)).toBeUndefined();
 expect(shopOpen(idFor('24/7'),undefined)).toBeUndefined();
 for(const [id,slot] of doorHours){
  const spans=weeklyIntervals(schedules[slot]);
  expect(spans.every(m=>Number.isInteger(m)&&m>=0&&m<=7*1440)).toBe(true);
  expect(shopOpen(id,spans[0])).toBe(true);
 }
 const night=idFor('Mo-Su 10:00-03:00');
 expect(shopOpen(night,weekMinute(2.99,0))).toBe(true);
 expect(shopOpen(night,weekMinute(3,0))).toBe(false);
 expect(shopOpen(night,weekMinute(10,0))).toBe(true);
 expect(shopOpen(night,weekMinute(1,7))).toBe(true);
 const one=idFor('Mo-Sa 07:45-21:15; Su 07:45-13:15,15:15-21:15');
 expect(shopOpen(one,weekMinute(14,6))).toBe(false);
 expect(shopOpen(one,weekMinute(15.25,6))).toBe(true);
 expect(shopOpen(one,weekMinute(14,0))).toBe(true);
 const weekdays=idFor('Mo-Fr 08:00-16:30');
 expect(shopOpen(weekdays,weekMinute(10,6))).toBe(false);
 expect(weeklyIntervals('Fr 21:00-02:00; Sa off')).toEqual([7020,7320]);
 expect(weeklyIntervals('We-Mo 09:00-20:00')).toHaveLength(12);
});

it('keeps both the status and weekly plate inside the door with no overflow when slots are reused',()=>{
 const signs=new ShopLettering(),m=new T.Matrix4(),id=idFor('24/7');
 for(const open of [false,true]){
  signs.begin();
  signs.add(id,plan,matrix,2,false,open);
  const {mesh}=signs;
  expect(mesh.count).toBe(3);
  const atlas=mesh.geometry.getAttribute('letteringCell');
  expect(atlas.getX(1)).toBeCloseTo(open?0:208/1536);
  mesh.getMatrixAt(1,m);
  const min=m.elements[13]-m.elements[5]*.5;
  mesh.getMatrixAt(2,m);
  expect(min).toBeGreaterThan(m.elements[13]+m.elements[5]*.5);
  for(let k=0;k<80;k++)signs.add(id,plan,matrix,4,false,open);
  expect(mesh.count).toBeLessThanOrEqual(48);
 }
 signs.dispose();
});

it('reserves bespoke facades, barber poles and pharmacy crosses and fits the two-sided enamel under a canopy',()=>{
 const shaded=projectingSign(cafe,plan,true)!;
 expect(shaded.x).toBeLessThan(0);
 for(const site of [{...cafe,shallowMount:true},{...cafe,visualStyle:'West'},{...cafe,width:2}])
  expect(projectingSign(site,plan,false)).toBeUndefined();
 for(const kind of ['pharmacy','hairdresser'])
  expect(projectingSign(cafe,windowPlan({...cafe,kind}),false)).toBeUndefined();
 vi.stubGlobal('Path2D',class {});
 vi.stubGlobal('document',{createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>{}})})});
 const signs=new ProjectingSigns(),{mesh}=signs;
 const m=new T.Matrix4();
 for(const battery of [false,true]){
  signs.begin();
  signs.add(shaded,matrix,55,battery);
  expect(mesh.count).toBe(0);
  for(let j=0;j<30;j++)signs.add(shaded,matrix,3,battery,j===0);
  signs.end();
  expect(mesh.count).toBe(battery?6:18);
  expect(mesh.visible).toBe(true);
  mesh.getMatrixAt(0,m);
  const bounds=new T.Box3().setFromBufferAttribute(mesh.geometry.attributes.position as T.BufferAttribute).applyMatrix4(m);
  expect(bounds.max.y).toBeLessThan(2.6);
  expect(bounds.min.y+.12).toBeGreaterThan(2.16);
  const cells=mesh.geometry.attributes.enamel;
  expect(cells.getY(0)).toBe(1);expect(cells.getY(1)).toBe(0);
  const n=mesh.geometry.attributes.normal,uv=mesh.geometry.attributes.uv;
  const dirs=new Set<number>();
  for(let i=0;i<n.count;i++)if(uv.getX(i)>=0)dirs.add(Math.sign(n.getX(i)));
  expect([...dirs].sort()).toEqual([-1,1]);
 }
 const clean=vi.spyOn(mesh.material.map!,'dispose');
 signs.dispose();
 expect(clean).toHaveBeenCalledTimes(1);
});

it('moves shutters only in the minute before an actual change, including overnight and split shifts',()=>{
 const roll=(id:string,m:number,fraction=.5)=>shutterTravel(id,m,shopOpen(id,m),fraction);
 const one=idFor('Mo-Sa 07:45-21:15; Su 07:45-13:15,15:15-21:15');
 expect(roll(one,weekMinute(13.25,6)-1)).toBe(.5);
 expect(roll(one,weekMinute(13.25,6))).toBe(0);
 expect(roll(one,weekMinute(15.25,6)-1,.75)).toBeGreaterThan(.5);
 const night=idFor('Mo-Su 10:00-03:00');
 expect(roll(night,10079)).toBe(0);
 expect(roll(night,179)).toBe(.5);
 expect(roll('absent',179)).toBe(0);
 expect(roll(idFor('24/7'),10079)).toBe(0);
 const bike={...cafe,kind:'shop',shop:'bicycle'};
 expect(projectingSign(bike,windowPlan(bike),false)?.slot).toBe(16);
 expect(projectingSign({...bike,shallowMount:true},windowPlan(bike),false)).toBeUndefined();
});

it('dims the emissive sign with its shutter and leaves unrecorded hours alone',()=>{
 expect(signPower(undefined,0)).toBe(1);
 expect(signPower(true,0)).toBe(1);
 expect(signPower(false,0)).toBeCloseTo(.06);
 for(const t of [0,.25,.5,.75,1]){
  expect(signPower(false,t)).toBeCloseTo(signPower(true,1-t));
 }
});
