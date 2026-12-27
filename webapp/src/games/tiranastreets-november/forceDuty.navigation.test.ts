// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mountPatrolBody} from './patrolSuspension';
import {BootStep,PursuitStride} from './forcePursuit';
import {poseForce,resetForcePose} from './forcePose';

// Keep the production skin, joint axes, clip tracks and inverse bind matrices.
// Node does not need a browser image decoder to measure the pose.
async function geometry(id:string){
 const data=readFileSync('public/assets/tirana-streets/albanian-forces/glb/'+id+'.glb');
 const length=data.readUInt32LE(12);
 const json=JSON.parse(data.subarray(20,20+length).toString());
 delete json.images;delete json.textures;delete json.materials;
 for(const m of json.meshes)for(const p of m.primitives)delete p.material;
 data.fill(32,20,20+length);data.write(JSON.stringify(json),20);
 return new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
}
async function rig(id:string){
 const gltf=await geometry(id);
 const root=new T.Group(),offset=new T.Group();
 const box=new T.Box3().setFromObject(gltf.scene),center=box.getCenter(new T.Vector3());
 offset.position.set(-center.x,-box.min.y,-center.z);
 root.add(offset);offset.add(gltf.scene);
 const mix=new T.AnimationMixer(root);
 mix.clipAction(gltf.animations.find(x=>x.name==='Idle')!).play();
 mix.update(.3);
 const get=(name:string)=>root.getObjectByName(T.PropertyBinding.sanitizeNodeName(name))!;
 const at=(name:string)=>root.worldToLocal(get(name).getWorldPosition(new T.Vector3()));
 const tick=(anim:string,time:number,yaw=0,dt=1/60)=>{
  resetForcePose(root);poseForce(root,anim,true,dt,0,'',time,undefined,yaw);
 };
 return {root,get,at,tick,mix,walk:mix.clipAction(gltf.animations.find(c=>c.name==='Walk')!)};
}

it('blends the active approach into a two-hand stop signal on the actual traffic rig',async()=>{
 const {tick,at}=await rig('traffic_officer');
 const idle=at('wrist.R');
 for(let i=0;i<80;i++)tick('direct',i/60);
 const reach=at('wrist.R');
 expect(reach.x).toBeLessThan(-.52);
 tick('signal-stop',1.34);
 expect(at('wrist.R').distanceTo(reach)).toBeLessThan(.13);
 for(let i=0;i<90;i++)tick('signal-stop',1.35+i/60);
 for(const side of ['R','L']){
  const hand=at('wrist.'+side);
  expect(hand.y).toBeGreaterThan(1.57);
  expect(at('finger3-1.'+side).y).toBeGreaterThan(hand.y+.045);
 }
 for(let i=0;i<90;i++)tick('idle',3+i/60);
 expect(at('wrist.R').distanceTo(idle)).toBeLessThan(.005);
},30000);

it('turns the head in actor space and restores the native pose without drift',async()=>{
 const {root,tick,get}=await rig('patrol_officer');
 root.rotation.y=2.45;
 const head=get('head'),original=head.quaternion.clone();
 for(let i=0;i<45;i++)tick('idle',i/60,.6);
 expect(head.quaternion.angleTo(original)).toBeGreaterThan(.35);
 resetForcePose(root);
 expect(head.quaternion.equals(original)).toBe(true);
},30000);

it('checks in at the collar then bends to help with both feet staying near the ground',async()=>{
 const {tick,at}=await rig('patrol_officer');
 const start=at('foot.L'),toe=at('toe3-1.L'),rest=at('head');
 for(let i=0;i<65;i++)tick('check-in',i/60);
 expect(at('wrist.R').y).toBeGreaterThan(1.4);
 for(let i=0;i<75;i++)tick('assist',1.1+i/60);
 expect(at('wrist.R').y).toBeLessThan(1.14);
 expect(at('head').z-rest.z).toBeGreaterThan(.15);
 expect(at('foot.L').y-.27).toBeCloseTo(start.y,1);
 expect(at('toe3-1.L').y-.27).toBeCloseTo(toe.y,2);
},30000);

it('keeps the planted boot stationary in world space and releases the leg when slowing or pausing',()=>{
 for(const v of [3.8,5.9,7]){
  const stride=new PursuitStride(),step=new BootStep();
  for(let i=0;i<75;i++)stride.update(v,1/60,.2);
  stride.phase=0;
  step.sample(stride,0);
  const initial=step.forward;
  stride.update(v,1/60,.2);
  step.sample(stride,0);
  expect(step.forward+v/60).toBeCloseTo(initial,5);
  expect(step.lift).toBe(0);
  const saved={...stride};
  stride.update(v,0,.2);
  expect(stride).toEqual(saved);
  for(let i=0;i<60;i++)stride.update(0,1/60,0);
  expect(stride.amount).toBe(0);
  expect(stride.drop).toBe(0);
 }
});

it('plants each police boot on the street, flexes a knee and pumps the opposite arm on a rotated MakeHuman rig',async()=>{
 const {root,get,at,mix,walk}=await rig('patrol_officer');
 mix.stopAllAction();walk.play();
 const stride=new PursuitStride();
 root.rotation.y=1.79;
 const shin=at('lowerleg01.L').distanceTo(at('foot.L'));
 const thigh=at('upperleg01.L').distanceTo(at('lowerleg01.L'));
 let left=0,right=0,stance=0,high=0,low=10,front=0,back=0;
 for(let i=0;i<95;i++){
  resetForcePose(root);
  mix.update(2.8/60);
  stride.update(6,1/60,1.7);
  root.position.y=.06-stride.drop;
  const foot=get('foot.L'),base=foot.quaternion.clone();
  const fingers=['L','R'].map(side=>get('finger3-2.'+side));
  const open=fingers.map(b=>b.quaternion.clone());
  poseForce(root,'run',true,1/60,0,'',i/60,undefined,0,stride);
  if(i>=50){
   for(const [j,bone] of fingers.entries()){
    const bend=open[j].clone().invert().multiply(bone.quaternion);
    expect(bend.z*(j===0?1:-1)).toBeGreaterThan(.14);
    expect(bend.z*(j===0?1:-1)).toBeLessThan(.25);
    expect(Math.hypot(bend.x,bend.y)).toBeLessThan(1e-6);
   }
   const l=at('foot.L'),r=at('foot.R');
   high=Math.max(high,l.y+root.position.y);
   low=Math.min(low,at('toe1-2.L').y+root.position.y);
   expect(at('lowerleg01.L').distanceTo(l)).toBeCloseTo(shin,4);
   expect(at('upperleg01.L').distanceTo(at('lowerleg01.L'))).toBeCloseTo(thigh,4);
   if(l.y+root.position.y<.108)left++;
   if(r.y+root.position.y<.108)right++;
   if(l.z-r.z>.4){stance++;front+=at('wrist.R').z;back+=at('wrist.L').z;}
  }
  resetForcePose(root);
  expect(foot.quaternion.equals(base)).toBe(true);
  fingers.forEach((bone,j)=>expect(bone.quaternion.equals(open[j])).toBe(true));
 }
 expect(left).toBeGreaterThan(4);
 expect(right).toBeGreaterThan(4);
 expect(low).toBeGreaterThan(.005);
 expect(high).toBeGreaterThan(.42);
 expect(stance).toBeGreaterThan(3);
 expect(front/stance-back/stance).toBeGreaterThan(.19);
},60000);

it('keeps all four hubs fixed as a real patrol body pitches on braking and leans into a bend',async()=>{
 const {scene}=await geometry('patrol_hatch');
 const root=new T.Group();
 scene.rotation.y=-Math.PI/2;
 root.add(scene);
 root.rotation.y=-1.2;
 root.position.set(75,.08,19);
 root.updateMatrixWorld(true);
 const paint=scene.getObjectByName('body')!;
 const hubs=['RL','RR','FL','FR'].map(id=>scene.getObjectByName('Wheel_'+id)!);
 const positions=hubs.map(o=>o.getWorldPosition(new T.Vector3()));
 const original=paint.matrixWorld.clone();
 const suspension=mountPatrolBody(root,.33)!;
 expect(suspension).toBeDefined();
 root.updateMatrixWorld(true);
 original.elements.forEach((value,i)=>expect(paint.matrixWorld.elements[i]).toBeCloseTo(value,6));
 suspension.advance(18,0,false,.05,true);
 for(let i=1;i<=8;i++)suspension.advance(18-i,.75,true,.05,false);
 expect(suspension.body.rotation.x).toBeGreaterThan(.01);
 expect(suspension.body.rotation.z).toBeGreaterThan(.015);
 root.updateMatrixWorld(true);
 expect(paint.matrixWorld.equals(original)).toBe(false);
 hubs.forEach((hub,i)=>expect(hub.getWorldPosition(new T.Vector3()).distanceTo(positions[i])).toBeLessThan(1e-6));
 const paused=suspension.body.quaternion.clone();
 suspension.advance(0,0,false,0,false);
 expect(suspension.body.quaternion.equals(paused)).toBe(true);
 suspension.advance(0,0,false,.1,true);
 expect(suspension.body.quaternion.angleTo(new T.Quaternion())).toBeLessThan(.0001);
},60000);
