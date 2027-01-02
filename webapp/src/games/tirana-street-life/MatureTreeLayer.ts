import {decodeTreeBarkScan} from './treeBarkScan.mjs';
import {CrownFoliage,softenCanopySun,canopyTint,foldLeafCards,lightLeafCards} from './CrownFoliage';
import {keepSquareTree} from '../tirana-environment/publicRealmCore.mjs';
import {withKavajeCanopy} from './kavajeCanopy.mjs';
import {useMediumTree,importedTreeBudget,selectImportedTree} from './treeLodPolicy.mjs';
import {loadCompactTree} from './loadCompactTree';
import {distanceTreeMinDistance,distanceTreeProfiles,updateActiveTreeInstances,type DistantBroadleafLayer} from './DistantBroadleafLayer';
import {ImportedTreeLayer} from './ImportedTreeLayer';
import {distantTreeGeometry,treeBatchPlan} from './DistantTreeGeometry';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {CANOPY_TREES} from './canopyRegistry.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
export type TreeLayerOptions=StreetDetailOptions & {careerDetail?:boolean; cullFarTrees?:boolean; bridgeCloseTreeDetail?:boolean; compactTreeTransfer?:boolean; sourceDistantBroadleaf?:boolean; leafLight?:boolean; recordSidewalkRoots?:boolean};
type Tree={tint?:T.Color;y?:number;baseOffset?:number;id:string;x:number;z:number;shape:string;height:number;crown:number;seed:number;zone:string};
const hash=(n:number)=>{const x=Math.sin(n*127.1+311.7)*43758.5453;return x-Math.floor(x);};
type Batch={shape:string;lod:number;alias?:string;eyePass?:NearTreeDraw;wood:T.InstancedMesh;leaves:T.InstancedMesh};
const shapes=['upright','umbrella','column','garden'];
const maxTrees=6000,treeRadius=2200,treeMargin=80;

// The terrain shader lifts each vertex in Y. Intersect a vertical column
// instead of assuming a flat street. Each plane limits the possible Y range.
// A full crown width is a conservative radius for every generated profile,
// including folded cards. Leave room for wind and float instance transforms.
function outsideView(frustum:T.Frustum,t:Tree){
 let bottom=-Infinity,top=Infinity;
 const radius=t.crown+.2;
 for(let i=0;i<6;i++){
  const {normal,constant}=frustum.planes[i];
  const d=normal.x*t.x+normal.z*t.z+constant+radius;
  if(normal.y>0)bottom=Math.max(bottom,-d/normal.y);
  else if(normal.y<0)top=Math.min(top,-d/normal.y);
  else if(d<0)return true;
  if(bottom>top)return true;
 }
 return false;
}

// Pack offscreen near and medium trees last. Shadows still draw every instance. A pan
// or secondary camera can bring a tree back between LOD updates, so only
// trim the suffix still outside the actual draw camera. Never rewrite buffers
// during a render, or hide an offscreen tree from the sun.
class NearTreeDraw {
 readonly deferred:Tree[];
 hidden=0;
 total=0;
 private visible=-1;
 reset(){this.hidden=0;this.visible=-1;}
 constructor(wood:T.InstancedMesh,leaves:T.InstancedMesh){
  this.deferred=new Array(wood.instanceMatrix.count);
  const projection=new T.Matrix4(),previous=new T.Matrix4(),frustum=new T.Frustum();
  for(const mesh of [wood,leaves]){
   mesh.onBeforeRender=(_renderer,_scene,camera)=>{
    mesh.count=this.total;
    if(!this.hidden)return;
    const world=mesh.matrixWorld.elements;
    if(world[4]||world[6])return; // Only a vertical axis can ignore the terrain lift.
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld);
    // Trunks and crowns share the same instance order. Recheck the fringe
    // only once per actual view, even on a paused frame or secondary draw.
    if(this.visible<0||!previous.equals(projection)){
     previous.copy(projection);
     frustum.setFromProjectionMatrix(projection);
     this.visible=this.total;
     for(let i=this.hidden-1;i>=0&&outsideView(frustum,this.deferred[i]);i--)this.visible--;
    }
    mesh.count=this.visible;
   };
   mesh.onAfterRender=mesh.onBeforeShadow=()=>{mesh.count=this.total;};
  }
 }
}

// The 2.2 km canopy query covered ~4,900 of the street furniture index's
// 64 m cells. Keep one private row per static trunk instead. A camera pan or
// a late model load changes visibility, but never changes this distance order.
function treeIndex(trees:Tree[],enhanced:boolean){
 // Soil continues underneath the walk and grass meshes. Trunks start at
 // terrain level in every LOD, except for explicitly seated bank trees.
 const rows=trees.map(({id,x,z,baseOffset,height,crown,shape,zone,seed},order)=>({
  id,x,z,baseOffset,height,crown,shape,zone,seed,y:groundHeight(x,z)+(baseOffset??0),
  tint:enhanced?canopyTint(shape,zone,seed):undefined,extent:Math.hypot(crown,height)/2,order,distance:0
 }));
 const candidates:typeof rows=[],hits:typeof rows=[];
 const byDistance=(a:typeof rows[number],b:typeof rows[number])=>a.distance-b.distance||a.order-b.order;
 // A walking step changes only a few ranks per tree. Bound insertion work
 // even if the viewer crosses a dense row of trees in that step.
 function orderAfterStep(){
  let moves=0;
  for(let i=1;i<hits.length;i++){
   const row=hits[i];
   let j=i;
   while(j>0&&byDistance(row,hits[j-1])<0){hits[j]=hits[j-1];j--;}
   if(j===i)continue;
   hits[j]=row;
   moves+=i-j;
   if(moves>hits.length*6){hits.sort(byDistance);return;}
  }
 }
 let centerX=Infinity,centerZ=Infinity;
 let lastX=Infinity,lastZ=Infinity;
 return (viewer:{x:number;z:number})=>{
  if(viewer.x===lastX&&viewer.z===lastZ)return hits;
  const shortStep=Math.hypot(viewer.x-lastX,viewer.z-lastZ)<=2;
  lastX=viewer.x;lastZ=viewer.z;hits.length=0;
  // Include the full margin before applying the cap. Until the viewer has
  // moved that far no omitted trunk can enter the visible circle.
  const refresh=Math.hypot(lastX-centerX,lastZ-centerZ)>=treeMargin;
  if(refresh){
   centerX=lastX;centerZ=lastZ;candidates.length=0;
   const range=treeRadius+treeMargin;
   for(const row of rows){
    const dx=row.x-lastX,dz=row.z-lastZ;
    if(dx*dx+dz*dz<=range*range)candidates.push(row);
   }
  }
  let outside=0;
  for(const row of candidates){
   row.distance=Math.hypot(row.x-lastX,row.z-lastZ);
   if(row.distance<treeRadius)hits.push(row);
   else candidates[outside++]=row;
  }
  if(shortStep&&!refresh)orderAfterStep();
  else hits.sort(byDistance);
  // Newly visible trees enter at the far end. Keep the margin there and
  // retain the entire distance order even when the draw cap trims hits.
  if(outside)candidates.copyWithin(hits.length,0,outside);
  for(let i=0;i<hits.length;i++)candidates[i]=hits[i];
  if(hits.length>maxTrees)hits.length=maxTrees;
  return hits;
 };
}

/** Mapped trunks with separate height/crown scaling: tall street trees do not
 * become oversized spherical bushes. Every replaced source ID has one owner. */
export class MatureTreeLayer {
 readonly group=new T.Group();private disposed=false;private dead=false;private last=-Infinity;
 private crown?:CrownFoliage;
 private readonly bark=barkGrain();
 private barkNormal?:T.DataTexture;
 private distanceIds?:Set<string>;
 private distanceLayers?:DistantBroadleafLayer[];private distanceReady?:number;private eye=new T.Vector3();
 private imported:ImportedTreeLayer;private importedReady=false;
 private plane?:ImportedTreeLayer;private planeReady=false;
 private mediumImported:ImportedTreeLayer;
 private mediumReady=false;private mediumUnavailable=false;private mediumIds=new Set<string>();
 private batches:Batch[]=[];private materials:T.Material[]=[];private texture:T.CanvasTexture;
 private batchesByShape?:Map<string,Batch[]>;
 private sidewalkRoots?:readonly Tree[];
 takeSidewalkRoots(){
  const roots=this.sidewalkRoots??[];
  this.sidewalkRoots=undefined;
  return roots;
 }
 private near:ReturnType<typeof treeIndex>;
 private dummy=new T.Object3D();private color=new T.Color();
 private viewer={x:Infinity,z:Infinity};private battery?:boolean;
 private cameraMatrix=new T.Matrix4();private cameraProjection=new T.Matrix4();
 private frustum=new T.Frustum();private projection=new T.Matrix4();private treeBounds=new T.Sphere();
 private nearFrustum?:T.Frustum;
 private cullFarTrees:boolean;private bridgeCloseTreeDetail:boolean;
 constructor(trees:Tree[]=CANOPY_TREES,options:TreeLayerOptions={}){
  if(options.careerDetail)this.nearFrustum=new T.Frustum();
  const blocked=options.track?ribbonExclusion(options.track):null;
  const eligible=trees.map(withKavajeCanopy).filter(t=>keepSquareTree(t)&&pointInUrbanBounds(t,Math.max(1,t.crown/2))&&(!blocked||!blocked(t.x,t.z,Math.max(.8,t.crown*.75))));
  if(options.recordSidewalkRoots)this.sidewalkRoots=eligible;
  if(options.sourceDistantBroadleaf&&eligible.some(t=>t.shape!=='column'))this.crown=new CrownFoliage(this.group,options.leafLight);
  const makeTree=(path:string)=>new ImportedTreeLayer(
   options.compactTreeTransfer?()=>loadCompactTree(path):undefined,path,undefined,undefined,options.leafLight,this.crown?.breeze
  );
  this.imported=makeTree('/assets/tirana-streets/city-realism/urban-tree.glb');
  this.mediumImported=makeTree('/assets/tirana-streets/city-realism/urban-tree-lod1.glb');
  this.cullFarTrees=!!options.cullFarTrees;this.bridgeCloseTreeDetail=!!options.bridgeCloseTreeDetail;
  this.group.name='Tirana:mature-boulevard-and-square-trees';this.group.add(this.imported.group,this.mediumImported.group);
  if(options.sourceDistantBroadleaf){
   if(eligible.some(t=>t.shape==='upright')){
    this.plane=new ImportedTreeLayer(undefined,'/assets/tirana-streets/city-realism/plane-kiln-lod.glb',['upright'],this.crown&&{twig:this.crown.twig,grain:this.bark},options.leafLight,this.crown?.breeze);
    this.plane.group.name='Tirana:Kiln-plane-upright-3D';
    this.group.add(this.plane.group);
   }
   this.distanceLayers=distanceTreeProfiles(eligible,this.crown?.atlas);
   for(const layer of this.distanceLayers)this.group.add(layer.mesh);
  }
  this.near=treeIndex(eligible,!!this.crown);
  this.group.userData={mappedTrunks:eligible.filter(t=>t.zone!=='estimated-area-canopy').length,estimatedAreaTrunks:eligible.filter(t=>t.zone==='estimated-area-canopy').length,accuracy:'Mapped trunks, interpolated rows and estimated canopy within mapped green spaces; not satellite verified'};
  // Original clustered leaf cutout. Repeated small cards leave daylight gaps;
  // opacity is tested instead of sorted transparency on mobile.
  if(this.crown)this.texture=this.crown.twig;
  else{
   const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;const ctx=canvas.getContext('2d')!;
   for(let i=0;i<48;i++){
    const x=16+hash(i*5+1)*96,y=16+hash(i*5+2)*96;
    ctx.fillStyle=`rgb(${125+Math.floor(hash(i)*85)},${146+Math.floor(hash(i)*80)},${98+Math.floor(hash(i)*76)})`;
    ctx.beginPath();ctx.ellipse(x,y,4+hash(i+9)*6,2+hash(i+4)*3,hash(i+8)*Math.PI,0,Math.PI*2);ctx.fill();
   }
   this.texture=new T.CanvasTexture(canvas);this.texture.colorSpace=T.SRGBColorSpace;
  }
  const wood=new T.MeshStandardMaterial({color:0x978b78,map:this.bark,roughness:1});
  // Only the existing near fallback trunks in the enhanced city path.
  // LOD0 is disabled in battery mode; all other materials stay original.
  const woodDetail=this.crown&&options.leafLight?wood.clone():wood;
  if(woodDetail!==wood){
   this.barkNormal=barkSurfaceNormal(this.bark);
   woodDetail.normalMap=this.barkNormal??null;
   woodDetail.normalScale.set(.65,.65);
   this.materials.push(woodDetail);
  }
  const leafNear=new T.MeshStandardMaterial({map:this.texture,color:this.crown?0xf7ffe6:0x71815b,roughness:.94,alphaTest:this.crown?.24:.45,side:T.DoubleSide});
  if(this.crown){lightLeafCards(leafNear);if(options.leafLight)softenCanopySun(leafNear);}
  const leafFar=new T.MeshStandardMaterial({color:0x526945,roughness:1,flatShading:true});this.materials.push(wood,leafNear,leafFar);
  // Each trunk can occupy at most one slot in its shape's LOD. Preserve the
  // upright fallback for unknown profiles, including supplemental race trees.
  const counts=new Map<string,number>();
  for(const tree of eligible){
   const shape=shapes.includes(tree.shape)?tree.shape:'upright';
   counts.set(shape,(counts.get(shape)??0)+1);
  }
  for(const {shape,lod,capacity,alias} of treeBatchPlan(shapes,counts,maxTrees)){
   const detail=lod===0,geometry=lod===2?distantTreeGeometry(shape):treeGeometry(shape,detail,!!this.crown);
   const trunk=new T.InstancedMesh(geometry.wood,detail?woodDetail:wood,capacity),leaves=new T.InstancedMesh(geometry.leaves,(detail||lod===1&&this.crown)?leafNear:leafFar,capacity);
   for(const mesh of [trunk,leaves]){mesh.count=0;mesh.frustumCulled=false;mesh.castShadow=detail;mesh.receiveShadow=true;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);}
   if(lod<2)this.crown?.breeze.bind(leaves);
   const eyePass=lod<2&&this.nearFrustum?new NearTreeDraw(trunk,leaves):undefined;
   this.batches.push({shape,lod,alias,wood:trunk,leaves,eyePass});
  }
 }
 // StreetRenderer updates streamed details before the follow camera moves.
 // In Career, wait for its final transform to choose visible models and
 // partition the eye pass. Keep the player as the streaming/LOD origin.
 private pending?:{x:number;z:number;seconds:number;battery:boolean;force:boolean;dirty:boolean};
 useDrawCamera(){
  if(this.nearFrustum)this.pending={x:0,z:0,seconds:0,battery:false,force:false,dirty:false};
  return this;
 }
 selectTreeView(camera:T.Camera){
  const p=this.pending;
  if(!p?.dirty||this.dead)return;
  p.dirty=false;
  this.updateTrees(p.seconds,p,p.battery,p.force,camera);
  p.force=false;
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false,force=false,camera?:T.Camera){
  if(this.dead||!viewer)return;
  const p=this.pending;
  if(p&&camera){
   p.x=viewer.x;p.z=viewer.z;p.seconds=seconds;p.battery=battery;p.force||=force;p.dirty=true;
   return;
  }
  if(p)p.dirty=p.force=false;
  this.updateTrees(seconds,viewer,battery,force,camera);
 }
 private updateTrees(seconds:number,viewer:{x:number;z:number},battery:boolean,force:boolean,camera?:T.Camera){
  // The wind clock also advances during the stationary-camera LOD fast path.
  this.crown?.breeze.update(seconds,battery,viewer);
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
  if(camera&&(this.cullFarTrees||this.pending)){
   const a=camera.matrixWorld.elements,b=this.cameraMatrix.elements;
   largeTurn=!this.cameraProjection.equals(camera.projectionMatrix)||(a[8]*b[8]+a[9]*b[9]+a[10]*b[10])<.97;
  }
  const distanceReady=this.distanceLayers?.reduce((mask,layer,i)=>mask|(layer.ready?1<<i:0),0);
  if(!force&&!largeTurn&&this.distanceReady===distanceReady&&this.importedReady===this.imported.ready&&this.planeReady===!!this.plane?.ready&&this.mediumReady===this.mediumImported.ready&&this.mediumUnavailable===this.mediumImported.unavailable&&this.battery===battery&&seconds>=this.last&&(seconds-this.last<.2||Math.hypot(viewer.x-this.viewer.x,viewer.z-this.viewer.z)<12&&!cameraChanged))return;
  if(camera){
   this.cameraMatrix.copy(camera.matrixWorld);this.cameraProjection.copy(camera.projectionMatrix);
   this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);this.frustum.setFromProjectionMatrix(this.projection);
   this.group.updateWorldMatrix(true,false);
   this.nearFrustum?.setFromProjectionMatrix(this.projection.multiply(this.group.matrixWorld));
   if(this.distanceLayers)this.group.worldToLocal(this.eye.setFromMatrixPosition(camera.matrixWorld));
  }
  this.distanceReady=distanceReady;this.distanceLayers?.forEach(layer=>{layer.request();layer.begin();});
  this.importedReady=this.imported.ready;this.mediumReady=this.mediumImported.ready;this.mediumUnavailable=this.mediumImported.unavailable;this.imported.begin();this.mediumImported.begin();this.planeReady=!!this.plane?.ready;this.plane?.begin();
  this.last=seconds;this.viewer={x:viewer.x,z:viewer.z};this.battery=battery;
  const trees=this.near(viewer);let detailed=0,medium=0,culled=0;
  if(!this.batchesByShape){
   this.batchesByShape=new Map();
   for(const batch of this.batches){
    const levels=this.batchesByShape.get(batch.shape)??[];
    levels[batch.lod]=batch;
    this.batchesByShape.set(batch.shape,levels);
    if(batch.alias){
     const aliasLevels=this.batchesByShape.get(batch.alias)??[];
     aliasLevels[batch.lod]=batch;
     this.batchesByShape.set(batch.alias,aliasLevels);
    }
   }
  }
  this.batches.forEach(b=>{b.wood.count=0;b.leaves.count=0;b.eyePass?.reset();});
  // Spend the existing original-model budget on what is visible on the phone.
  // Trees behind the camera must not force visible broadleaf trees to use the
  // generated canopy; cypress/upright profiles keep their existing proportions.
  this.crown?.begin();
  const originalIds=new Set<string>(),nextMediumIds=new Set<string>();let bridged=0,planeTrunks=0;
  const broadleafRange=battery?75:125,planeRange=this.plane?(battery?70:140):0;
  const importRange=Math.max(broadleafRange,planeRange);
  for(const t of trees){
   const distance=t.distance??Math.hypot(t.x-viewer.x,t.z-viewer.z);
   if(distance>=importRange)break;
   const isPlane=t.shape==='upright'&&!!this.plane;
   if(isPlane ? distance>=planeRange : distance>=broadleafRange||(t.shape!=='garden'&&t.shape!=='umbrella'))continue;
   if(camera){
    this.treeBounds.center.set(t.x,(t.y??.12)+t.height/2,t.z);this.treeBounds.radius=t.extent??Math.hypot(t.crown,t.height)/2;
    this.treeBounds.applyMatrix4(this.group.matrixWorld);
    if(!this.frustum.intersectsSphere(this.treeBounds))continue;
   }
   // One combined budget across LODs, with a 10 m dead band to prevent
   // rapid model swaps when the kart/camera hovers around a threshold.
   if(originalIds.size>=importedTreeBudget(battery))break;
   if(isPlane){
    this.plane?.request();
    if(this.plane?.add(t,battery)){originalIds.add(t.id);this.crown?.add(t);planeTrunks++;}
    continue;
   }
   const useMedium=useMediumTree(distance,this.mediumIds.has(t.id),battery);
   const level=selectImportedTree(t,battery,useMedium,this.bridgeCloseTreeDetail,this.imported,this.mediumImported);
   if(level){originalIds.add(t.id);this.crown?.add(t);}
   if(level==='medium')nextMediumIds.add(t.id);
   if(level==='bridge')bridged++;
  }
  const nextDistanceIds=this.distanceLayers?.length?new Set<string>():undefined;
  for(const t of trees){
   if(originalIds.has(t.id))continue;
   const distance=t.distance??Math.hypot(t.x-viewer.x,t.z-viewer.z);
   // Only cull distant fallbacks; nearby offscreen meshes may still cast
   // visible shadows. The radius expands enough to prefill the screen edge.
   if(camera&&this.cullFarTrees&&distance>(battery?50:70)){
    this.treeBounds.center.set(t.x,(t.y??.12)+t.height/2,t.z);
    this.treeBounds.radius=(t.extent??Math.hypot(t.crown,t.height)/2)+Math.max(10,distance*.26);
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
   const b=(this.batchesByShape.get(t.shape)??this.batchesByShape.get('upright')!)[lod];
   const pass=b.eyePass;
   if(b.wood.count+(pass?.hidden??0)>=b.wood.instanceMatrix.count)continue;
   if(camera&&pass&&outsideView(this.nearFrustum!,t))pass.deferred[pass.hidden++]=t;
   else this.writeTree(b,t);
  }
  this.distanceIds=nextDistanceIds;
  this.distanceLayers?.forEach(layer=>layer.end());
  this.group.userData.sourceDistantBroadleafTrunks=this.distanceLayers?.reduce((count,layer)=>count+layer.mesh.count,0)??0;
  if(this.distanceLayers)this.group.userData.sourceDistantProfiles=Object.fromEntries(
    this.distanceLayers.map(layer=>[layer.profileId,layer.mesh.count]));
  this.crown?.end();
  this.imported.end();this.mediumImported.end();this.plane?.end();this.mediumIds=nextMediumIds;
  this.group.userData.importedTrunks=originalIds.size;
  this.group.userData.planeProfileTrunks=planeTrunks;
  this.group.userData.mediumImportedTrunks=nextMediumIds.size;
   this.group.userData.bridgedCloseTrunks=bridged;
  this.group.userData.importedRadius=broadleafRange;
  this.group.userData.visibleTrunks=trees.length-culled;this.group.userData.frustumCulledTrunks=culled;this.group.userData.radius=treeRadius;
  for(const batch of this.batches){
   const {wood,leaves,eyePass}=batch;
   if(eyePass){
    for(let i=0;i<eyePass.hidden;i++)this.writeTree(batch,eyePass.deferred[i]);
    eyePass.total=wood.count;
   }
   updateActiveTreeInstances(wood);updateActiveTreeInstances(leaves);
  }
 }
 private writeTree(b:Batch,t:Tree){
   this.dummy.position.set(t.x,t.y??.12,t.z);this.dummy.scale.set(t.crown,t.height,t.crown);this.dummy.rotation.set(0,t.seed*2.399,0);this.dummy.updateMatrix();
   b.wood.setMatrixAt(b.wood.count++,this.dummy.matrix);b.leaves.setMatrixAt(b.leaves.count,this.dummy.matrix);
   // The painted sprays already carry their own shade. Avoid applying the
   // darker, plain-geometry tint a second time at the 3D/card transition.
   const lightness=this.crown&&b.lod<2?.84:.62;
   this.color.setHSL(.235+(t.seed%5)*.008,.2+(t.seed%4)*.02,lightness+(t.seed%6)*.025);
   if(t.tint)this.color.multiply(t.tint);
   b.leaves.setColorAt(b.leaves.count++,this.color);
 }
 retire(){this.dead=true;}
 dispose(){if(this.disposed)return;this.disposed=true;this.dead=true;this.distanceLayers?.forEach(layer=>layer.dispose());this.imported.dispose();this.mediumImported.dispose();this.plane?.dispose();this.mediumIds.clear();this.group.removeFromParent();this.batches.forEach(b=>{b.wood.dispose();b.leaves.dispose();b.wood.geometry.dispose();b.leaves.geometry.dispose();});this.barkNormal?.dispose();this.bark.dispose();this.materials.forEach(m=>m.dispose());if(this.crown)this.crown.dispose();else this.texture.dispose();this.group.clear();}
}

// Four tapered sections share each ring. The bottom is slightly flared,
// and the upper trunk bends into the crown instead of two capped tubes
// crossing at a sharp angle. Keep one continuous UV along the bark.
function treeWood(height:number,centres:number[][],detail:boolean){
 const sides=detail?7:5;
 const trunk=new T.CylinderGeometry(1,1,1,sides,4,true);
 const p=trunk.getAttribute('position'),uv=trunk.getAttribute('uv');
 const rings=[
  [.065,height,.015,.004],[.036,height*.75,-.01,.022],
  [.018,height*.53,-.025,.03],[.004,.11,-.006,.038],[0,0,0,.055]
 ];
 for(let i=0;i<p.count;i++){
  const [x,y,z,r]=rings[Math.floor(i/(sides+1))];
  const radius=r*(1+.13*Math.cos(3*uv.getX(i)*Math.PI*2));
  p.setXYZ(i,x+radius*p.getX(i),y,z+radius*p.getZ(i));
  // Three full wraps fit the trunk circumference. Keep the UV seam at
  // integer multiples so the finer grain still closes at the back.
  uv.setXY(i,uv.getX(i)*3,y*8);
 }
 trunk.computeVertexNormals();
 // Average duplicate seam normals without welding the UV seam.
 const n=trunk.getAttribute('normal'),sum=new T.Vector3(),end=new T.Vector3();
 for(let a=0;a<p.count;a+=sides+1){
  const b=a+sides;
  sum.fromBufferAttribute(n,a).add(end.fromBufferAttribute(n,b)).normalize();
  for(const j of [a,b])n.setXYZ(j,sum.x,sum.y,sum.z);
 }
 const pieces=[trunk];
 for(let i=0;i<centres.length;i++){
  const [x,y,z]=centres[i];
  // Vary branch origins along the same centreline as the trunk. Keep
  // the first ring inside the trunk and the second bend inside the crown.
  const level=Math.min(.72,y*.77/height)*(.79+.21*hash(i+2));
  const k=level<.53?3:2,low=rings[k],high=rings[k-1];
  const t=(level*height-low[1])/(high[1]-low[1]);
  const start=new T.Vector3(low[0]+(high[0]-low[0])*t,level*height,low[2]+(high[2]-low[2])*t);
  const tip=new T.Vector3(x*.92,y,z*.92),dir=tip.clone().sub(start);
  // Two open spans use the former cap triangles for the elbow.
  const limb=new T.CylinderGeometry(.002,.012,dir.length(),sides,2,true);
  limb.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),dir.clone().normalize()));
  const mid=start.lerp(tip,.5);
  limb.translate(mid.x,mid.y,mid.z);
  const q=limb.getAttribute('position');
  for(let j=sides+1;j<2*(sides+1);j++)q.setXYZ(j,q.getX(j)+dir.x*.11,q.getY(j)-dir.y*.11,q.getZ(j)+dir.z*.11);
  const barkUV=limb.getAttribute('uv'),repeats=dir.length()*8;
  for(let j=0;j<barkUV.count;j++)barkUV.setY(j,barkUV.getY(j)*repeats);
  limb.computeVertexNormals();
  pieces.push(limb);
 }
 const wood=mergeGeometries(pieces)!;
 for(const piece of pieces)piece.dispose();
 return wood;
}

// Small, repeatable grain for the generated wood and plane glTF. Shared by all four
// species and their detail levels, mipmapped to avoid grain shimmer in motion.
function barkGrain(){
 const width=64,height=128,bytes=new Uint8Array(width*height*4);
 const measured=decodeTreeBarkScan();
 // Elongated, peeling plates with broken narrow seams. Each octave wraps
 // both ways so the texture meets at the trunk UV seam and up the limbs.
 const seed=Float32Array.from({length:256},(_,i)=>hash(i));
 const smooth=(f:number)=>f*f*(3-2*f);
 function noise(u:number,v:number,n:number,verticalDiv=2){
  const rows=n/verticalDiv,x=u*n,y=v*rows,i=Math.floor(x),j=Math.floor(y);
  const x0=i&(n-1),x1=(i+1)&(n-1),y0=(j&(rows-1))*43,y1=((j+1)&(rows-1))*43;
  const fx=smooth(x-i),fy=smooth(y-j);
  return (1-fy)*((1-fx)*seed[(x0+y0)&255]+fx*seed[(x1+y0)&255])
    +fy*((1-fx)*seed[(x0+y1)&255]+fx*seed[(x1+y1)&255]);
 }
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  const u=x/width,v=y/height;
  const plate=noise(u,v,8),chip=noise(u,v,16),grain=noise(u,v,32);
  // Subtle, broken longitudinal fibres are warped by the underlying plates.
  // Every octave retains integer repeat periods in both UV axes.
  const warp=u+.065*(noise(u,v,8)-.5);
  const fibre=noise(warp,v,32,8),longGrain=noise(warp,v,16,8);
  const edge=plate*.63+chip*.27+grain*.1-.49;
  const crack=Math.max(0,1-16*Math.abs(edge));
  const rim=Math.max(0,1-15*Math.abs(edge-.08));
  const fissure=Math.pow(Math.max(0,1-13*Math.abs(fibre-.45)),2);
  // Relative measured bark grain adds real irregularity without replacing
  // the shared generic tree hue, plate pattern or repeat scale.
  const photo=(measured[3*(y*width+x)]-128)/127;
  const shade=T.MathUtils.clamp(.665+.20*plate+.11*grain+.105*rim-.23*crack
    +.14*(longGrain-.5)-.21*fissure+.040*(hash(y*width+x)-.5)+.25*photo,.2,1);
  const i=4*(y*width+x);
  bytes[i]=Math.round(255*shade);bytes[i+1]=Math.round((225+28*chip)*shade);
  bytes[i+2]=Math.round((192+46*chip)*shade);bytes[i+3]=255;
 }
 const texture=new T.DataTexture(bytes,width,height);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return texture;
}

/** Tile-consistent tangent relief from the already authored bark grain.
 * One small shared linear texture; positive Z keeps every normal in its
 * outward hemisphere. No position, UV, colour or instance changes. */
function barkSurfaceNormal(source:T.DataTexture){
 const {data,width,height}=source.image;
 if(!data)return;
 const texels=new Uint8Array(width*height*4);
 const measured=decodeTreeBarkScan();
 const red=(x:number,y:number)=>data[4*(((y+height)%height)*width+(x+width)%width)]/255;
 for(let y=0;y<height;y++)for(let x=0;x<width;x++){
  // The bark's longitudinal ridges are more pronounced across than along
  // the fibre. Central differences explicitly include the wrapped seam.
  const dx=(red(x+1,y)-red(x-1,y))*2.1,dy=(red(x,y+1)-red(x,y-1))*1.35;
  const inv=1/Math.hypot(dx,dy,1),i=4*(y*width+x);
  // Blend the correctly oriented, feathered OpenGL source tangent XY into
  // the existing normal height response; normalize to the same +Z hemisphere.
  const j=3*(y*width+x);
  const nx=(measured[j+1]-128)/127,ny=(measured[j+2]-128)/127;
  const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));
  const mx=-dx*inv*.58+nx*.42,my=-dy*inv*.58+ny*.42,mz=inv*.58+nz*.42;
  const norm=1/Math.hypot(mx,my,mz);
  texels[i]=Math.round(127.5*(1+mx*norm));
  texels[i+1]=Math.round(127.5*(1+my*norm));
  texels[i+2]=Math.round(127.5*(1+mz*norm));texels[i+3]=255;
 }
 const texture=new T.DataTexture(texels,width,height);
 texture.wrapS=texture.wrapT=T.RepeatWrapping;
 texture.colorSpace=T.NoColorSpace;
 texture.generateMipmaps=true;texture.minFilter=T.LinearMipmapLinearFilter;
 texture.magFilter=T.LinearFilter;texture.needsUpdate=true;
 return texture;
}

function treeGeometry(shape:string,detail:boolean,leafSprays:boolean){
 const leaves:T.BufferGeometry[]=[];
 const umbrella=shape==='umbrella',column=shape==='column',garden=shape==='garden';
 const trunkTop=umbrella?.77:column?.8:garden?.49:.64;
 const clusters=umbrella?12:column?14:garden?13:17;
 const centres:number[][]=[];
 for(let i=0;i<clusters;i++){
  const a=i*2.399,spread=column?.17:umbrella?.34:.24;
  const radial=spread*(.55+hash(i+20)*.6),x=Math.cos(a)*radial,z=Math.sin(a)*radial;
  const y=umbrella?.81+hash(i+31)*.1:column?.35+i/clusters*.57:garden?.46+hash(i+31)*.4:.43+i/clusters*.49;
  centres.push([x,y,z]);
  const rx=column?.19:umbrella?.22:.23,ry=umbrella?.09:column?.11:.18;
  if(detail){
   for(let j=0;j<18;j++){
    const theta=hash(i*81+j*3)*Math.PI*2,sy=hash(i*57+j*7)*2-1,sr=Math.sqrt(1-sy*sy),rr=.45+hash(i*45+j)*.55;
    const g=new T.PlaneGeometry(rx*.77,ry*.8);g.rotateX(hash(i*23+j)*Math.PI);g.rotateY(theta);g.rotateZ(hash(j*19+i)*Math.PI);
    g.translate(x+Math.cos(theta)*rx*rr*sr,y+sy*ry*rr,z+Math.sin(theta)*rx*rr*sr);leaves.push(g);
   }
  }else if(leafSprays){
   // Mid-range and battery crowns use three angled sprays instead of
   // opaque polyhedra. Six triangles per cluster, down from twenty.
   for(let j=0;j<3;j++){
    const g=new T.PlaneGeometry(rx*1.96,ry*1.9);
    g.rotateX(j*.55-.55);g.rotateY(a+j*Math.PI/3);
    g.translate(x,y,z);leaves.push(g);
   }
  }else{
   const g=new T.IcosahedronGeometry(1,0);g.scale(rx,ry,rx*.86);g.translate(x,y,z);leaves.push(g);
  }
 }
 const merge=(geos:T.BufferGeometry[])=>{const out=mergeGeometries(geos)!;geos.forEach(g=>g.dispose());return out;};
 const foliage=merge(leaves);
 if(leafSprays)foldLeafCards(foliage);
 return {wood:treeWood(trunkTop,centres,detail),leaves:foliage};
}
