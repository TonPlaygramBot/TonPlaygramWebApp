import {uploadRetailBatch} from './retailBatches';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {TRADE_SIGN_LIMIT} from './tradeSignStyle.mjs';

type TradeSign={kind:'Barber'|'Pharmacy';x:number;y:number;z:number;depth:number};
type Batch={kind:TradeSign['kind'];mesh:T.InstancedMesh<T.BufferGeometry,T.MeshStandardMaterial>;transform:T.Matrix4};
const PATH='/assets/tirana-streets/signs/night-trade-signs.glb';

/** The existing business envelope normally runs from zero (day) to one.
 * Keep malformed values from leaking into GLB material uniforms. */
export function tradeSignLightLevel(level:number){
 return Number.isFinite(level)?Math.min(1,Math.max(0,level)):0;
}

export class TradeSignLayer {
 readonly group=new T.Group();
 private scene?:T.Object3D;
 private state:'idle'|'loading'|'ready'|'failed'='idle';
 private dead=false;
 private racingNight=false;
 private careerLight=0;
 private batches:Batch[]=[];
 private counts={Barber:0,Pharmacy:0};
 private transform=new T.Object3D();
 private matrix=new T.Matrix4();
 private glowMask=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1);
 get ready(){return this.state==='ready';}
 constructor(){this.group.name='Tirana:Blender-trade-signs';this.glowMask.needsUpdate=true;}
 // Racing uses a fixed evening scene. Its signs can stream in after the
 // scene has set the lighting, or already be cached when it does.
 setNightRetail(){
  if(this.dead||this.racingNight)return;
  this.racingNight=true;
  for(const {mesh} of this.batches){
   const m=mesh.material;
   if(m.userData.environmentLight==='business')m.emissiveIntensity=m.userData.nightIntensity;
  }
 }
 // The loader may finish between rendered frames. Remember the current
 // shared envelope and apply it to a just-resolved diffuser immediately,
 // without waiting for the atmosphere's incremental material discovery.
 setCareerLight(level:number){
  if(this.dead||this.racingNight)return;
  const n=tradeSignLightLevel(level);
  if(n===this.careerLight)return;
  this.careerLight=n;
  for(const {mesh} of this.batches){
   const m=mesh.material;
   if(m.userData.environmentLight==='business')m.emissiveIntensity=n*m.userData.nightIntensity;
  }
 }
 private release(g:T.Object3D){
  const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  g.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
  geometries.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
 }
 private request(){
  if(this.dead||this.state!=='idle')return;
  this.state='loading';
  void new GLTFLoader().loadAsync(PATH).then(({scene})=>{
   if(this.dead){this.release(scene);return;}
   this.scene=scene;scene.updateMatrixWorld(true);
   const parts:{kind:TradeSign['kind'];part:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>}[]=[];
   scene.traverse(node=>{
    if(!(node instanceof T.Mesh)||!(node.material instanceof T.MeshStandardMaterial))return;
    // Multiple glTF primitives are children of a named parent group.
    const name=node.name.startsWith('mesh_')?node.parent?.name??node.name:node.name;
    const full=name+' '+(node.parent?.name??'');
    const kind=full.includes('Pharmacy_')?'Pharmacy':full.includes('Barber_')?'Barber':null;
    if(kind)parts.push({kind,part:node});
   });
   if(!parts.some(x=>x.kind==='Barber')||!parts.some(x=>x.kind==='Pharmacy')||parts.length>6)throw Error('Unexpected Tirana sign asset parts');
   const faceOut=new T.Matrix4().makeRotationY(Math.PI);
   for(const {kind,part} of parts){
    const m=part.material;
    if(m.emissiveIntensity>0&&m.emissive.getHex()!==0){
     m.userData.environmentLight='business';m.userData.nightIntensity=kind==='Pharmacy'?.62:.34;
     // The same shared Career envelope applies even if the model just loaded.
     // Racing's fixed evening takes precedence, as before.
     m.emissiveMap=this.glowMask;
     m.emissiveIntensity=(this.racingNight?1:this.careerLight)*m.userData.nightIntensity;
    }
    const mesh=new T.InstancedMesh(part.geometry,m,TRADE_SIGN_LIMIT.near);
    mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(mesh);this.batches.push({kind,mesh,transform:faceOut.clone().multiply(part.matrixWorld)});
   }
   this.state='ready';
  }).catch(()=>{
   if(this.scene){this.release(this.scene);this.scene=undefined;}
   this.batches.forEach(x=>x.mesh.dispose());this.batches=[];this.group.clear();
   this.state='failed';
  });
 }
 begin(){
  this.counts={Barber:0,Pharmacy:0};
  for(const {mesh} of this.batches)mesh.count=0;
 }
 add(sign:TradeSign,parent:T.Matrix4,distance:number,battery:boolean){
  if(distance>(battery?TRADE_SIGN_LIMIT.batteryRange:TRADE_SIGN_LIMIT.range))return false;
  this.request();
  if(!this.ready)return false;
  const n=this.counts[sign.kind];
  if(n>=(battery?TRADE_SIGN_LIMIT.battery:TRADE_SIGN_LIMIT.near))return false;
  this.transform.position.set(sign.x,sign.y,sign.z);this.transform.scale.set(1,1,sign.depth);this.transform.updateMatrix();
  for(const b of this.batches){
   if(b.kind!==sign.kind)continue;
   b.mesh.setMatrixAt(n,this.matrix.multiplyMatrices(this.transform.matrix,b.transform).premultiply(parent));
   b.mesh.count=n+1;
  }
  this.counts[sign.kind]=n+1;return true;
 }
 end(){for(const {mesh} of this.batches){uploadRetailBatch(mesh);}}
 dispose(){
  this.dead=true;this.group.removeFromParent();
  this.batches.forEach(x=>x.mesh.dispose());this.batches=[];
  if(this.scene){this.release(this.scene);this.scene=undefined;}
  this.glowMask.dispose();this.group.clear();
 }
}
