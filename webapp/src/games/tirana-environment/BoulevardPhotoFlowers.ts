import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {hasImageSize} from './textureDimensions';

const ASSET='/assets/tirana-streets/urban-flora/gazania-h-photographic-512.glb';
const MAX_TROUGHS=4, OFFSETS=[-.39,0,.39], RANGE=30;
const SCALE=1.04, SOIL_TOP=.4075;
// Existing 1.42 x .52 trough interior, conservatively account for .018 bevel.
const HALF_X=.617, HALF_Z=.177;
type Material=T.MeshStandardMaterial;
type Viewer={x:number;z:number};

function releaseMaterials(materials:Set<T.Material>){
 const textures=new Set<T.Texture>(),images=new Set<unknown>();
 for(const m of materials){
  for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);
  m.dispose();
 }
 for(const t of textures){images.add(t.image);t.dispose();}
 for(const image of images)if(image&&typeof (image as ImageBitmap).close==='function')(image as ImageBitmap).close();
}
function releaseSource(scene:T.Object3D,keep?:Material){
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
 scene.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m!==keep)materials.add(m);}});
 for(const g of geometries)g.dispose();
 releaseMaterials(materials);
}
function soilGeometry(){
 // Exactly the original trough foliage batch's first solid soil box.
 const indexed=new T.BoxGeometry(1.255,.045,.376);
 const g=indexed.toNonIndexed().translate(0,.385,0);indexed.dispose();
 const c=new T.Color(0x514634),rgb=new Float32Array(g.getAttribute('position').count*3);
 for(let i=0;i<rgb.length/3;i++)c.toArray(rgb,i*3);
 g.setAttribute('color',new T.BufferAttribute(rgb,3));return g;
}
function fitSource(mesh:T.Mesh){
 const g=mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);g.computeBoundingBox();
 const b=g.boundingBox!;
 if(!b||b.isEmpty()||b.min.x<-.234||b.max.x>.203||b.min.y<.3349||b.max.y>.704||b.min.z<-.220||b.max.z>.209){g.dispose();return;}
 // One uniform fit preserving the authored silhouette, normals, UV and material.
 const c=b.getCenter(new T.Vector3());
 g.translate(-c.x,-b.min.y,-c.z).scale(SCALE,SCALE,SCALE).translate(0,SOIL_TOP+.0002,0);
 g.computeBoundingBox();g.computeBoundingSphere();
 const f=g.boundingBox!;
 if(f.isEmpty()||[f.min.x,f.max.x,f.min.y,f.max.y,f.min.z,f.max.z].some(v=>!Number.isFinite(v))||
  OFFSETS.some(x=>x+f.min.x<-HALF_X||x+f.max.x>HALF_X)||
  f.min.z<-HALF_Z||f.max.z>HALF_Z||f.min.y<SOIL_TOP||
  f.max.x-f.min.x>.39||f.max.y>SOIL_TOP+.31){g.dispose();return;}
 return g;
}
/** One source batch for nearest existing troughs only. Pot matrices remain
 * immutable; hide only the old planting instances we have actually replaced. */
export class BoulevardPhotoFlowers{
 private flowers?:T.InstancedMesh<T.BufferGeometry,Material>;
 private soil?:T.InstancedMesh;
 private requested=false;
 private dead=false;
 private viewer?:Viewer;
 private allowed=false;
 private selected:number[]=[];
 private readonly potMatrix=new T.Matrix4();
 private readonly offset=new T.Matrix4();
 private readonly unitScale=new T.Vector3(1.42/.72,1,.52/.72);
 private readonly point=new T.Vector3();
 constructor(private readonly parent:T.Object3D,private readonly pots:T.InstancedMesh,
  private readonly fallback:T.InstancedMesh,
  private readonly load=(url:string)=>new GLTFLoader().loadAsync(url).then(g=>g.scene)){}
 private nearest(){
  const p=this.viewer;
  if(!this.allowed||!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!this.parent.visible)return [];
  const rows:{index:number;d:number}[]=[];
  for(let i=0;i<this.pots.count;i++){
   this.pots.getMatrixAt(i,this.potMatrix);this.point.setFromMatrixPosition(this.potMatrix);
   const d=(p.x-this.point.x)**2+(p.z-this.point.z)**2;
   if(d<=RANGE*RANGE)rows.push({index:i,d});
  }
  return rows.sort((a,b)=>a.d-b.d||a.index-b.index).slice(0,MAX_TROUGHS).map(r=>r.index).sort((a,b)=>a-b);
 }
 private show(ids:number[]){
  if(!this.flowers||!this.soil)return;
  if(ids.length===this.selected.length&&ids.every((n,i)=>n===this.selected[i]))return;
  const selected=new Set(ids);let fallbackCount=0,flowerCount=0,soilCount=0;
  for(let i=0;i<this.pots.count;i++){
   this.pots.getMatrixAt(i,this.potMatrix);
   if(!selected.has(i)){this.fallback.setMatrixAt(fallbackCount++,this.potMatrix);continue;}
   this.soil.setMatrixAt(soilCount++,this.potMatrix);
   for(const x of OFFSETS){
    // The square pots reuse the trough mesh with an anisotropic fit.
    // Keep one original, undistorted photographic plant in those pots.
    const square=this.potMatrix.elements[0]**2+this.potMatrix.elements[2]**2<.5;
    if(square&&x!==0)continue;
    this.offset.makeTranslation(x,0,0).premultiply(this.potMatrix);
    if(square)this.offset.scale(this.unitScale);
    this.flowers.setMatrixAt(flowerCount++,this.offset);
   }
  }
  this.fallback.count=fallbackCount;this.soil.count=soilCount;this.flowers.count=flowerCount;
  this.soil.visible=soilCount>0;this.flowers.visible=flowerCount>0;
  for(const mesh of [this.fallback,this.soil,this.flowers]){
   mesh.instanceMatrix.needsUpdate=true;
   if(mesh.count)mesh.computeBoundingSphere();
  }
  this.selected=ids;
 }
 sync(viewer:Viewer|undefined,allowed:boolean){
  if(this.dead)return;
  this.viewer=viewer?{x:viewer.x,z:viewer.z}:undefined;this.allowed=allowed;
  const ids=this.nearest();
  if(this.flowers){this.show(ids);return;}
  if(this.requested||!ids.length)return;
  this.requested=true;
  void this.load(ASSET).then(scene=>{
   let retained:Material|undefined,geometry:T.BufferGeometry|undefined;
   try{
    if(this.dead)return;
    scene.updateMatrixWorld(true);
    const meshes:T.Mesh[]=[];scene.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
    const mesh=meshes[0],m=mesh?.material;
    if(meshes.length!==1||!(m instanceof T.MeshStandardMaterial)||mesh.geometry.index?.count!==10620||
      m.transparent||m.alphaTest!==.5||[m.map,m.normalMap,m.roughnessMap].some(t=>!hasImageSize(t?.image,512,512)))return;
    geometry=fitSource(mesh);
    if(!geometry)return;
    const flowers=new T.InstancedMesh(geometry,m,MAX_TROUGHS*OFFSETS.length);
    flowers.name='Tirana · Trough photographic Gazania';flowers.count=0;flowers.visible=false;flowers.receiveShadow=true;
    flowers.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const soil=new T.InstancedMesh(soilGeometry(),this.fallback.material,MAX_TROUGHS);
    soil.name='Tirana · Original trough soil only';soil.count=0;soil.visible=false;soil.receiveShadow=true;
    soil.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.parent.add(flowers,soil);this.flowers=flowers;this.soil=soil;
    retained=m;geometry=undefined;this.show(this.nearest());
   }finally{geometry?.dispose();releaseSource(scene,retained);}
  }).catch(()=>{/* Keep the complete original planting fallback. */});
 }
 dispose(){
  if(this.dead)return;
  this.show([]);this.dead=true;
  const flowers=this.flowers,soil=this.soil;this.flowers=undefined;this.soil=undefined;
  if(flowers){flowers.removeFromParent();flowers.dispose();flowers.geometry.dispose();releaseMaterials(new Set([flowers.material]));}
  if(soil){soil.removeFromParent();soil.dispose();soil.geometry.dispose();}
 }
}
