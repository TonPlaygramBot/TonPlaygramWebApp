// @vitest-environment node
import {expect,it} from 'vitest';
import * as T from 'three';
import {StreetCovers} from './StreetCovers';
import {UrbanRoadCells} from './UrbanRoadCells';

const sites=Array.from({length:24},(_,i)=>({x:3*(i-12),z:0,yaw:.1*i}));
const viewer={x:0,z:0};

function street(){
 const group=new T.Group(),owner=new T.Group(),covers=new StreetCovers(group);
 covers.add(owner,sites);
 covers.update(viewer,false);
 return {group,owner,covers};
}

it('holds water on a stable minority of real lids only after sustained rain, and drains it gradually',()=>{
 const {group,covers}=street();
 try{
   expect(covers.updateDrainage(0,.48)).toHaveLength(0);
   expect(covers.updateDrainage(150,.48)).toHaveLength(0);
   expect(covers.updateDrainage(500,1)).toHaveLength(0);
   expect(covers.updateDrainage(501,1)).toHaveLength(0);
   expect(group.children).toHaveLength(1);
   const pools=covers.updateDrainage(518,1);
   expect(pools.length).toBeGreaterThan(0);
   expect(pools.length).toBeLessThan(sites.length/2);
   for(const pool of pools){
     expect(sites).toContainEqual({x:pool.x,z:pool.z,yaw:pool.yaw});
     expect(pool.amount).toBeGreaterThan(0);
     expect(pool.amount).toBeLessThan(1);
   }
   const leaves=group.children[1] as T.InstancedMesh;
   expect(leaves.count).toBe(pools.length);
   expect(leaves.geometry.getAttribute('position').count/3).toBeLessThanOrEqual(24);
   const n=leaves.geometry.getAttribute('normal');
   for(let i=0;i<n.count;i++)expect(n.getY(i)).toBeGreaterThan(0);
   const amount=pools[0].amount,version=leaves.instanceMatrix.version;
   expect(covers.updateDrainage(524,1)[0].amount).toBeGreaterThan(amount);
   expect(leaves.instanceMatrix.version).toBe(version);
   expect(covers.updateDrainage(532,0)[0].amount).toBeLessThan(amount);
   expect(covers.updateDrainage(600,0)).toHaveLength(0);
   expect(leaves.visible).toBe(false);
 }finally{covers.dispose();}
});

it('is cadence independent and reuses the same catchment across streaming and quality changes',()=>{
 const run=(hz:number)=>{
   const {owner,covers}=street();
   try{
     for(let i=0;i<=12*hz;i++)covers.updateDrainage(i/hz,1);
     const reading=()=>covers.updateDrainage(12,1).map(p=>[p.x,Number(p.amount.toFixed(6))]);
     const initial=reading();
     expect(initial.length).toBeGreaterThan(0);
     covers.update({x:300,z:0},true);
     expect(reading()).toHaveLength(0);
     covers.update(viewer,true);
     expect(reading().length).toBeLessThanOrEqual(10);
     covers.update(viewer,false);
     expect(reading()).toEqual(initial);
     owner.visible=false;
     expect(reading()).toHaveLength(0);
     owner.visible=true;
     expect(reading()).toEqual(initial);
     expect(covers.updateDrainage(0,1)).toHaveLength(0);
     return initial;
   }finally{covers.dispose();}
 };
 expect(run(30)).toEqual(run(120));
});

it('deduplicates overlapping districts and drops the pools, debris and GPU resources on eviction',()=>{
 const {covers,owner,group}=street();
 covers.add(new T.Group(),sites);
 covers.update(viewer,false);
 covers.updateDrainage(0,1);
 const active=covers.updateDrainage(30,1);
 expect(active.length).toBeGreaterThan(0);
 expect(new Set(active.map(p=>p.x)).size).toBe(active.length);
 const debris=group.children[1] as T.InstancedMesh;
 covers.remove(owner);
 expect(active).toHaveLength(0);
 expect(debris.visible).toBe(false);
 let released=0;
 debris.geometry.addEventListener('dispose',()=>released++);
 (debris.material as T.Material).addEventListener('dispose',()=>released++);
 covers.dispose();covers.dispose();
 expect(released).toBe(2);
 expect(group.children).toHaveLength(0);
});

it('shows drain flooding only on fitted streaming road covers in central Tirana',()=>{
 const roads=new UrbanRoadCells(false,true,undefined,true);
 try{
   const district=roads['districts'].find(d=>d.key==='0:0')!;
   roads['selectedDistricts'].add(district);
   for(const step of roads['buildDistrict'](district))void step;
   const covers=roads['covers']!;
   const lids=covers['owners'].get(district.root!)!;
   covers.updateDrainage(0,1);
   covers.updateDrainage(30,1);
   const affected=new Set<string>();
   for(const lid of lids){
     covers.update(lid,false);
     for(const p of covers.updateDrainage(30,1)){
       expect(lids.some(q=>q.x===p.x && q.z===p.z)).toBe(true);
       affected.add(p.x+','+p.z);
     }
   }
   expect(affected.size).toBeGreaterThan(0);
   expect(affected.size).toBeLessThan(lids.length);
   roads['releaseDistrict'](district);
   expect(covers.updateDrainage(31,1)).toHaveLength(0);
 }finally{roads.dispose();}
},120000);
