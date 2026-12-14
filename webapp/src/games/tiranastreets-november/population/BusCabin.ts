import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Car} from '../shared/engine.mjs';

type Seat=NonNullable<Car['passengers']>[number];
type Part='Rider'|'Jacket'|'Clean'|'Bearded'|'Pilot'|'Uniform';
const colours=[0x375d8b,0x9f4d45,0x417366,0xb78240,0x826690,0x506575];
const forward=Math.PI;
const hipHeight=1.175,neck=.56;

// Source cushions start at -7.75 and +3.65 in bus space. Skip the cab
// row and keep all rear coordinates relative to the articulated hinge.
export function busSeat(seat:number){
 if(!Number.isInteger(seat)||seat<0||seat>=20)return;
 const row=seat>>1;
 return {rear:row>=6,x:seat%2?.8:-.8,z:row<6?-6.7+row*1.05:2.05+(row-6)*1.05};
}

// Shared resources for the entire visible fleet. Each bus owns only its
// instance buffers. The two half-cabins turn independently with their floors.
export class CabinModels {
 readonly parts=new Map<Part,T.Mesh>();
 private readonly rim=mergeGeometries([
  new T.TorusGeometry(.191,.017,6,24),
  ...[0,Math.PI,Math.PI/2].map(angle=>new T.BoxGeometry(.18,.029,.024).translate(.095,0,0).rotateZ(angle))
 ]);
 private readonly hub=new T.CylinderGeometry(.045,.04,.18,10);
 private readonly rubber=new T.MeshStandardMaterial({color:0x232831,roughness:.66});
 constructor(readonly source:T.Group){
  for(const item of source.children)if(item instanceof T.Mesh)this.parts.set(item.name as Part,item);
 }
 wheel(){
  const rim=new T.Mesh(this.rim,this.rubber),column=new T.Mesh(this.hub,this.rubber);
  rim.name='Steering rim';rim.position.set(-.65,1.794,-7.91);rim.rotation.x=-.98;
  column.position.z=-.086;column.rotation.x=Math.PI/2;rim.add(column);
  return rim;
 }
 dispose(){
  this.rim.dispose();this.hub.dispose();this.rubber.dispose();
 }
}

const still=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),forward);
const one=new T.Vector3(1,1,1);
const dummy=new T.Object3D();
const stamp=new T.Matrix4();
type Glance={mesh:T.InstancedMesh;slot:number;x:number;z:number;scale:number;phase:number};
export class BusCabin {
 private readonly batches:T.InstancedMesh[]=[];
 private readonly heads:Glance[]=[];
 private readonly front=new T.Group();
 private readonly rear=new T.Group();
 private readonly driver=new T.Group();
 private readonly driverHead:T.Mesh;
 private readonly wheel:T.Mesh;
 private last=-Infinity;
 private lastLook=-Infinity;
 private doorLook=0;
 constructor(private models:CabinModels,root:T.Group,hinge:T.Object3D|undefined,car:Car){
  this.front.name='Seated · front';this.rear.name='Seated · rear';this.driver.name='Cab driver';
  root.add(this.front,this.driver);
  if(hinge)hinge.add(this.rear);
  this.driver.position.set(-.65,1.27,-7.55);
  this.driver.rotation.y=forward;
  const torso=this.part('Pilot').clone(),coat=this.part('Uniform');
  this.driverHead=this.part(car.livery===1?'Bearded':'Clean').clone();
  this.driverHead.position.y=neck;
  // Per-instance colour on a single jacket keeps source materials shared.
  const uniform=new T.InstancedMesh(coat.geometry,coat.material,1);
  uniform.setMatrixAt(0,stamp.identity());uniform.setColorAt(0,new T.Color(0x256199));
  this.batches.push(uniform);
  this.driver.add(torso,uniform,this.driverHead);
  this.wheel=models.wheel();root.add(this.wheel);
  const seats=new Map<number,Seat>();
  for(const rider of car.passengers||[])if(busSeat(rider.seat))seats.set(rider.seat,rider);
  const list=[...seats.values()];
  this.fill(this.front,list.filter(s=>s.seat<12));
  if(hinge)this.fill(this.rear,list.filter(s=>s.seat>=12));
 }
 private part(id:Part){return this.models.parts.get(id)!;}
 private fill(parent:T.Group,seats:Seat[]){
  if(!seats.length)return;
  for(const id of ['Rider','Jacket','Clean','Bearded'] as const){
   const head=id==='Clean'||id==='Bearded';
   const rows=head?seats.filter(s=>Boolean(s.face&1)===(id==='Bearded')):seats;
   if(!rows.length)continue;
   const part=this.part(id);
   const batch=new T.InstancedMesh(part.geometry,part.material,rows.length);
   batch.name=id;batch.frustumCulled=false;
   if(head)batch.instanceMatrix.setUsage(T.DynamicDrawUsage);
   rows.forEach(({seat,shirt,face},i)=>{
    const {x,z}=busSeat(seat)!;
    const scale=.954+(face%4)*.023;
    const p=new T.Vector3(x,hipHeight+(head?neck*scale:0),z);
    batch.setMatrixAt(i,stamp.compose(p,still,one.setScalar(scale)));
    if(id==='Jacket')batch.setColorAt(i,new T.Color(colours[shirt%colours.length]));
    if(head)this.heads.push({mesh:batch,slot:i,x,z,scale,phase:seat*2.613+face});
   });
   this.batches.push(batch);parent.add(batch);
  }
 }
 update(car:Car,time:number,range:number,battery:boolean,open:boolean){
  this.driver.visible=!car.driver;
  this.front.visible=this.rear.visible=range<(battery?50:90);
  const dt=time-this.lastLook;
  this.lastLook=time;
  this.doorLook=dt<0||dt>1?Number(open):T.MathUtils.damp(this.doorLook,Number(open),6,dt);
  this.driverHead.rotation.y=T.MathUtils.lerp(T.MathUtils.clamp((car.steerAngle??0)*.4,-.23,.23),-.62,this.doorLook);
  if(!this.front.visible||range>(battery?20:43))return;
  if(time>=this.last&&time-this.last<(battery?.1:.05))return;
  this.last=time;
  for(const {mesh,slot,x,z,scale,phase} of this.heads){
   const turn=.23*Math.sin(time*.59+phase);
   const glance=Math.cos(phase)>.1?T.MathUtils.lerp(turn,-.61,this.doorLook):turn;
   dummy.position.set(x,hipHeight+neck*scale,z);
   dummy.rotation.set(.06+.061*Math.sin(time*.75+phase),forward+glance,.034*Math.cos(time+phase),'YXZ');
   dummy.scale.setScalar(scale);dummy.updateMatrix();
   mesh.setMatrixAt(slot,dummy.matrix);
   if(slot===mesh.count-1)mesh.instanceMatrix.needsUpdate=true;
  }
 }
 dispose(){
  this.front.removeFromParent();this.rear.removeFromParent();
  this.driver.removeFromParent();this.wheel.removeFromParent();
  for(const batch of this.batches)batch.dispose();
  this.batches.length=this.heads.length=0;
 }
}
