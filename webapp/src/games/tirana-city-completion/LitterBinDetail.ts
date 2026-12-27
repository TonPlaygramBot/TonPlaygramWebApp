import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const LITTER_BIN_URL='/assets/tirana-streets/city-realism/litter-bin-detail.glb';
export const DUMPSTER_BIN_URL='/assets/tirana-streets/city-realism/dumpster-detail-blue-scan-v2.glb';
type BinDetailOptions={url:string;name:string;capacity:number;radius:number;envelope?:readonly [number,number,number]};
export const SMALL:BinDetailOptions={url:LITTER_BIN_URL,name:'Tirana:mapped-litter-bins-detail',capacity:24,radius:48};
export const DUMPSTER_DETAIL:BinDetailOptions={url:DUMPSTER_BIN_URL,name:'Tirana:mapped-waste-containers-detail',capacity:16,radius:42,envelope:[1.56,1.285,.99]};
type BinPoint={x:number;z:number;y?:number;yaw?:number;scale?:number};
export class LitterBinDetail {
 readonly group=new T.Group();
 private state:'idle'|'pending'|'ready'|'unavailable'|'disposed'='idle';
 private meshes:T.InstancedMesh[]=[];
 private source?:T.Group;
 private dummy=new T.Object3D();
 constructor(private readonly options:BinDetailOptions=SMALL){this.group.name=options.name;}
 private async load(){
  this.state='pending';
  const parts=new Map<T.Material,T.BufferGeometry[]>();
  try{
   const {scene}=await new GLTFLoader().loadAsync(this.options.url);
   if(this.retired()){release(scene);return;}
   this.source=scene;scene.updateMatrixWorld(true);
   const normalization=new T.Matrix4();
   if(this.options.envelope){
    const box=new T.Box3().setFromObject(scene),size=box.getSize(new T.Vector3()),center=box.getCenter(new T.Vector3());
    if(![size.x,size.y,size.z].every(v=>Number.isFinite(v)&&v>.01))throw Error('Invalid container bounds');
    const [w,h,d]=this.options.envelope;
    normalization.makeScale(w/size.x,h/size.y,d/size.z)
      .multiply(new T.Matrix4().makeTranslation(-center.x,-box.min.y,-center.z))
      .premultiply(new T.Matrix4().makeTranslation(0,.015,0));
   }
   scene.traverse(o=>{
    if(!(o instanceof T.Mesh))return;
    if(Array.isArray(o.material))throw Error('Expected one material per bin primitive');
    const list=parts.get(o.material)??[];
    parts.set(o.material,list);
    const geometry=o.geometry.clone();
    list.push(geometry);
    // Copy quantized channels to floats before baking world-space vertices:
    // writing metre coordinates into normalized integer channels clips them.
    for(const name of ['position','normal']){
     const source=geometry.getAttribute(name);
     if(!source||source.array instanceof Float32Array)continue;
     const data=new Float32Array(source.count*3);
     for(let i=0;i<source.count;i++){
      data[i*3]=source.getX(i);data[i*3+1]=source.getY(i);data[i*3+2]=source.getZ(i);
     }
     geometry.setAttribute(name,new T.BufferAttribute(data,3));
    }
    geometry.applyMatrix4(normalization.clone().multiply(o.matrixWorld));
   });
   // The slatted basket has 26 primitives in three materials. Bake their
   // transforms once, then submit one indexed batch per material.
   for(const [material,list] of parts){
    const geometry=list.length===1?list.pop():mergeGeometries(list);
    if(!geometry)throw Error('Incompatible bin primitives');
    const mesh=new T.InstancedMesh(geometry,material,this.options.capacity);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.meshes.push(mesh);this.group.add(mesh);
   }
   this.state=this.meshes.length?'ready':'unavailable';
  }catch{
   if(!this.retired()){this.clearMeshes();this.state='unavailable';}
  }finally{
   for(const list of parts.values())for(const geometry of list)geometry.dispose();
  }
 }
 private retired(){return this.state==='disposed';}
 update<P extends BinPoint>(points:readonly P[],viewer:{x:number;z:number},battery:boolean,bases?:ReadonlyMap<P,number>){
  if(this.retired())return new Set<P>();
  const close=battery?[]:points.filter(p=>(p.x-viewer.x)**2+(p.z-viewer.z)**2<this.options.radius**2).slice(0,this.options.capacity);
  if(close.length&&this.state==='idle')void this.load();
  const detailed=new Set<P>(this.state==='ready'?close:[]);
  for(const mesh of this.meshes){mesh.count=detailed.size;mesh.castShadow=!battery;mesh.visible=mesh.count>0;}
  let i=0;
  for(const p of detailed){
   const floor=bases?.get(p),scale=p.scale||1;
   const y=floor===undefined ? p.y??.065 : floor-(this.options.envelope ? .015*scale : 0);
   this.dummy.position.set(p.x,y,p.z);this.dummy.rotation.y=p.yaw||0;this.dummy.scale.setScalar(scale);this.dummy.updateMatrix();
   for(const mesh of this.meshes)mesh.setMatrixAt(i,this.dummy.matrix);
   i++;
  }
  for(const mesh of this.meshes)mesh.instanceMatrix.needsUpdate=true;
  return detailed;
 }
 dispose(){
  if(this.retired())return;
  this.state='disposed';this.group.removeFromParent();this.clearMeshes();
 }
 private clearMeshes(){
  this.group.clear();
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
