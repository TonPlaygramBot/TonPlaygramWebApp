import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {hasImageSize} from '../tirana-environment/textureDimensions';

const ASSET='/assets/tirana-streets/urban-flora/gazania-h-photographic-512.glb';
const CAP=24;
type Material=T.MeshStandardMaterial;
const abandon=(materials:Set<T.Material>)=>{
 const textures=new Set<T.Texture>(),images=new Set<unknown>();
 for(const m of materials){
  for(const value of Object.values(m))if(value instanceof T.Texture)textures.add(value);
  m.dispose();
 }
 for(const t of textures){images.add(t.image);t.dispose();}
 for(const image of images)if(image&&typeof (image as ImageBitmap).close==='function')(image as ImageBitmap).close();
};
function releaseSource(scene:T.Object3D,keep?:Material){
 const geometries=new Set<T.BufferGeometry>(),materials=new Set<T.Material>();
 scene.traverse(o=>{if(o instanceof T.Mesh){geometries.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])if(m!==keep)materials.add(m);}});
 for(const g of geometries)g.dispose();abandon(materials);
}
/** Scene-owned source asset. Only requested after an admitted visible High-mode
 * planter exists; no global template cache, no replacement placements. */
export class ShopPlanterFlowers {
 private batch?:T.InstancedMesh<T.BufferGeometry,Material>;
 private readonly matrix=new T.Matrix4();
 private requested=false;
 private dead=false;
 private battery=false;
 constructor(private readonly parent:T.Object3D,private readonly pots:T.InstancedMesh,
  private readonly load=(url:string)=>new GLTFLoader().loadAsync(url).then(g=>g.scene)){}
 private show(){
  if(!this.batch)return;
  const count=this.battery||!this.pots.visible?0:Math.min(this.pots.count,CAP);
  this.batch.visible=count>0;this.batch.count=count;
  for(let i=0;i<count;i++){this.pots.getMatrixAt(i,this.matrix);this.batch.setMatrixAt(i,this.matrix);}
  if(count){this.batch.instanceMatrix.needsUpdate=true;this.batch.computeBoundingSphere();}
 }
 sync(battery:boolean){
  if(this.dead)return;
  this.battery=battery;this.show();
  if(this.requested||battery||!this.pots.visible||!this.pots.count)return;
  this.requested=true;
  void this.load(ASSET).then(scene=>{
   let retained:Material|undefined;
   let geometry:T.BufferGeometry|undefined;
   try{
    if(this.dead)return;
    scene.updateMatrixWorld(true);
    const meshes:T.Mesh[]=[];scene.traverse(o=>{if(o instanceof T.Mesh)meshes.push(o);});
    const mesh=meshes[0],material=mesh?.material;
    if(meshes.length!==1||!(material instanceof T.MeshStandardMaterial)||
      mesh.geometry.index?.count!==10620||material.transparent||material.alphaTest!==.5||
      [material.map,material.normalMap,material.roughnessMap].some(t=>!hasImageSize(t?.image,512,512)))return;
    geometry=mesh.geometry.clone();geometry.applyMatrix4(mesh.matrixWorld);geometry.computeBoundingBox();
    const box=geometry.boundingBox!;
    if(!box||box.min.x<-.234||box.max.x>.203||box.min.y<.3349||box.max.y>.704||box.min.z<-.220||box.max.z>.209)return;
    const batch=new T.InstancedMesh(geometry,material,CAP);
    batch.name='Tirana · Photographic Gazania';batch.count=0;batch.visible=false;batch.receiveShadow=true;
    batch.instanceMatrix.setUsage(T.DynamicDrawUsage);this.parent.add(batch);this.batch=batch;retained=material;geometry=undefined;this.show();
   }finally{geometry?.dispose();releaseSource(scene,retained);}
  }).catch(()=>{/* Fail closed: an empty original pot, never a generated plant. */});
 }
 dispose(){
  if(this.dead)return;this.dead=true;
  const batch=this.batch;if(!batch)return;this.batch=undefined;
  batch.visible=false;batch.count=0;batch.removeFromParent();batch.dispose();batch.geometry.dispose();abandon(new Set([batch.material]));
 }
}
