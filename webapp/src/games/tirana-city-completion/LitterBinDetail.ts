import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export const LITTER_BIN_URL='/assets/tirana-streets/city-realism/litter-bin-detail.glb';
const CAPACITY=24,RADIUS2=48**2;
type BinPoint={x:number;z:number;y?:number;yaw?:number;scale?:number};
export class LitterBinDetail {
 readonly group=new T.Group();
 private state:'idle'|'pending'|'ready'|'unavailable'|'disposed'='idle';
 private meshes:T.InstancedMesh[]=[];
 private source?:T.Group;
 private dummy=new T.Object3D();
 constructor(){this.group.name='Tirana:mapped-litter-bins-detail';}
 private async load(){
  this.state='pending';
  try{
   const {scene}=await new GLTFLoader().loadAsync(LITTER_BIN_URL);
   if(this.retired()){release(scene);return;}
   this.source=scene;scene.updateMatrixWorld(true);
   scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    const mesh=new T.InstancedMesh(o.geometry.clone().applyMatrix4(o.matrixWorld),o.material,CAPACITY);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.meshes.push(mesh);this.group.add(mesh);
   });
   this.state=this.meshes.length?'ready':'unavailable';
  }catch{if(!this.retired())this.state='unavailable';}
 }
 private retired(){return this.state==='disposed';}
 update<P extends BinPoint>(points:readonly P[],viewer:{x:number;z:number},battery:boolean){
  if(this.retired())return new Set<P>();
  const close=battery?[]:points.filter(p=>(p.x-viewer.x)**2+(p.z-viewer.z)**2<RADIUS2).slice(0,CAPACITY);
  if(close.length&&this.state==='idle')void this.load();
  const detailed=new Set<P>(this.state==='ready'?close:[]);
  for(const mesh of this.meshes){mesh.count=detailed.size;mesh.castShadow=!battery;mesh.visible=mesh.count>0;}
  let i=0;
  for(const p of detailed){
   this.dummy.position.set(p.x,p.y??.065,p.z);this.dummy.rotation.y=p.yaw||0;this.dummy.scale.setScalar(p.scale||1);this.dummy.updateMatrix();
   for(const mesh of this.meshes)mesh.setMatrixAt(i,this.dummy.matrix);
   i++;
  }
  for(const mesh of this.meshes)mesh.instanceMatrix.needsUpdate=true;
  return detailed;
 }
 dispose(){
  if(this.retired())return;
  this.state='disposed';this.group.removeFromParent();this.group.clear();
  for(const mesh of this.meshes){mesh.geometry.dispose();mesh.dispose();}
  this.meshes.length=0;
  if(this.source)release(this.source);
  this.source=undefined;
 }
}
function release(root:T.Group){
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>(),textures=new Set<T.Texture>();
 root.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);}});
 for(const g of geometries)g.dispose();
 for(const m of materials){for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);m.dispose();}
 for(const t of textures)t.dispose();
}
