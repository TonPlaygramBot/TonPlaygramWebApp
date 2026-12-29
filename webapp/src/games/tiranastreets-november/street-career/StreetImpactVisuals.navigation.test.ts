// @vitest-environment node
import {it,expect} from 'vitest';
import * as T from 'three';
import {FallingPosts,fallenMatrix} from '../../tirana-environment/FixtureFall';
import {MappedParkLife} from '../../tirana-environment/MappedParkLife';
import {SurfaceImpactMarks} from '../SurfaceImpactMarks';
import {CrashSimulation} from './CrashSimulation.mjs';
import {WheelPavement} from './WheelPavement';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import type {Car,Effect} from '../shared/engine.mjs';

const fall={at:2,dx:1,dz:0,closing:20,kind:'sign'};
it('keeps face and pole together until settled and drops stale bindings on a stream refresh',()=>{
 const m=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2);
 const f=new FallingPosts(),pt=new T.Vector3(5,.1,2);
 const a=new T.Matrix4().makeTranslation(5,.1,2),b=new T.Matrix4().makeTranslation(5,2.5,2);
 f.bind(m,0,a,pt,pt.y,fall,2);f.bind(m,1,b,pt,pt.y,fall,2);
 for(const time of [2,2.08,2.24,2.55]){
   f.tick(time);
   const x=new T.Matrix4(),y=new T.Matrix4();
   m.getMatrixAt(0,x);m.getMatrixAt(1,y);
   expect(new T.Vector3().setFromMatrixPosition(x).distanceTo(new T.Vector3().setFromMatrixPosition(y))).toBeCloseTo(2.4,5);
   if(time===2.55)expect(y.elements[12]).toBeGreaterThan(7.35);
 }
 f.bind(m,1,b,pt,pt.y,fall,2);f.clear();f.tick(5);
 const res=new T.Matrix4();m.getMatrixAt(1,res);
 expect(res.elements[12]).toBeCloseTo(5);
 expect(fallenMatrix(res,b,pt,fall,4)).toBe(true);
 m.geometry.dispose();(m.material as T.Material).dispose();m.dispose();
});
it('swaps a single bench in its active batch and restores the intact model on session change',()=>{
 const parks=new MappedParkLife(),site=parks.sites.find(s=>s.kit==='bench')!;
 const count=(name:string)=>(parks.group.getObjectByName('Tirana · park · '+name) as T.InstancedMesh)?.count??0;
 parks.update(0,site);
 const initial=count('bench');
 expect(initial).toBeGreaterThan(0);
 parks.setFalls(new Map([['bench:'+site.id.slice(4),{...fall,kind:'bench'}]]));
 parks.update(1,site);
 expect(count('brokenBench')).toBe(1);expect(count('bench')).toBe(initial-1);
 parks.setFalls();parks.update(2,site);expect(count('brokenBench')).toBe(0);expect(count('bench')).toBe(initial);
 parks.dispose();
});
it('dents only the struck instance, seats the scuff and releases the private buffer on reset',()=>{
 const env=new T.Scene(),root=new T.Group(),g=new T.BoxGeometry(1.9,1.34,4.5,28,18,8);
 const m=new T.MeshStandardMaterial({name:'body paint'}),mesh=new T.Mesh(g,m),other=new T.Mesh(g,m);
 mesh.position.y=.67;root.add(mesh);env.add(root);
 const marks=new SurfaceImpactMarks(12);marks.bindEnvironment(env,()=>{});
 const effect={kind:'crash',at:0,id:8,panelScuffs:[{x:0,y:.67,z:-2.25,nx:0,ny:0,nz:-1,objectId:'car',size:.38,dent:.14}]} as Effect;
 g.getAttribute('normal').setXYZ(0,0,1,0);
 marks.update([effect],0,()=>root,'car');
 expect(marks.mesh.count).toBe(0);
 expect(mesh.geometry.getAttribute('normal').getY(0)).toBe(1);
 marks.update([effect],.01,()=>root);
 expect(mesh.geometry).not.toBe(g);
 expect(other.geometry).toBe(g);
 const ray=new T.Raycaster(new T.Vector3(0,.67,-4),new T.Vector3(0,0,1));
 expect(ray.intersectObject(mesh)[0].point.z).toBeCloseTo(-2.11,3);
 const mat=new T.Matrix4();marks.mesh.getMatrixAt(0,mat);
 expect(mat.elements[14]).toBeCloseTo(-2.122,2);
 marks.update([effect],.1,()=>root);
 expect(ray.intersectObject(mesh)[0].point.z).toBeCloseTo(-2.11,3);
 let disposed=false;mesh.geometry.addEventListener('dispose',()=>{disposed=true;});
 marks.reset();expect(disposed).toBe(true);expect(mesh.geometry).toBe(g);
 marks.dispose();g.dispose();m.dispose();
});
it('responds to the first wheel on raised paving at 30, 60 and 120 Hz, without changing simulation or accumulating tilt',()=>{
 const road=new T.BufferGeometry(),y=groundHeight(0,0)+.16;
 road.setAttribute('position',new T.Float32BufferAttribute([0,y,0,6,y,0,0,y,-6],3));
 road.setAttribute('corridorMaterial',new T.Float32BufferAttribute([33,33,33],1));
 const lifts=[];
 for(const hz of [30,60,120]){
   const suspension=new WheelPavement({raisedPavingAt:()=>road});
   const car={id:'a',heading:0,x:0,z:2.05,speed:8,model:'sedan',w:1.9,d:4.5} as Car;
   suspension.sample(car,1/hz);
   expect(suspension.lift).toBe(0);
   car.z=1.25;
   for(let i=0;i<hz/10;i++)suspension.sample(car,1/hz);
   lifts.push(suspension.lift);
   expect(suspension.pitch).toBeGreaterThan(0);expect(suspension.roll).toBeGreaterThan(0);
   const root=new T.Group();root.rotation.y=Math.PI;
   const rot=root.quaternion.clone();suspension.apply(root,0);
   expect(root.position.y).toBeGreaterThan(0);
   suspension.restore();expect(root.position.y).toBe(0);expect(root.quaternion.equals(rot)).toBe(true);
   expect(car.z).toBe(1.25);expect(car.speed).toBe(8);
   suspension.reset();expect(suspension.lift).toBe(0);
 }
 expect(Math.max(...lifts)-Math.min(...lifts)).toBeLessThan(1e-6);
 road.dispose();
});

it('uses collision direction and velocity loss for a damped, reversible suspension load',()=>{
  const hit=(normal:{x:number;z:number;breakawayLoss?:number},heading=0)=>{
    const car={id:'a',heading,x:0,z:0,vx:-normal.x*15,vz:-normal.z*15,model:'sedan',w:1.9,d:4.5} as Car;
    const crashes=new CrashSimulation({state:{mode:'solo',elapsed:1,players:{}},
      combat:{damageVehicle(){},emit(){}},event(){}});
    crashes.impact(car,null,normal);
    return car;
  };
  const impulse=new WheelPavement({raisedPavingAt:()=>undefined});
  const car=hit({x:0,z:1});
  const pose={...car};
  const pitches=[];
  for(const hz of [30,60,120]){
    impulse.reset();
    for(let i=0;i<=hz/15;i++)impulse.sample(car,1/hz,false,1+i/hz);
    expect(impulse.roll).toBeCloseTo(0);
    expect(impulse.pitch).toBeLessThan(-.03);
    pitches.push(impulse.pitch);
  }
  expect(Math.max(...pitches)-Math.min(...pitches)).toBeLessThan(1e-6);
  impulse.sample(car,0,false,1.4);expect(impulse.pitch).toBe(pitches[0]);
  impulse.sample(car,1/60,false,1.18);expect(impulse.pitch).toBeGreaterThan(0);
  impulse.sample(car,1/60,false,1.75);expect(impulse.pitch).toBe(0);
  impulse.sample(car,1/60,true,1.06);expect(impulse.pitch).toBe(0);
  expect(car).toEqual(pose);
  impulse.sample(hit({x:0,z:1,breakawayLoss:1}),1/60,false,1.06);
  expect(impulse.pitch).toBeGreaterThan(-.005);expect(impulse.pitch).toBeLessThan(0);
  impulse.sample(hit({x:0,z:-1}),1/60,false,1.06);
  expect(impulse.pitch).toBeGreaterThan(.03);
  for(const side of [1,-1]){
    // A rotated car's right vector is world -Z at heading pi/2.
    impulse.sample(hit({x:0,z:side},Math.PI/2),1/60,false,1.06);
    expect(impulse.pitch).toBeCloseTo(0);
    expect(impulse.roll*side).toBeLessThan(-.05);
  }
});

it('keeps four authored wheel hubs on their own supports through body tilt and restores steering and spin',()=>{
  const curb=new T.BufferGeometry(),y=groundHeight(0,0)+.16;
  curb.setAttribute('position',new T.Float32BufferAttribute([0,y,0,6,y,0,0,y,-6],3));
  curb.setAttribute('corridorMaterial',new T.Float32BufferAttribute([33,33,33],1));
  const car={id:'driver',heading:0,x:0,z:0,model:'sedan',w:1.9,d:4.5} as Car;
  const spring=new WheelPavement({raisedPavingAt:()=>curb});
  spring.sample(car,1/60);
  const root=new T.Group(),model=new T.Group();
  root.add(model);root.rotation.y=Math.PI/2;model.scale.setScalar(2);
  const wheels=[[-.74,-1.44],[.74,-1.44],[-.74,1.44],[.74,1.44]].map(([x,z])=>{
    const steer=new T.Group(),pivot=new T.Group();
    model.add(steer);steer.add(pivot);
    steer.position.set(-z/2,.17,x/2);steer.rotation.y=.23;
    pivot.rotation.x=.47;
    pivot.userData.rollingWheel={radius:.34};
    return {pivot,steer,start:pivot.getWorldPosition(new T.Vector3())};
  });
  const startQ=root.quaternion.clone();
  for(let i=0;i<3;i++){
    spring.apply(root,0);
    expect(root.quaternion.equals(startQ)).toBe(false);
    wheels.forEach(({pivot,start},n)=>{
      const p=pivot.getWorldPosition(new T.Vector3());
      expect(p.x).toBeCloseTo(start.x,5);expect(p.z).toBeCloseTo(start.z,5);
      expect(p.y-start.y).toBeCloseTo(n===1?.13:0,3);
    });
    spring.restore();
    for(const {pivot,start,steer} of wheels){
      expect(pivot.position.length()).toBe(0);
      expect(pivot.getWorldPosition(new T.Vector3()).distanceTo(start)).toBeLessThan(1e-6);
      expect(steer.rotation.y).toBe(.23);expect(pivot.rotation.x).toBe(.47);
    }
  }
  curb.dispose();
});
