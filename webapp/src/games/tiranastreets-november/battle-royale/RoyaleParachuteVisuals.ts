import * as T from 'three';
import {cartoonCanopy} from '../cartoonTransport';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {royaleParachuteGrip} from './royaleParachutePose.mjs';

const CANOPY_URL='/assets/tirana-streets/battle-royale/royale-canopy.glb';
const UP=new T.Vector3(0,1,0), ONE=new T.Vector3(1,1,1);
const SIDES=['left','right'] as const;
type Glide={x:number;y:number;z:number;yaw:number;steer?:number;brake?:number};
const endpoints=[
 [.80,-.22,-1.03],[1.70,-.48,-.94],[2.76,-.72,-.79],
 [.80,-.22,.87],[1.70,-.48,.98],[2.76,-.72,1.08]
] as const;

/** One owned instance for the player; the city and all bot rigs remain unchanged. */
export class RoyaleParachuteVisuals {
 readonly group=new T.Group();
 private wing=new T.Group();
 private lines=new T.InstancedMesh(
  new T.CylinderGeometry(.009,.009,1,4,1,true),
  new T.MeshStandardMaterial({color:0xd7d9cf,roughness:.92,emissive:0x898b83,emissiveIntensity:.22}),12
 );
 private toggles: T.Mesh[];
 private top=new T.Vector3();
 private bottom=new T.Vector3();
 private midpoint=new T.Vector3();
 private delta=new T.Vector3();
 private scale=new T.Vector3();
 private rotation=new T.Quaternion();
 private transform=new T.Matrix4();
 private fetch?:AbortController;
 private disposed=false;
 private loaded=false;
 private openedAt:number|null=null;

 constructor(parent:T.Object3D,private cartoonCity=false){
  const geometry=new T.TorusGeometry(.053,.014,5,12);
  const material=new T.MeshStandardMaterial({color:0xf7a655,roughness:.79,emissive:0xa94f19,emissiveIntensity:.21});
  this.toggles=SIDES.map(()=>new T.Mesh(geometry,material));
  this.lines.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.lines.frustumCulled=false;
  this.group.add(this.wing,this.lines,...this.toggles);
  this.group.visible=false;
  parent.add(this.group);
 }

 preload(){
  if(this.fetch||this.loaded||this.disposed)return;
  if(this.cartoonCity){this.wing.add(cartoonCanopy());this.loaded=true;return;}
  const abort=new AbortController();this.fetch=abort;
  const timer=setTimeout(()=>abort.abort(),9000);
  void fetch(CANOPY_URL,{signal:abort.signal}).then(response=>{
   if(!response.ok)throw Error(`Canopy HTTP ${response.status}`);
   return response.arrayBuffer();
  }).then(bytes=>new GLTFLoader().parseAsync(bytes,'')).then(gltf=>{
   if(this.disposed){this.disposeScene(gltf.scene);return;}
   this.wing.add(gltf.scene);this.loaded=true;
  }).catch(()=>{/* Existing city canopy stays visible if optional art cannot load. */}).finally(()=>clearTimeout(timer));
 }

 /** True only after asset readiness; caller keeps its original failure fallback. */
 update(glide:Glide|undefined,time:number) {
  const visible=this.loaded&&glide!==undefined;
  this.group.visible=visible;
  if(!glide||!visible){this.openedAt=null;return false;}
  this.openedAt??=time;
  this.group.position.set(glide.x,glide.y,glide.z);
  this.group.rotation.y=glide.yaw;
  const steer=Math.max(-1,Math.min(1,glide.steer||0)),brake=Math.max(0,Math.min(1,glide.brake||0));
  const age=Math.max(0,time-this.openedAt);
  const unfold=T.MathUtils.smoothstep(age,0,.64);
  const settle=Math.sin(age*12)*Math.exp(-age*4);
  const drift=Math.sin(time*2.1)*.035+steer*.21;
  const billow=Math.sin(time*4.8)*.007+settle*.032;
  this.wing.position.set(drift,3.35+unfold*1.03+settle*.16,-.36-brake*.17);
  this.wing.rotation.set(-.1-brake*.12+settle*.11,steer*.045,-steer*.24+Math.sin(time*2.3)*.028+settle*.046);
  this.wing.scale.set(.28+.72*unfold,.62+.38*unfold+billow,.44+.56*unfold);
  this.wing.updateMatrix();
  for (let s=0;s<2;s++){
   const side=SIDES[s],sign=s===0?-1:1,grip=royaleParachuteGrip(side,steer,brake);
   const toggle=this.toggles[s];
   toggle.position.set(grip.x,grip.y,grip.z);
   toggle.rotation.set(0,sign*.18,sign*.36);
   // Both groups converge on the matched animated grip point.
   this.bottom.set(grip.x,grip.y+.045,grip.z);
   endpoints.forEach(([x,y,z],i)=>{
    this.top.set(sign*x,y,z).applyMatrix4(this.wing.matrix);
    this.midpoint.addVectors(this.top,this.bottom).multiplyScalar(.5);
    this.delta.subVectors(this.top,this.bottom);
    const length=this.delta.length();
    this.scale.copy(ONE).setY(length);
    this.rotation.setFromUnitVectors(UP,this.delta.divideScalar(length));
    this.transform.compose(this.midpoint,this.rotation,this.scale);
    this.lines.setMatrixAt(s*endpoints.length+i,this.transform);
   });
  }
  this.lines.instanceMatrix.needsUpdate=true;
  return true;
 }

 private disposeScene(scene:T.Object3D) {
  const geometries=new Set<T.BufferGeometry>();
  const materials=new Set<T.Material>();
  scene.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
  geometries.forEach(g=>g.dispose());
  materials.forEach(m=>m.dispose());
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.fetch?.abort();
  this.disposeScene(this.group);
  this.lines.dispose();
  this.group.removeFromParent();
 }
}
