import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {CafeTerraceSite} from './outdoorCafeCore.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

const ASSET='/assets/tirana-streets/completion/cafe-terrace.glb';
const CAP=22;
type Part={mesh:T.InstancedMesh;local:T.Matrix4};

/** Four local instance batches reuse the authored outdoor table, chairs and
 * fabric cover across OSM-confirmed storefronts. No collisions are added. */
export class OutdoorCafeLayer {
 readonly group=new T.Group();
 private source?:T.Group;
 private parts:Part[]=[];
 private matrix=new T.Matrix4();
 private dummy=new T.Object3D();
 private dead=false;
 private requested=false;
 constructor(readonly sites:readonly CafeTerraceSite[]){
  this.group.name='Tirana · mapped café terrace furniture';
  this.group.userData={eligible:sites.length,accuracy:'Mapped outdoor seating; game furniture layout estimated'};
 }
 private load(){
  if(this.requested)return;this.requested=true;
  void new GLTFLoader().loadAsync(ASSET).then(({scene})=>{
   if(this.dead){this.release(scene);return;}
   const root=scene.getObjectByName('cafe_terrace');
   if(!root){this.release(scene);return;}
   root.updateWorldMatrix(true,true);
   const models:T.Mesh[]=[];
   root.traverse(node=>{if(node instanceof T.Mesh&&node.geometry.getAttribute('position')?.count)models.push(node);});
   if(models.length!==4){this.release(scene);return;}
   this.source=scene;
   const inverse=root.matrixWorld.clone().invert();
   this.parts=models.map(node=>{
    const mesh=new T.InstancedMesh(node.geometry,node.material,CAP);
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.castShadow=false;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);
    return {mesh,local:inverse.clone().multiply(node.matrixWorld)};
   });
  }).catch(()=>{if(!this.dead)this.group.userData.assetUnavailable=true;});
 }
 update(viewer:{x:number;z:number},battery:boolean){
  if(this.dead)return;
  const near=this.sites.map(site=>({site,d:(site.x-viewer.x)**2+(site.z-viewer.z)**2}))
    .filter(row=>row.d<(battery?72:128)**2).sort((a,b)=>a.d-b.d).slice(0,battery?10:CAP);
  if(near.length&&!this.source){this.load();return;}
  for(const part of this.parts)part.mesh.count=0;
  for(const {site} of near){
   this.dummy.position.set(site.x,groundHeight(site.x,site.z)+.125,site.z);
   this.dummy.rotation.set(0,site.yaw,0);this.dummy.scale.set(site.scale,1,site.scale);this.dummy.updateMatrix();
   for(const {mesh,local} of this.parts)
    mesh.setMatrixAt(mesh.count++,this.matrix.multiplyMatrices(this.dummy.matrix,local));
  }
  this.parts.forEach(({mesh})=>{mesh.visible=mesh.count>0;mesh.instanceMatrix.needsUpdate=true;});
 }
 private release(root:T.Group){
  const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
  root.traverse(n=>{if(n instanceof T.Mesh){geometry.add(n.geometry);for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);}});
  geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
 }
 dispose(){if(this.dead)return;this.dead=true;this.parts.forEach(({mesh})=>mesh.dispose());this.parts=[];
  if(this.source)this.release(this.source);this.group.clear();this.group.removeFromParent();}
}
