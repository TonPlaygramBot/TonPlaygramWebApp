import {RetailChanges} from './retailBatches';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {cafeFabric,type CafeTerraceSite} from './outdoorCafeCore.mjs';
import {alignCafeFurniture,coveredCafeGeometry,cafeCloseGeometry,cafeDeckGeometry,cafeMidGeometry} from './outdoorCafeGeometry';
import {nearbyIndex} from './streetModels.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {hash} from '../tirana-city-completion/placementCore.mjs';
import {TerraceGuests} from './TerraceGuests';

// The charcoal Mon Cheri frontage has plain wine-coloured shades in
// KartaView 1289948969. This applies to the Barrikadave site alone.
const burgundyShade=(site:CafeTerraceSite)=>site.id==='node/7791466843'&&site.buildingId==='682795211';
const shadeVariant=(site:CafeTerraceSite)=>burgundyShade(site)?1:hash(site.id)%3;
const ASSET='/assets/tirana-streets/completion/cafe-terrace.glb';
const CAP=22,CLOSE_CAP=4,MID_CAP=10;
type Geometry={body:T.BufferGeometry;trim:T.BufferGeometry};
type Batches={body:T.InstancedMesh;trim:T.InstancedMesh};
type View={x:number;z:number};

// Keep all four original GLB meshes at distance. Bake transforms and material
// colours into two batches, leaving the coloured fabric tintable per venue.
function distantGeometry(scene:T.Group):(Geometry&{stripe:T.Color})|undefined {
 const root=scene.getObjectByName('cafe_terrace');
 if(!root)return;
 root.updateWorldMatrix(true,true);
 const inverse=root.matrixWorld.clone().invert();
 const pieces:T.BufferGeometry[]=[];
 const stripe=new T.Color();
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
  if(accent)trim=geo;
  else {
   // Six panels are in the furniture batch in the source GLB. Mark their
   // vertices once so only this fabric can inherit the venue's shade.
   const mask=new Uint8Array(colors.count);
   if(node.material.name==='Cafe awning stripe'){
    mask.fill(1);
    stripe.copy(node.material.color);
   }
   geo.setAttribute('cafeStripe',new T.BufferAttribute(mask,1));
   pieces.push(geo);
  }
 });
 const body=pieces.length===3&&trim?mergeGeometries(pieces):null;
 pieces.forEach(geo=>geo.dispose());
 if(!body||!trim){trim?.dispose();return;}
 return {body,trim,stripe};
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
 private distant?:(Batches&{stripe:T.Color});
 private decks?:T.InstancedMesh;
 private detailed=new Map<number,Batches>();
 private guests?:TerraceGuests;
 private midSites=new Set<CafeTerraceSite>();
 private closeSites=new Set<CafeTerraceSite>();
 private dummy=new T.Object3D();
 private color=new T.Color();
 private material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.76});
 private dead=false;
 private requested=false;
 private readonly changes=new RetailChanges();
 private near:(viewer:View,radius:number,limit:number)=>CafeTerraceSite[];
 constructor(readonly sites:readonly CafeTerraceSite[],withGuests=false){
  if(withGuests){this.guests=new TerraceGuests();this.group.add(this.guests.group);}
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
    if(geometry){
     const pair=this.batches(geometry,CAP,'distant');
     const material=this.material.clone();
     material.customProgramCacheKey=()=> 'tirana-cafe-distant-panels-v1';
     material.onBeforeCompile=shader=>{
      shader.vertexShader='attribute float cafeStripe;\n'+shader.vertexShader.replace(
       '#include <color_vertex>',`
       #include <color_vertex>
       #ifdef USE_INSTANCING_COLOR
        vColor.xyz=mix(color.xyz,instanceColor.xyz,cafeStripe);
       #endif
      `);
     };
     pair.body.material=material;
     this.distant={...pair,stripe:geometry.stripe};
    }
    else this.group.userData.assetUnavailable=true;
   } finally { releaseSource(scene); }
  }).catch(()=>{if(!this.dead)this.group.userData.assetUnavailable=true;});
 }
 time(seconds:number){this.guests?.time(seconds);}
 // One shared compact set for the few tables tucked under an existing
 // awning. The same geometry at distance keeps the parasol from popping in.
 private covered(){
  let pair=this.detailed.get(6);
  if(!pair){
   pair=this.batches(coveredCafeGeometry(),CAP,'sheltered');
   this.detailed.set(6,pair);
  }
  return pair;
 }
 private local(site:CafeTerraceSite,close:boolean){
  const variant=shadeVariant(site),key=variant+(close?0:3);
  let pair=this.detailed.get(key);
  if(!pair){
   pair=close?this.batches(cafeCloseGeometry(variant),CLOSE_CAP,'close'):
    this.batches(cafeMidGeometry(variant),MID_CAP,'mid');
   this.detailed.set(key,pair);
  }
  return pair;
 }
 update(viewer:View,battery:boolean,minute?:number){
  if(this.dead)return;
  const near=this.near(viewer,battery?72:128,battery?10:CAP);
  if(!this.distant&&near.length)this.load();
  const detailed=new Set<CafeTerraceSite>(),medium=new Set<CafeTerraceSite>();
  const clear=(pair:Batches)=>{pair.body.count=pair.trim.count=0;};
  if(this.distant)clear(this.distant);
  this.detailed.forEach(clear);
  if(this.decks)this.decks.count=0;
  for(const site of near){
   const d=(site.x-viewer.x)**2+(site.z-viewer.z)**2;
   const closeRange=(battery?14:29)+(this.closeSites.has(site)?3:0);
   const midRange=(battery?30:54)+(this.midSites.has(site)?5:0);
   const close=d<closeRange**2&&detailed.size<(battery?2:CLOSE_CAP);
   const mid=d<midRange**2&&medium.size+detailed.size<(battery?5:MID_CAP);
   // Procedural seats remain available during the asynchronous GLB load.
   const pair=site.underAwning?this.covered():close||mid?this.local(site,close):this.distant;
   if(!pair)continue;
   if(close)detailed.add(site);else if(mid)medium.add(site);
   this.dummy.position.set(site.x,groundHeight(site.x,site.z)+(site.deckLevel??.125),site.z);
   this.dummy.rotation.set(0,site.yaw,0);
   if(!this.decks){
    this.decks=new T.InstancedMesh(cafeDeckGeometry(),this.material,CAP);
    this.decks.name='Terrace · timber plinths';
    this.decks.receiveShadow=true;
    this.decks.count=0;
    this.decks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(this.decks);
   }
   this.dummy.scale.setScalar(1);
   this.dummy.updateMatrix();
   this.decks.setMatrixAt(this.decks.count++,this.dummy.matrix);
   const scale=pair===this.distant?site.scale:1;
   this.dummy.scale.set(scale,1,scale);
   this.dummy.updateMatrix();
   const shade=this.color.setHex(burgundyShade(site)?0x682133:cafeFabric(site.id));
   if(pair===this.distant)pair.body.setColorAt(pair.body.count,shadeVariant(site)===1?shade:this.distant.stripe);
   pair.body.setMatrixAt(pair.body.count++,this.dummy.matrix);
   pair.trim.setColorAt(pair.trim.count,shade);
   pair.trim.setMatrixAt(pair.trim.count++,this.dummy.matrix);
  }
  if(this.decks)this.commit(this.decks);
  this.closeSites=detailed;this.midSites=medium;
  this.guests?.update(detailed,viewer,battery,minute);
  const flush=(pair:Batches,key:number)=>{
   for(const mesh of [pair.body,pair.trim]){
    this.commit(mesh);
    mesh.castShadow=key<3&&!battery&&mesh.visible;
   }
  };
  if(this.distant)flush(this.distant,6);
  this.detailed.forEach(flush);
 }
 private commit(mesh:T.InstancedMesh){
  const matrixVersion=mesh.instanceMatrix.version;
  this.changes.commit(mesh);
  // Geometry is fixed for each batch. Recompute only after layout/count
  // changes; fabric tint and the guest clock do not move its bounds.
  if(mesh.visible&&(!mesh.boundingSphere||mesh.instanceMatrix.version!==matrixVersion))mesh.computeBoundingSphere();
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  this.guests?.dispose();
  this.decks?.geometry.dispose();this.decks?.dispose();this.decks=undefined;
  if(this.distant)(this.distant.body.material as T.Material).dispose();
  for(const pair of [this.distant,...this.detailed.values()]){
   if(pair)for(const mesh of [pair.body,pair.trim]){
    mesh.dispose();mesh.geometry.dispose();
   }
  }
  this.closeSites.clear();this.midSites.clear();this.detailed.clear();this.distant=undefined;
  this.material.dispose();this.group.clear();this.group.removeFromParent();
 }
}
