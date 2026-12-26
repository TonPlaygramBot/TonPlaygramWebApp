import * as T from 'three';
import type {ImportedTree} from './ImportedTreeLayer';

const ROOT='/assets/tirana-streets/city-realism/';
type Profile = {id:string; file:string; shapes:readonly string[]; width:number; height:number; basePad:number; capacity:number;atlas?:boolean};
const BROADLEAF={id:'broadleaf',file:'urban-tree-distance-v1.webp',shapes:['garden','umbrella'],width:219/211,height:198/190,basePad:4/190,capacity:6000};
const UPRIGHT={id:'upright',file:'plane-kiln-distance-atlas.webp',shapes:['upright'],width:1.1,height:1.1,basePad:.05,capacity:6000,atlas:true};
const COLUMN={id:'column',file:'italian-cypress-mature-distance-v1.webp',shapes:['column'],width:45/37,height:215/207,basePad:4/207,capacity:6000};

/** Signed angle relative to the authored trunk rotation. Atlas rows are
 * written top-left first, while Three's texture v begins at the bottom. */
export function planeCardTile(eyeYaw:number,seed:number){
 const quarter=Math.PI*.5;
 const frame=((Math.floor((eyeYaw-seed*2.399)/quarter+.5)%4)+4)%4;
 return {x:(frame%2)*.5,y:frame<2?.5:0,frame};
}

type SharedTexture = { refs:number; ready:Promise<T.Texture>; texture?:T.Texture };
const sharedTextures = new Map<string,SharedTexture>();

/** One decoded texture/material map across overlapping foliage owners. */
export function acquireDistanceTreeTexture(url:string,load:(url:string)=>Promise<T.Texture> = path=>new T.TextureLoader().loadAsync(path)){
 let entry=sharedTextures.get(url);
 if(!entry){
  const created:SharedTexture={refs:0,ready:Promise.resolve().then(()=>load(url)).then(texture=>{
   texture.colorSpace=T.SRGBColorSpace;
   texture.minFilter=T.LinearMipmapLinearFilter;
   created.texture=texture;
   if(created.refs===0)texture.dispose();
   return texture;
  })};
  entry=created;sharedTextures.set(url,entry);
 }
 entry.refs++;
 const leased=entry;
 let released=false;
 return {ready:leased.ready,release(){
  if(released)return;
  released=true;
  if(--leased.refs)return;
  if(sharedTextures.get(url)===leased)sharedTextures.delete(url);
  leased.texture?.dispose();
 }};
}

/** Share the active-prefix upload policy between fallback meshes and cards. */
export function updateActiveTreeInstances(mesh:T.InstancedMesh){
 if(!mesh.count)return;
 for(const [attr,components] of [[mesh.instanceMatrix,16],[mesh.instanceColor,3]] as const){
  if(attr){attr.clearUpdateRanges();attr.addUpdateRange(0,mesh.count*components);attr.needsUpdate=true;}
 }
}

/** Upright cutouts of the source model, in one draw call. Buildings and
 * other trees still occlude them; only foliage with no active 3D LOD qualifies. */
export class DistantBroadleafLayer {
 // A cutout already contains directional leaf/trunk shading from its source.
 // A second Lambert term made the whole tree nearly black when the viewer
 // faced away from the sun. Preserve baked detail and let the sky light and
 // Three's regular fog/tone mapper set its scene brightness instead.
 private material=new T.MeshBasicMaterial({alphaTest:.30,side:T.DoubleSide,color:0xffffff});
 readonly mesh:T.InstancedMesh;
 private releaseTexture?:()=>void;
 private state:'idle'|'pending'|'ready'|'failed'|'disposed'='idle';
 private dummy=new T.Object3D();
 private color=new T.Color();
 private tiles?:T.InstancedBufferAttribute;
 private texturePixels={value:new T.Vector2(256,256)};
 constructor(private load?:()=>Promise<T.Texture>,private profile:Profile=BROADLEAF,crown?:T.Texture){
  const geometry=new T.PlaneGeometry(1,1);
  if(profile.atlas){
   this.tiles=new T.InstancedBufferAttribute(new Float32Array(profile.capacity*2),2);
   this.tiles.setUsage(T.DynamicDrawUsage);
   geometry.setAttribute('treeTile',this.tiles);
  }
  this.material.onBeforeCompile=shader=>{
   shader.uniforms.treeTexturePixels=this.texturePixels;
   if(profile.atlas)shader.vertexShader=shader.vertexShader
    .replace('#include <common>','#include <common>\nattribute vec2 treeTile;')
    .replace('#include <uv_vertex>','#include <uv_vertex>\n#ifdef USE_MAP\n vMapUv=vMapUv*.5+treeTile;\n#endif');
   if(crown){
    // Project the same crown as the close instanced sprays. Keep source
    // trunk and branch shading, filling the leafless portions at distance.
    shader.uniforms.crownMap={value:crown};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nvarying vec2 vCrownUv;')
      .replace('#include <uv_vertex>',`#include <uv_vertex>
       vCrownUv=uv*.5+vec2(0.,${profile.atlas?'.5':'0.'});
       // Match the source view. A spreading tree uses a stable side per
       // planting position as its source cutout has a single view.
       vCrownUv.x+=${profile.atlas?'treeTile.x':'.5*step(.5,fract(instanceMatrix[3].x*.371))'};`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nuniform sampler2D crownMap; varying vec2 vCrownUv;')
      .replace('#include <map_fragment>',`#ifdef USE_MAP
        vec4 treeBase=texture2D(map,vMapUv);
        vec4 foliage=texture2D(crownMap,vCrownUv);
        // Straight alpha levels averaged against clear texels go dark
        // at the outline. Recover the leaf colour at coarse mip levels.
        vec3 leaf=foliage.rgb/max(.33,foliage.a)*${profile.atlas?'.94':'.54'};
        // The source cutout has black RGB in its transparent texels too.
        // Normalize filtered coverage, so empty source background cannot
        // darken a visible spray. Keep the exact existing alpha/depth test.
        vec3 source=treeBase.rgb/max(.33,treeBase.a);
        float leafWeight=clamp(foliage.a*(1.26-.46*treeBase.a),0.,1.);
        float sourceWeight=treeBase.a*(1.-leafWeight);
        vec3 shade=(source*sourceWeight+leaf*leafWeight)/max(.00001,sourceWeight+leafWeight);
        diffuseColor*=vec4(shade,max(treeBase.a,foliage.a));
       #endif`);
   }
   shader.fragmentShader=shader.fragmentShader
    .replace('#include <common>','#include <common>\nuniform vec2 treeTexturePixels;')
    .replace('#include <alphatest_fragment>',`#ifdef USE_ALPHATEST
      float foliageCutoff=alphaTest;
      #ifdef USE_MAP
        // Sub-pixel baseline shifts from binary alpha to fractional mip
        // coverage. Preserve fine leaves and trunks instead of thinning them.
        float texelsPerPixel=max(length(dFdx(vMapUv)*treeTexturePixels),length(dFdy(vMapUv)*treeTexturePixels));
        foliageCutoff-=.14*smoothstep(1.15,6.,texelsPerPixel);
      #endif
      if(diffuseColor.a<foliageCutoff)discard;
     #endif`);
  };
  this.material.customProgramCacheKey=()=>'tirana-tree-card-v'+(crown?'5':'4')+'-'+Number(!!profile.atlas)+'-'+Number(!!crown);
  this.mesh=new T.InstancedMesh(geometry,this.material,profile.capacity);
  this.mesh.name='Tirana:source-'+profile.id+'-distance';
  this.mesh.count=0;this.mesh.frustumCulled=false;
  this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
 }
 get profileId(){return this.profile.id;}
 setSkyLight(environmentIntensity:number){
  const value=Number.isFinite(environmentIntensity)?environmentIntensity:.8;
  const daylight=T.MathUtils.clamp((value-.22)/.58,0,1);
  this.material.color.setScalar(this.profile.atlas?.28+1.2*daylight:.43+2.22*daylight);
 }
 get ready(){return this.state==='ready';}
 request(){
  if(this.state!=='idle')return;
  this.state='pending';
  const url=ROOT+this.profile.file;
  // Tests can inject their own texture without sharing between test cases.
  const lease=this.load
   ? (()=>{let released=false;let owned:T.Texture|undefined;
       return {ready:Promise.resolve().then(this.load).then(texture=>{owned=texture;if(released)texture.dispose();return texture;}),
        release(){released=true;owned?.dispose();}};})()
   : acquireDistanceTreeTexture(url);
  this.releaseTexture=lease.release;
  void lease.ready.then(texture=>{
   if(this.state==='disposed')return;
   texture.colorSpace=T.SRGBColorSpace;
   texture.minFilter=T.LinearMipmapLinearFilter;
   const image=texture.image as {width?:number;height?:number}|undefined;
   if(image?.width&&image.height)this.texturePixels.value.set(image.width,image.height);
   this.material.map=texture;this.material.needsUpdate=true;this.state='ready';
  }).catch(()=>{
   if(this.state!=='pending')return;
   this.state='failed';this.releaseTexture?.();this.releaseTexture=undefined;
  });
 }
 begin(){this.mesh.count=0;}
 add(tree:ImportedTree,eye:{x:number;z:number}){
  if(!this.ready||this.mesh.count>=this.profile.capacity||!this.profile.shapes.includes(tree.shape))return false;
  this.dummy.position.set(tree.x,(tree.y??.12)+tree.height*(this.profile.height/2-this.profile.basePad),tree.z);
  const yaw=Math.atan2(eye.x-tree.x,eye.z-tree.z);
  this.dummy.rotation.y=yaw;
  this.dummy.scale.set(tree.crown*this.profile.width,tree.height*this.profile.height,1);
  this.dummy.updateMatrix();
  const i=this.mesh.count++;
  if(this.tiles){
    const tile=planeCardTile(yaw,tree.seed);
    this.tiles.setXY(i,tile.x,tile.y);
  }
  this.mesh.setMatrixAt(i,this.dummy.matrix);
  this.color.setScalar(.88+((Math.abs(tree.seed)%7)/7)*.12);
  if(tree.tint)this.color.multiply(tree.tint);
  this.mesh.setColorAt(i,this.color);
  return true;
 }
 end(){
  updateActiveTreeInstances(this.mesh);
  if(this.tiles&&this.mesh.count){
   this.tiles.clearUpdateRanges();this.tiles.addUpdateRange(0,this.mesh.count*2);
   this.tiles.needsUpdate=true;
  }
 }
 dispose(){
  if(this.state==='disposed')return;
  this.state='disposed';this.mesh.removeFromParent();this.mesh.dispose();
  this.mesh.geometry.dispose();this.material.dispose();this.releaseTexture?.();this.releaseTexture=undefined;
 }
}

/** Preserve all potential nearby fallback shadow casters outside Battery. */
export const distanceTreeMinDistance=(shape:string,battery:boolean,wasCard?:boolean)=>{
 const nearThreshold=!battery?65:shape==='upright'||shape==='column'?36:50;
 // Never keep a card within the original 3D shadow/detail range. Delay
 // demotion by six metres only for a previously rendered 3D fallback.
 return nearThreshold+(wasCard===false?6:0);
};

// Each registered tree belongs to at most one profile. A scene without column
// trees does not allocate an unused instance buffer or request the cypress art.
export function distanceTreeProfiles(trees:readonly Pick<ImportedTree,'shape'>[],crown?:T.Texture){
 const counts=new Map<string,number>();
 for(const tree of trees)counts.set(tree.shape,(counts.get(tree.shape)??0)+1);
 return [BROADLEAF,UPRIGHT,COLUMN].flatMap(profile=>{
  const capacity=Math.min(profile.capacity,profile.shapes.reduce((n,shape)=>n+(counts.get(shape)??0),0));
  return capacity?[new DistantBroadleafLayer(undefined,{...profile,capacity},profile.id==='column'?undefined:crown)]:[];
 });
}
