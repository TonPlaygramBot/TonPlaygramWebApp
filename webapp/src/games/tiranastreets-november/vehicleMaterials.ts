import * as T from 'three';
import {followVehicleSky} from '../tirana-environment/vehicleSky';
/** Imported GLTF materials retain their UVs, maps, colors and roughness. Only
 * texture sampling and transparent depth behavior are normalized. No image
 * downloads, replacement skins or per-instance texture copies are introduced. */
// Exact ordinary Benz original window-pane materials. Exclude only known
// uniformly translucent windows from the opaque depth-shadow pass. The body,
// alpha-tested grilles, lenses and any mixed-material mesh keep their shadows.
const BENZ_WINDOW_PANES=new Map<string,number>([
 ['Meshesmiutufrontglass1Mtl',.455172061920166],
 ['Meshesmiutulrrearglass1Mtl',.5019609928131104],
 ['Meshesmiuturearglass1Mtl',.5019609928131104],
 ['Meshesmiuturrrearglass1Mtl',.5019609928131104]
]);
function isOriginalBenzPane(material:T.Material){
 if(!(material instanceof T.MeshStandardMaterial))return false;
 const expected=BENZ_WINDOW_PANES.get(material.name);
 return expected!==undefined&&material.transparent&&material.alphaTest===0&&
  Math.abs(material.opacity-expected)<1e-5&&!material.map&&!material.alphaMap;
}
function isUniformTranslucentSurface(material:T.Material){
 return material instanceof T.MeshStandardMaterial&&material.transparent&&
  material.blending===T.NormalBlending&&material.alphaTest===0&&
  /glass|windshield|windscreen|window/i.test(material.name)&&
  material.opacity>=0&&material.opacity<=.65&&!material.map&&!material.alphaMap;
}
export function prepareVehicleMaterials(root:T.Object3D,{collectionAssetId}:{collectionAssetId?:string}={}){
 const textures=new Set<T.Texture>(),materials=new Set<T.Material>();
 const colorViews=new Map<T.Texture,T.Texture>();
 const dataTextures=new Set<T.Texture>();
 let transparent=0;
 root.traverse(object=>{
  if(!(object instanceof T.Mesh))return;
  object.receiveShadow=true;object.castShadow=true;
  const slots=Array.isArray(object.material)?object.material:[object.material];
  if(slots.length&&(slots.every(isUniformTranslucentSurface)||
   (collectionAssetId==='benz'&&slots.every(isOriginalBenzPane))))object.castShadow=false;
  for(const material of slots){
   materials.add(material);
   if(!(material instanceof T.MeshStandardMaterial))continue;
   for(const texture of [material.normalMap,material.roughnessMap,material.metalnessMap,material.aoMap,material.bumpMap,material.displacementMap,material.alphaMap])if(texture)dataTextures.add(texture);
  }
 });
 for(const material of materials){
   if(!(material instanceof T.MeshStandardMaterial))continue;
   // Avoid spending fragment work on fabric, tyres and unpainted trim.
   if(material.metalness>.15 || material.metalnessMap || material.roughness<.55 ||
      /glass|window|windshield|paint|carbody|bodywork/i.test(material.name))followVehicleSky(material);
   for(const key of ['map','emissiveMap'] as const){
    const texture=material[key];if(!texture||texture.colorSpace!==T.NoColorSpace)continue;
    // GLTF normally creates separate texture views for color/data semantics.
    // A custom asset may share one object: keep its normal/roughness data linear
    // and let the color material own a separate GPU texture view of the image.
    let color=texture;
    if(dataTextures.has(texture)){
     color=colorViews.get(texture)??texture.clone();
     colorViews.set(texture,color);
    }
    color.colorSpace=T.SRGBColorSpace;color.needsUpdate=true;material[key]=color;
   }
   for(const value of Object.values(material))if(value instanceof T.Texture){
    textures.add(value);
    if(value.anisotropy<4){value.anisotropy=4;value.needsUpdate=true;}
   }
   // BLEND panes must not write an opaque depth rectangle over seats, another
   // window or the road. Alpha-tested grills and solid lenses keep depthWrite.
   // An opacity of 1 can still blend through map/alphaMap alpha (Fiat and
   // Benz originals do this). The blending mode, not uniform opacity, decides.
   if(material.transparent&&!material.alphaTest){material.depthWrite=false;transparent++;}
 }
 root.userData.vehicleMaterialAudit={materials:materials.size,textures:textures.size,transparent};
}
