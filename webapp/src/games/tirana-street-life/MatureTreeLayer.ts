import {keepSquareTree} from '../tirana-environment/publicRealmCore.mjs';
import {withKavajeCanopy} from './kavajeCanopy.mjs';
import {useMediumTree,importedTreeBudget,selectImportedTree} from './treeLodPolicy.mjs';
import {loadCompactTree} from './loadCompactTree';
import {distanceTreeMinDistance,distanceTreeProfiles,updateActiveTreeInstances,type DistantBroadleafLayer} from './DistantBroadleafLayer';
import {ImportedTreeLayer} from './ImportedTreeLayer';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CANOPY_TREES} from './canopyRegistry.mjs';
import {nearbyIndex} from './streetModels.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
export type TreeLayerOptions=StreetDetailOptions & {cullFarTrees?:boolean; bridgeCloseTreeDetail?:boolean; compactTreeTransfer?:boolean; sourceDistantBroadleaf?:boolean;cartoonCity?:boolean};
type Tree={y?:number;id:string;x:number;z:number;shape:string;height:number;crown:number;seed:number;zone:string};
const hash=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
type Batch={shape:string;lod:number;wood:T.InstancedMesh;leaves:T.InstancedMesh};

/** Mapped trunks with separate height/crown scaling: tall street trees do not
 * become oversized spherical bushes. Every replaced source ID has one owner. */
export class MatureTreeLayer {
 readonly group=new T.Group();private disposed=false;private dead=false;private last=-Infinity;
 private distanceIds?:Set<string>;
 private distanceLayers?:DistantBroadleafLayer[];private distanceReady?:number;private eye=new T.Vector3();
 private imported:ImportedTreeLayer;private importedReady=false;
 private plane?:ImportedTreeLayer;private planeReady=false;
 private mediumImported:ImportedTreeLayer;
 private mediumReady=false;private mediumUnavailable=false;private mediumIds=new Set<string>();
 private batches:Batch[]=[];private materials:T.Material[]=[];private texture?:T.CanvasTexture;
 private readonly cartoonCity:boolean;
 private near:(p:{x:number;z:number},r:number,n:number)=>Tree[];
 private dummy=new T.Object3D();private color=new T.Color();
 private viewer={x:Infinity,z:Infinity};private battery?:boolean;
 private cameraMatrix=new T.Matrix4();private cameraProjection=new T.Matrix4();
 private frustum=new T.Frustum();private projection=new T.Matrix4();private treeBounds=new T.Sphere();
 private cullFarTrees:boolean;private bridgeCloseTreeDetail:boolean;
 constructor(trees:Tree[]=CANOPY_TREES,options:TreeLayerOptions={}){
  this.cartoonCity=!!options.cartoonCity;
  const makeTree=(path:string)=>new ImportedTreeLayer(
   options.compactTreeTransfer?()=>loadCompactTree(path):undefined,path
  );
  this.imported=makeTree('/assets/tirana-streets/city-realism/urban-tree.glb');
  this.mediumImported=makeTree('/assets/tirana-streets/city-realism/urban-tree-lod1.glb');
  this.cullFarTrees=!!options.cullFarTrees;this.bridgeCloseTreeDetail=!!options.bridgeCloseTreeDetail;
  this.group.name='Tirana:mature-boulevard-and-square-trees';this.group.add(this.imported.group,this.mediumImported.group);
  const blocked=options.track?ribbonExclusion(options.track):null;
  const eligible=trees.map(withKavajeCanopy).filter(t=>keepSquareTree(t)&&pointInUrbanBounds(t,Math.max(1,t.crown/2))&&(!blocked||!blocked(t.x,t.z,Math.max(.8,t.crown*.75))));this.near=nearbyIndex(eligible.map(t=>({...t,y:groundHeight(t.x,t.z)+.12})));
  if(!this.cartoonCity&&options.sourceDistantBroadleaf){
   if(eligible.some(t=>t.shape==='upright')){
    this.plane=new ImportedTreeLayer(undefined,'/assets/tirana-streets/city-realism/plane-kiln-lod.glb',['upright']);
    this.plane.group.name='Tirana:Kiln-plane-upright-3D';
    this.group.add(this.plane.group);
   }
   this.distanceLayers=distanceTreeProfiles(eligible);
   for(const layer of this.distanceLayers)this.group.add(layer.mesh);
  }
  this.group.userData={mappedTrunks:eligible.filter(t=>t.zone!=='estimated-area-canopy').length,estimatedAreaTrunks:eligible.filter(t=>t.zone==='estimated-area-canopy').length,accuracy:'Mapped trunks, interpolated rows and estimated canopy within mapped green spaces; not satellite verified'};
  // Original clustered leaf cutout. Repeated small cards leave daylight gaps;
  // opacity is tested instead of sorted transparency on mobile.
  if(!this.cartoonCity){
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const ctx=canvas.getContext('2d')!;
  for(let i=0;i<48;i++){
   const x=16+hash(i*5+1)*96,y=16+hash(i*5+2)*96;
   ctx.fillStyle=`rgb(${125+Math.floor(hash(i)*85)},${146+Math.floor(hash(i)*80)},${98+Math.floor(hash(i)*76)})`;
   ctx.beginPath();ctx.ellipse(x,y,4+hash(i+9)*6,2+hash(i+4)*3,hash(i+8)*Math.PI,0,Math.PI*2);ctx.fill();
  }
  this.texture=new T.CanvasTexture(canvas);this.texture.colorSpace=T.SRGBColorSpace;
  }
  const wood=new T.MeshStandardMaterial({color:this.cartoonCity?0x9b7457:0x8b8170,roughness:1});
  const leafNear=new T.MeshStandardMaterial(this.cartoonCity?{color:0xffffff,roughness:1,vertexColors:true}:{map:this.texture??null,color:0x71815b,roughness:.94,alphaTest:.45,side:T.DoubleSide});
  const leafFar=new T.MeshStandardMaterial(this.cartoonCity?{color:0xffffff,roughness:1,vertexColors:true}:{color:0x526945,roughness:1,flatShading:true});this.materials.push(wood,leafNear,leafFar);
  for(const shape of ['upright','umbrella','column','garden'])for(const lod of [0,1,2]){
   const detail=lod===0,geometry=this.cartoonCity?paintedTreeGeometry(shape,lod):lod===2?distantTreeGeometry(shape):treeGeometry(shape,detail),capacity=lod===0?64:lod===1?384:6000;
   const trunk=new T.InstancedMesh(geometry.wood,wood,capacity),leaves=new T.InstancedMesh(geometry.leaves,detail?leafNear:leafFar,capacity);
   for(const mesh of [trunk,leaves]){mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=detail;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);}
   this.batches.push({shape,lod,wood:trunk,leaves});
  }
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false,force=false,camera?:T.Camera){
  if(this.dead||!viewer)return;
  if(this.distanceLayers?.length){
   let scene:T.Object3D|null=this.group;
   while(scene&&!(scene instanceof T.Scene))scene=scene.parent;
   if(scene instanceof T.Scene)for(const layer of this.distanceLayers)layer.setSkyLight(scene.environmentIntensity);
  }
  if(camera)camera.updateWorldMatrix(true,false);
  const cameraChanged=!!camera&&(!this.cameraMatrix.equals(camera.matrixWorld)||!this.cameraProjection.equals(camera.projectionMatrix));
  // A rapid pan must refresh immediately rather than wait for the normal
  // LOD cadence. A conservative fringe below covers smaller movements.
  let largeTurn=false;
  if(camera&&this.cullFarTrees){
   const a=camera.matrixWorld.elements,b=this.cameraMatrix.elements;
   largeTurn=!this.cameraProjection.equals(camera.projectionMatrix)||(a[8]*b[8]+a[9]*b[9]+a[10]*b[10])<.97;
  }
  const distanceReady=this.distanceLayers?.reduce((mask,layer,i)=>mask|(layer.ready?1<<i:0),0);
  if(!force&&!largeTurn&&this.distanceReady===distanceReady&&this.importedReady===this.imported.ready&&this.planeReady===!!this.plane?.ready&&this.mediumReady===this.mediumImported.ready&&this.mediumUnavailable===this.mediumImported.unavailable&&this.battery===battery&&seconds>=this.last&&(seconds-this.last<.2||Math.hypot(viewer.x-this.viewer.x,viewer.z-this.viewer.z)<12&&!cameraChanged))return;
  if(camera){
   this.cameraMatrix.copy(camera.matrixWorld);this.cameraProjection.copy(camera.projectionMatrix);
   this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.projection);
   this.group.updateWorldMatrix(true,false);
   if(this.distanceLayers)this.group.worldToLocal(this.eye.setFromMatrixPosition(camera.matrixWorld));
  }
  this.distanceReady=distanceReady;this.distanceLayers?.forEach(layer=>{layer.request();layer.begin();});
  this.importedReady=this.imported.ready;this.mediumReady=this.mediumImported.ready;this.mediumUnavailable=this.mediumImported.unavailable;this.imported.begin();this.mediumImported.begin();this.planeReady=!!this.plane?.ready;this.plane?.begin();
  this.last=seconds;this.viewer={x:viewer.x,z:viewer.z};this.battery=battery;
  const trees=this.near(viewer,2200,6000);let detailed=0,medium=0,culled=0;
  this.batches.forEach(b=>{b.wood.count=0;b.leaves.count=0;});
  // Spend the existing original-model budget on what is visible on the phone.
  // Trees behind the camera must not force visible broadleaf trees to use the
  // generated canopy; cypress/upright profiles keep their existing proportions.
  const originalIds=new Set<string>(),nextMediumIds=new Set<string>();let bridged=0,planeTrunks=0;
  if(!this.cartoonCity) for(const t of trees){
   const distance=Math.hypot(t.x-viewer.x,t.z-viewer.z);
   const isPlane=t.shape==='upright'&&!!this.plane;
   if(isPlane ? distance>=(battery?70:140) : distance>=(battery?75:125)||!['garden','umbrella'].includes(t.shape))continue;
   if(camera){
    this.treeBounds.center.set(t.x,(t.y??.12)+t.height/2,t.z);this.treeBounds.radius=Math.hypot(t.crown,t.height)/2;
    this.treeBounds.applyMatrix4(this.group.matrixWorld);
    if(!this.frustum.intersectsSphere(this.treeBounds))continue;
   }
   // One combined budget across LODs, with a 10 m dead band to prevent
   // rapid model swaps when the kart/camera hovers around a threshold.
   if(originalIds.size>=importedTreeBudget(battery))break;
   if(isPlane){
    this.plane?.request();
    if(this.plane?.add(t,battery)){originalIds.add(t.id);planeTrunks++;}
    continue;
   }
   const useMedium=useMediumTree(distance,this.mediumIds.has(t.id),battery);
   const level=selectImportedTree(t,battery,useMedium,this.bridgeCloseTreeDetail,this.imported,this.mediumImported);
   if(level)originalIds.add(t.id);
   if(level==='medium')nextMediumIds.add(t.id);
   if(level==='bridge')bridged++;
  }
  const nextDistanceIds=this.distanceLayers?.length?new Set<string>():undefined;
  for(const t of trees){
   if(originalIds.has(t.id))continue;
   const distance=Math.hypot(t.x-viewer.x,t.z-viewer.z);
   // Only cull distant fallbacks; nearby offscreen meshes may still cast
   // visible shadows. The radius expands enough to prefill the screen edge.
   if(camera&&this.cullFarTrees&&distance>(battery?50:70)){
    this.treeBounds.center.set(t.x,(t.y??.12)+t.height/2,t.z);
    this.treeBounds.radius=Math.hypot(t.crown,t.height)/2+Math.max(10,distance*.26);
    this.treeBounds.applyMatrix4(this.group.matrixWorld);
    if(!this.frustum.intersectsSphere(this.treeBounds)){culled++;continue;}
   }
   // Profile-specific cutouts keep mapped sizes and silhouettes. Keep the
   // original models and nearby shadow casters ahead of the far appearance.
   if(camera&&nextDistanceIds){
    const wasCard=this.distanceIds?.has(t.id);
    const cardDistance=this.plane&&t.shape==='upright'
      ? (battery?30:42)+(wasCard===false?6:0)
      : distanceTreeMinDistance(t.shape,battery,wasCard);
    if(distance>=cardDistance&&this.distanceLayers?.some(layer=>layer.add(t,this.eye))){
     nextDistanceIds.add(t.id);continue;
    }
   }
   const lod=!battery&&distance<65&&detailed<64?0:distance<(battery?120:240)&&medium<384?1:2;
   if(lod===0)detailed++;if(lod===1)medium++;
   const b=this.batches.find(b=>b.shape===t.shape&&b.lod===lod)??this.batches.find(b=>b.shape==='upright'&&b.lod===lod)!;
   if(b.wood.count>=b.wood.instanceMatrix.count)continue;
   this.dummy.position.set(t.x,t.y??.12,t.z);this.dummy.scale.set(t.crown,t.height,t.crown);this.dummy.rotation.set(0,t.seed*2.399,0);this.dummy.updateMatrix();
   b.wood.setMatrixAt(b.wood.count++,this.dummy.matrix);b.leaves.setMatrixAt(b.leaves.count,this.dummy.matrix);
   if(this.cartoonCity)this.color.setHSL(.20+(t.seed%5)*.014,.071+(t.seed%4)*.016,.76+(t.seed%6)*.019);
   else this.color.setHSL(.235+(t.seed%5)*.008,.2+(t.seed%4)*.02,.62+(t.seed%6)*.025);
   b.leaves.setColorAt(b.leaves.count++,this.color);
  }
  this.distanceIds=nextDistanceIds;
  this.distanceLayers?.forEach(layer=>layer.end());
  this.group.userData.sourceDistantBroadleafTrunks=this.distanceLayers?.reduce((count,layer)=>count+layer.mesh.count,0)??0;
  if(this.distanceLayers)this.group.userData.sourceDistantProfiles=Object.fromEntries(
    this.distanceLayers.map(layer=>[layer.profileId,layer.mesh.count]));
  this.imported.end();this.mediumImported.end();this.plane?.end();this.mediumIds=nextMediumIds;
  this.group.userData.importedTrunks=originalIds.size;
  this.group.userData.planeProfileTrunks=planeTrunks;
  this.group.userData.mediumImportedTrunks=nextMediumIds.size;
   this.group.userData.bridgedCloseTrunks=bridged;
  this.group.userData.importedRadius=battery?75:125;
  this.group.userData.visibleTrunks=trees.length-culled;this.group.userData.frustumCulledTrunks=culled;this.group.userData.radius=2200;
  for(const {wood,leaves} of this.batches){
   updateActiveTreeInstances(wood);updateActiveTreeInstances(leaves);
  }
 }
 retire(){this.dead=true;}
 dispose(){if(this.disposed)return;this.disposed=true;this.dead=true;this.distanceLayers?.forEach(layer=>layer.dispose());this.imported.dispose();this.mediumImported.dispose();this.plane?.dispose();this.mediumIds.clear();this.group.removeFromParent();this.batches.forEach(b=>{b.wood.dispose();b.leaves.dispose();b.wood.geometry.dispose();b.leaves.geometry.dispose();});this.materials.forEach(m=>m.dispose());this.texture?.dispose();this.group.clear();}
}

function treeGeometry(shape:string,detail:boolean){
 const wood:T.BufferGeometry[]=[],leaves:T.BufferGeometry[]=[];
 const umbrella=shape==='umbrella',column=shape==='column',garden=shape==='garden';
 const trunkTop=umbrella?.77:column?.8:garden?.49:.64;
 const line=(a:number[],b:number[],r1:number,r2:number)=>{
  const start=new T.Vector3().fromArray(a),end=new T.Vector3().fromArray(b),direction=end.clone().sub(start);
  const geo=new T.CylinderGeometry(r2,r1,direction.length(),detail?7:5,1);
  geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),direction.clone().normalize()));geo.translate(...start.add(end).multiplyScalar(.5).toArray() as [number,number,number]);wood.push(geo);
 };
 line([0,0,0],[.018,trunkTop*.53,-.025],.045,.03);line([.018,trunkTop*.53,-.025],[.065,trunkTop,.015],.03,.011);
 const clusters=umbrella?12:column?14:garden?13:17;
 for(let i=0;i<clusters;i++){
  const a=i*2.399,spread=column?.17:umbrella?.34:.24;
  const radial=spread*(.55+hash(i+20)*.6),x=Math.cos(a)*radial,z=Math.sin(a)*radial;
  const y=umbrella?.81+hash(i+31)*.1:column?.35+i/clusters*.57:garden?.46+hash(i+31)*.4:.43+i/clusters*.49;
  line([.025,trunkTop*.62,0],[x*.8,y-.04,z*.8],.012,.003);
  const rx=column?.19:umbrella?.22:.23,ry=umbrella?.09:column?.11:.18;
  if(detail){
   for(let j=0;j<18;j++){
    const theta=hash(i*81+j*3)*Math.PI*2,sy=hash(i*57+j*7)*2-1,sr=Math.sqrt(1-sy*sy),rr=.45+hash(i*45+j)*.55;
    const g=new T.PlaneGeometry(rx*.77,ry*.8);g.rotateX(hash(i*23+j)*Math.PI);g.rotateY(theta);g.rotateZ(hash(j*19+i)*Math.PI);
    g.translate(x+Math.cos(theta)*rx*rr*sr,y+sy*ry*rr,z+Math.sin(theta)*rx*rr*sr);leaves.push(g);
   }
  }else{
   const g=new T.IcosahedronGeometry(1,0);g.scale(rx,ry,rx*.86);g.translate(x,y,z);leaves.push(g);
  }
 }
 const merge=(geos:T.BufferGeometry[])=>{const out=mergeGeometries(geos)!;geos.forEach(g=>g.dispose());return out;};
 return {wood:merge(wood),leaves:merge(leaves)};
}

/** 30 triangles per distant tree instead of hundreds of crown/branch triangles. */
function distantTreeGeometry(shape:string){
 const column=shape==='column',umbrella=shape==='umbrella';
 const wood=new T.CylinderGeometry(.018,.035,.62,5).translate(0,.31,0);
 const leaves=new T.IcosahedronGeometry(1,0).scale(column?.2:.48,umbrella?.13:.32,column?.2:.43).translate(0,umbrella?.84:.7,0);
 return {wood,leaves};
}


/** Rounded, painted-looking canopy: static vertex tones, instanced by the
 * existing three budgets. The grove remains in its mapped position. */
export function paintedTreeGeometry(shape:string,lod:number){
 const column=shape==='column',umbrella=shape==='umbrella',garden=shape==='garden';
 const top=umbrella?.79:column?.79:garden?.52:.63;
 const wood:T.BufferGeometry[]=[], leaves:T.BufferGeometry[]=[];
 const branch=(x:number,y:number,z:number,x2:number,y2:number,z2:number,base:number,tip:number)=>{
   const a=new T.Vector3(x,y,z),b=new T.Vector3(x2,y2,z2),d=b.clone().sub(a);
   const g=new T.CylinderGeometry(tip,base,d.length(),lod===2?5:7,1);
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.normalize()));
   a.add(b).multiplyScalar(.5);g.translate(a.x,a.y,a.z);wood.push(g);
 };
 branch(0,0,0,.036,top*.52,-.018,.052,.039);
 branch(.036,top*.52,-.018,.019,top,.031,.039,.017);
 const count=lod===0?(column?8:9):lod===1?5:1;
 const base=new T.Color(0x4b7853),mid=new T.Color(0x7fa061),tip=new T.Color(0xc4cf83),tint=new T.Color();
 for(let i=0;i<count;i++){
   const a=i*2.399, fan=i===0?0:((column?.11:umbrella?.29:.235)*(.62+hash(i+19)*.37));
   const cx=Math.cos(a)*fan,cz=Math.sin(a)*fan, variation=hash(i+11);
   const cy=column?.3+.61*(i+1)/count:umbrella?.80+variation*.085:garden?.56+variation*.3:.62+variation*.28;
   const rx=(column?.165:umbrella?.245:.283)*(i===0?1.08:.81+variation*.16);
   const ry=column?.20:umbrella?.14:.235+variation*.045;
   if(i>0&&lod===0)branch(.028,top*.65,0,cx*.9,cy-.045,cz*.9,.024,.009);
   const g=new T.SphereGeometry(1,lod===0?10:lod===1?8:6,lod===0?7:lod===1?5:4);
   const p=g.getAttribute('position'),rgb=new Float32Array(p.count*3);
   for(let k=0;k<p.count;k++){
     const x=p.getX(k),y=p.getY(k),z=p.getZ(k);
     const wobble=1+.11*Math.sin(x*4.2+z*2.7+i)*Math.sin(y*5+z*5+i*.44);
     p.setXYZ(k,cx+x*rx*wobble,cy+y*ry*wobble,cz+z*rx*.89*wobble);
     const light=Math.max(0,Math.min(1,(y*.64-x*.20-z*.15+1)/2+variation*.06));
     if(light<.56)tint.copy(base).lerp(mid,light/.56);else tint.copy(mid).lerp(tip,(light-.56)/.44);
     const pigment=.955+.04*Math.sin(x*8.7+y*6.8+z*7.1+i);
     rgb[k*3]=tint.r*pigment;rgb[k*3+1]=tint.g*pigment;rgb[k*3+2]=tint.b*pigment;
   }
   p.needsUpdate=true;g.computeVertexNormals();g.setAttribute('color',new T.BufferAttribute(rgb,3));leaves.push(g);
 }
 const merge=(parts:T.BufferGeometry[])=>{const g=mergeGeometries(parts)!;parts.forEach(p=>p.dispose());return g;};
 return {wood:merge(wood),leaves:merge(leaves)};
}
