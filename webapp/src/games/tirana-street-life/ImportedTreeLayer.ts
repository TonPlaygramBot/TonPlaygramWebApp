import * as T from 'three';
import type {CanopyBreeze} from './CanopyBreeze';
import {foldLeafCards,lightLeafCards,finishPlaneBark,softenCanopySun} from './leafCardShape';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {updateActiveTreeInstances} from './DistantBroadleafLayer';
import {disposeWeaponResources} from '../tiranastreets/weaponModelResources';

/** Source photo leaves have black RGB outside their alpha cutouts. Recover
 * the colour lost by mip filtering only when minified; preserve opaque
 * texels, base-level colour, alpha, depth, normals and all existing maps. */
export function preserveImportedLeafMipColour(material:T.MeshStandardMaterial){
 const before=material.onBeforeCompile,key=material.customProgramCacheKey();
 const sample=T.ShaderChunk.map_fragment.replace('diffuseColor *= sampledDiffuseColor;',`
  vec2 leafPixels=vec2(textureSize(map,0));
  float leafFootprint=max(length(dFdx(vMapUv)*leafPixels),length(dFdy(vMapUv)*leafPixels));
  float leafRecovery=.8*smoothstep(1.,2.,leafFootprint);
  sampledDiffuseColor.rgb*=mix(1.,1./max(.45,sampledDiffuseColor.a),leafRecovery);
  diffuseColor *= sampledDiffuseColor;`);
 material.onBeforeCompile=(shader,renderer)=>{
  before.call(material,shader,renderer);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',sample);
 };
 material.customProgramCacheKey=()=>key+':tirana-imported-leaf-mip-v1';
}

export type ImportedTree = {x:number; y?:number; z:number; height:number; crown:number; seed:number; shape:string; zone?:string; tint?:T.Color};
type SourceLoader = () => Promise<T.Group>;
/** Close-range glTF canopy. Keep every original mesh/material/UV attribute, with
 * shared instanced geometry rather than cloning a full scene for each trunk.
 * The caller retains its inexpensive distant canopy and failure fallback. */
export class ImportedTreeLayer {
 readonly group = new T.Group();
 private source?: T.Group;
 private meshes:T.InstancedMesh[] = [];
 private dead=false;
 private leafParts=new Set<T.InstancedMesh>();
 private restoreLeafMap?:()=>void;
 private pending=false;
 private failed=false;
 private normalizer=new T.Matrix4();
 private transforms:T.Matrix4[]=[];
 private dummy=new T.Object3D();
 private matrix=new T.Matrix4();
 private count=0;
 readonly capacity=8;
 constructor(private loadSource:SourceLoader=async()=>
  (await new GLTFLoader().loadAsync(this.sourcePath)).scene,
  private sourcePath='/assets/tirana-streets/city-realism/urban-tree.glb',
  private shapes:readonly string[]=['garden','umbrella'],private planeDetails?:{twig:T.Texture;grain:T.Texture},private leafLight=false,
  private breeze?:CanopyBreeze){
  this.group.name='Tirana:imported-close-canopy';
 }
 get ready(){return this.meshes.length>0&&!this.dead;}
 get unavailable(){return this.failed;}
 request(){
  if(this.dead||this.pending||this.failed||this.ready)return;
  this.pending=true;
  void this.loadSource().then(source=>{
   if(this.dead){disposeWeaponResources([source]);return;}
   this.source=source;source.updateMatrixWorld(true);
   const bounds=new T.Box3().setFromObject(source),size=bounds.getSize(new T.Vector3()),center=bounds.getCenter(new T.Vector3());
   if(!Number.isFinite(size.length())||size.y<=0||Math.max(size.x,size.z)<=0)throw Error('Invalid tree bounds');
   const diameter=Math.max(size.x,size.z);
   const parts:T.Mesh[]=[];
   source.traverseVisible(o=>{if(o instanceof T.Mesh)parts.push(o);});
   if(!parts.length||parts.some(o=>o instanceof T.SkinnedMesh||(o.morphTargetInfluences?.length??0)>0))throw Error('Tree must contain rigid meshes');
   // The broadleaf crown is asymmetric. Rotating about its bounding box
   // can swing the trunk over a metre away from its mapped planting pit.
   // Fit the lowest section once per prototype in the root coordinate system.
   const foot=new T.Box3(),v=new T.Vector3(),cut=bounds.min.y+size.y*.025;
   for(const part of parts){
    const position=part.geometry.getAttribute('position');
    for(let i=0;i<position.count;i++){
     v.fromBufferAttribute(position,i).applyMatrix4(part.matrixWorld);
     if(v.y<=cut)foot.expandByPoint(v);
    }
   }
   if(!foot.isEmpty())foot.getCenter(center);
   this.normalizer.makeScale(1/diameter,1/size.y,1/diameter).multiply(new T.Matrix4().makeTranslation(-center.x,-bounds.min.y,-center.z));
   const litMaterials=new Set<T.MeshStandardMaterial>();
   const mipMaterials=new Set<T.MeshStandardMaterial>();
   for(const part of parts){
    const mesh=new T.InstancedMesh(part.geometry,part.material,this.capacity);
    const material=part.material;
    if(material instanceof T.MeshStandardMaterial&&material.name==='Tree_Bark'&&this.planeDetails){
     finishPlaneBark(material,this.planeDetails.grain);
    }
    if(material instanceof T.MeshStandardMaterial&&/leaves$/i.test(material.name)){
     this.leafParts.add(mesh);
     if(material.name==='Tree_Leaves'&&this.planeDetails){
      // The plane asset has a low-resolution dot mask. Reuse the close
      // twig map for shadow/depth passes too, and return the original map
      // for disposal by the prototype owner at teardown.
      const map=material.map;
      this.restoreLeafMap=()=>{material.map=map;};
      material.map=this.planeDetails.twig;
      lightLeafCards(material);
      foldLeafCards(part.geometry,diameter,size.y);
     }
     if(material.name==='island_tree_02_leaves'&&material.alphaTest>0&&material.map&&!mipMaterials.has(material)){
      preserveImportedLeafMipColour(material);mipMaterials.add(material);
     }
     if(this.leafLight)litMaterials.add(material);
    }
    mesh.name=part.name;mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=true;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.transforms.push(this.normalizer.clone().multiply(part.matrixWorld));
    this.meshes.push(mesh);this.group.add(mesh);
   }
   for(const material of litMaterials)softenCanopySun(material);
   if(this.breeze)for(const mesh of this.leafParts)this.breeze.bind(mesh,diameter,size.y);
   this.group.userData.status='ready';
  }).catch(error=>{
   this.failed=true;this.group.userData.status='fallback';
   this.restoreLeafMap?.();this.restoreLeafMap=undefined;
   if(this.source){disposeWeaponResources([this.source]);this.source=undefined;}
   if(!this.dead)console.warn('Tirana close canopy unavailable; retaining existing trees',error);
  }).finally(()=>{this.pending=false;});
 }
 begin(){this.count=0;for(const mesh of this.meshes)mesh.count=0;}
 add(tree:ImportedTree,battery=false){
  // Keep each normalized model on its designated mapped shape.
  if(!this.ready||!this.shapes.includes(tree.shape)||this.count>=(battery?3:this.capacity))return false;
  this.dummy.position.set(tree.x,tree.y??.12,tree.z);
  this.dummy.rotation.set(0,tree.seed*2.399,0);
  this.dummy.scale.set(tree.crown,tree.height,tree.crown);this.dummy.updateMatrix();
  this.meshes.forEach((mesh,i)=>{this.matrix.multiplyMatrices(this.dummy.matrix,this.transforms[i]);mesh.setMatrixAt(this.count,this.matrix);mesh.count=this.count+1;mesh.castShadow=!battery;});
  if(tree.tint)for(const mesh of this.leafParts)mesh.setColorAt(this.count,tree.tint);
  this.count++;return true;
 }
 end(){for(const mesh of this.meshes)updateActiveTreeInstances(mesh);this.group.userData.visibleTrees=this.count;}
 dispose(){
  if(this.dead)return;this.dead=true;
  // Instanced attributes are owned here; prototype geometry/textures only once.
  this.restoreLeafMap?.();this.restoreLeafMap=undefined;this.leafParts.clear();
  for(const mesh of this.meshes)mesh.dispose();
  if(this.source)disposeWeaponResources([this.source]);this.source=undefined;
  this.meshes=[];this.transforms=[];this.group.clear();this.group.removeFromParent();
 }
}
