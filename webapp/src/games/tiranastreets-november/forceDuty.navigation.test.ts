// @vitest-environment node
import {readFileSync} from 'node:fs';
import {expect,it} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {poseForce,resetForcePose} from './forcePose';

// Keep the production skin, joint axes, clip tracks and inverse bind matrices.
// Node does not need a browser image decoder to measure the pose.
async function rig(id:string){
 const data=readFileSync('public/assets/tirana-streets/albanian-forces/glb/'+id+'.glb');
 const length=data.readUInt32LE(12);
 const json=JSON.parse(data.subarray(20,20+length).toString());
 delete json.images;delete json.textures;delete json.materials;
 for(const m of json.meshes)for(const p of m.primitives)delete p.material;
 data.fill(32,20,20+length);data.write(JSON.stringify(json),20);
 const gltf=await new GLTFLoader().parseAsync(Uint8Array.from(data).buffer,'');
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
 return {root,get,at,tick};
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
