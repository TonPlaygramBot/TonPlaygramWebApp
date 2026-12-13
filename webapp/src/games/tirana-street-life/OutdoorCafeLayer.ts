import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {cafeFabric,type CafeTerraceSite} from './outdoorCafeCore.mjs';
import {alignCafeFurniture,cafeCloseGeometry} from './outdoorCafeGeometry';
import {nearbyIndex} from './streetModels.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';

const ASSET='/assets/tirana-streets/completion/cafe-terrace.glb';
const CAP=22,CLOSE_CAP=4;
type Geometry={body:T.BufferGeometry;trim:T.BufferGeometry};
type Batches={body:T.InstancedMesh;trim:T.InstancedMesh};
type View={x:number;z:number};

// Keep all four original GLB meshes at distance. Bake transforms and material
// colours into two batches, leaving the coloured fabric tintable per venue.
function distantGeometry(scene:T.Group):Geometry|undefined {
 const root=scene.getObjectByName('cafe_terrace');
 if(!root)return;
 root.updateWorldMatrix(true,true);
 const inverse=root.matrixWorld.clone().invert();
 const pieces:T.BufferGeometry[]=[];
 let trim:T.BufferGeometry|undefined;
 root.traverse(node=>{
  if(!(node instanceof T.Mesh)||!(node.material instanceof T.MeshStandardMaterial)||
    !node.geometry.getAttribute('position')?.count)return;
  const geo=node.geometry.clone().applyMatrix4(inverse.clone().multiply(node.matrixWorld));
  alignCafeFurniture(geo,node.material.name);
  const accent=node.material.name==='Cafe awning fabric';
  const colors=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3);
  const {r,g,b}=accent?new T.Color(0xffffff):node.material.color;
  for(let i=0;i<colors.count;i++)colors.setXYZ(i,r,g,b);
  geo.setAttribute('color',colors);
  if(accent)trim=geo;else pieces.push(geo);
 });
 const body=pieces.length===3&&trim?mergeGeometries(pieces):null;
 pieces.forEach(geo=>geo.dispose());
 if(!body||!trim){trim?.dispose();return;}
 return {body,trim};
}

function releaseSource(root:T.Group) {
 const geometry=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
 root.traverse(n=>{
  if(!(n instanceof T.Mesh))return;
  geometry.add(n.geometry);
  for(const m of Array.isArray(n.material)?n.material:[n.material])materials.add(m);
 });
 geometry.forEach(g=>g.dispose());materials.forEach(m=>m.dispose());
}

/** The same bounded street batches serve both games. Detail replaces the
 * distant set inside a small radius. No collision objects or extra lights. */
export class OutdoorCafeLayer {
 readonly group=new T.Group();
 private distant?:Batches;
 private close?:Batches;
 private closeSites=new Set<CafeTerraceSite>();
 private dummy=new T.Object3D();
 private color=new T.Color();
 private material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.76});
 private dead=false;
 private requested=false;
 private near:(viewer:View,radius:number,limit:number)=>CafeTerraceSite[];
 constructor(readonly sites:readonly CafeTerraceSite[]){
  this.near=nearbyIndex([...sites]);
  this.group.name='Tirana · mapped café terrace furniture';
  this.group.userData={eligible:sites.length,accuracy:'Mapped outdoor seating; game furniture layout estimated'};
 }
 private batches(geometry:Geometry,capacity:number,lod:string):Batches{
  const batch=(geo:T.BufferGeometry,label:string)=>{
   const mesh=new T.InstancedMesh(geo,this.material,capacity);
   mesh.name='Terrace · '+lod+' · '+label;
   mesh.count=0;mesh.visible=false;mesh.receiveShadow=true;
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   this.group.add(mesh);
   return mesh;
  };
  return {body:batch(geometry.body,'furniture'),trim:batch(geometry.trim,'fabric')};
 }
 private load(){
  if(this.requested)return;
  this.requested=true;
  void new GLTFLoader().loadAsync(ASSET).then(({scene})=>{
   try {
    if(this.dead)return;
    const geometry=distantGeometry(scene);
    if(geometry)this.distant=this.batches(geometry,CAP,'distant');
    else this.group.userData.assetUnavailable=true;
   } finally { releaseSource(scene); }
  }).catch(()=>{if(!this.dead)this.group.userData.assetUnavailable=true;});
 }
 update(viewer:View,battery:boolean){
  if(this.dead)return;
  const near=this.near(viewer,battery?72:128,battery?10:CAP);
  if(!this.distant){if(near.length)this.load();return;}
  const detailed=new Set<CafeTerraceSite>();
  for(const pair of [this.distant,this.close]){
   if(pair)pair.body.count=pair.trim.count=0;
  }
  for(const site of near){
   const d=(site.x-viewer.x)**2+(site.z-viewer.z)**2;
   // A small hysteresis band keeps detail stable near the switch distance.
   const range=(battery?14:29)+(this.closeSites.has(site)?3:0);
   const close=d<range*range&&detailed.size<(battery?2:CLOSE_CAP);
   let pair=this.distant;
   if(close){
    detailed.add(site);
    pair=this.close??=this.batches(cafeCloseGeometry(),CLOSE_CAP,'close');
   }
   this.dummy.position.set(site.x,groundHeight(site.x,site.z)+.125,site.z);
   this.dummy.rotation.set(0,site.yaw,0);
   this.dummy.scale.set(close?1:site.scale,1,close?1:site.scale);
   this.dummy.updateMatrix();
   pair.body.setMatrixAt(pair.body.count++,this.dummy.matrix);
   pair.trim.setColorAt(pair.trim.count,this.color.setHex(cafeFabric(site.id)));
   pair.trim.setMatrixAt(pair.trim.count++,this.dummy.matrix);
  }
  this.closeSites=detailed;
  for(const pair of [this.distant,this.close]){
   if(!pair)continue;
   for(const mesh of [pair.body,pair.trim]){
    mesh.visible=mesh.count>0;
    // Use the game's existing local sun map only for nearby furniture.
    mesh.castShadow=pair===this.close&&!battery&&mesh.visible;
    if(!mesh.visible)continue;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
   }
  }
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  for(const pair of [this.distant,this.close]){
   if(pair)for(const mesh of [pair.body,pair.trim]){
    mesh.dispose();mesh.geometry.dispose();
   }
  }
  this.closeSites.clear();this.distant=this.close=undefined;
  this.material.dispose();this.group.clear();this.group.removeFromParent();
 }
}
