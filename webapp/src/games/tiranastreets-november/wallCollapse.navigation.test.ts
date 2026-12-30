// @vitest-environment node
import {expect,it,vi} from 'vitest';
import * as T from 'three';
import {CombatEffects} from './CombatEffects';
import {wallCourses} from './wallCollapse';

const at={x:5,y:1.5,z:0,toX:5,toY:1.5,toZ:0};
const face={nx:.6,nz:.8,left:-1,right:7,bottom:0,top:8};
const events=[{...at,id:1,kind:'blast',radius:11},{...at,id:2,kind:'fracture',face,radius:3.2}];
const camera=new T.PerspectiveCamera();

it('bounds each masonry cluster to the struck face and circular cut, including at corners',()=>{
 const waits:number[]=[];
 wallCourses(at,face,3.2,.09,2,(p,v,block)=>{
  const along=(p.x-at.x)*face.nz-(p.z-at.z)*face.nx;
  expect(v.x*face.nx+v.z*face.nz).toBeGreaterThan(0);
  expect(p.y-block.height/2).toBeGreaterThan(.09);
  for(const u of [along-block.width/2,along+block.width/2]){
   expect(u).toBeGreaterThan(face.left);
   expect(u).toBeLessThan(face.right);
   expect(Math.hypot(u,Math.abs(p.y-at.y)+block.height/2,block.depth)).toBeLessThan(3.2);
  }
  waits.push(block.wait);
 });
 expect(waits.length).toBeGreaterThan(10);
 expect(Math.max(...waits)-Math.min(...waits)).toBeGreaterThan(.12);
});

it('uses one existing debris draw with independent release, bounce, dust and cleanup at 30, 60, 90 and 120 Hz',()=>{
 let baseline:number[]|undefined;
 for(const hz of [30,60,90,120]){
  const scene=new T.Scene();
  const fx=new CombatEffects(scene,undefined,true);
  const pool=fx['pools'][2];
  try{
   const demolition=vi.spyOn(fx,'demolition');
   fx.consume(events);
   const count=pool.items.length;
   fx.consume(events);
   expect(demolition).not.toHaveBeenCalled();
   expect(pool.items.length).toBe(count);
   expect(pool.items.every(p=>p.piece!==undefined)).toBe(true);
   const initial=pool.items.map(p=>p.p.clone());
   const tick=()=>fx.update(1/hz,camera);
   for(let i=0;i<hz/10;i++)tick();
   expect(pool.mesh.count).toBe(count);
   const moved=pool.items.filter((p,i)=>!p.p.equals(initial[i])).length;
   expect(moved).toBeGreaterThan(0);
   expect(moved).toBeLessThan(count);
   const sample=Array.from(pool.mesh.instanceMatrix.array.slice(0,16*count));
   fx.update(0,camera);
   expect(Array.from(pool.mesh.instanceMatrix.array.slice(0,16*count))).toEqual(sample);
   for(let i=hz/10;i<hz;i++)tick();
   const active=Array.from(pool.mesh.instanceMatrix.array.slice(0,16*count));
   if(baseline)expect(Math.max(...active.map((n,i)=>Math.abs(n-baseline![i])))).toBeLessThan(.0001);
   else baseline=active;
   expect(fx['pools'][5].items.length).toBeGreaterThan(0);
   for(let i=0;i<hz;i++)tick();
   expect(pool.items.every(p=>p.settled)).toBe(true);
   for(let i=0;i<count;i++){
    const pose=new T.Matrix4();
    pool.mesh.getMatrixAt(i,pose);
    const m=pose.elements;
    expect(m[13]-.5*(Math.abs(m[1])+Math.abs(m[5])+Math.abs(m[9]))).toBeCloseTo(.09,4);
   }
   fx.update(8,camera);
   expect(pool.mesh.count).toBe(0);
   fx.reset();
   fx.consume([{...at,id:1,kind:'crash',radius:4,severity:1}]);
   expect(pool.items.every(p=>!p.piece)).toBe(true);
  }finally{fx.dispose();}
  expect(scene.children).toHaveLength(0);
 }
});

it('omits collapse motion when reduced and preserves generic debris outside Career',()=>{
 const fx=new CombatEffects(new T.Scene(),undefined,true),other=new CombatEffects(new T.Scene());
 try{
  Object.defineProperty(fx,'reducedMotion',{value:{matches:true}});
  fx.consume(events);
  expect(fx['pools'][2].items.length).toBe(0);
  other.consume(events);
  expect(other['pools'][2].items.length).toBe(56);
  expect(other['pools'][2].items.every(p=>!p.piece)).toBe(true);
 }finally{fx.dispose();other.dispose();}
});
