import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {buildFacadeGltf} from './facadeAssets.mjs';
import {signSVG} from './advertArt.mjs';
import {facadeSites,createSiteIndex} from './facadeCore.mjs';
type Site={id:string;x:number;z:number;yaw:number;width:number;height:number;variant:number};
type Batch={meshes:T.InstancedMesh[];variant:number;sites:Site[]};
function release(root:T.Object3D){const gs=new Set<T.BufferGeometry>(),ms=new Set<T.Material>(),ts=new Set<T.Texture>();root.traverse(o=>{if(o instanceof T.Mesh){gs.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material]){ms.add(m);for(const v of Object.values(m))if(v instanceof T.Texture)ts.add(v);}}});gs.forEach(g=>g.dispose());ms.forEach(m=>m.dispose());ts.forEach(t=>t.dispose());root.clear();}
/** Shared by Tirana Streets and Racing Royal. Exact stored footprint placement;
 * authored visuals, no edits to WORLD or collision. Hard-bounded, streamed slots. */
export class ShopfrontDetails{
 readonly group=new T.Group();readonly errors:string[];readonly ready:Promise<void>;
 private retired=false;private disposed=false;private batches:Batch[]=[];private last=-Infinity;
 private lastX=NaN;private lastZ=NaN;private lastBattery=false;
 private select:(p:{x:number;z:number},radius:number,limit:number)=>Site[];
 private textures=new Set<T.Texture>();private dummy=new T.Object3D();
 constructor(world:any,excluded:Set<string>=new Set(),errorSink:string[]=[]){
  this.errors=errorSink;
  this.group.name='Tirana:original-2K-glTF-shopfronts';
  this.group.userData={accuracy:'Existing source footprints; fictional shops and decorative facade details',textureResolution:2048,maxNearbyFacades:48};
  this.select=createSiteIndex(facadeSites(world,excluded));
  this.ready=Promise.all([0,1,2,3].map(async variant=>{
   const root=await new Promise<T.Group>((resolve,reject)=>new GLTFLoader().parse(JSON.stringify(buildFacadeGltf(variant)),'',g=>resolve(g.scene),reject));
   if(this.retired){release(root);return;}
   const url=`data:image/svg+xml;charset=utf-8,${encodeURIComponent(signSVG(variant))}`;
   const texture=new T.TextureLoader().load(url,loaded=>{if(this.retired){loaded.dispose();return;}loaded.colorSpace=T.SRGBColorSpace;loaded.flipY=false;loaded.anisotropy=1;loaded.needsUpdate=true;},undefined,e=>{if(!this.retired)this.errors.push(`Advert ${variant}: ${String(e)}`);});
   texture.colorSpace=T.SRGBColorSpace;texture.flipY=false;this.textures.add(texture);
   root.updateMatrixWorld(true);
   const batch:Batch={variant,meshes:[],sites:[]};
   root.traverse(o=>{if(!(o instanceof T.Mesh))return;for(const m of Array.isArray(o.material)?o.material:[o.material])if(m instanceof T.MeshStandardMaterial&&m.name==='advert'){m.map=texture;m.needsUpdate=true;}
    const mesh=new T.InstancedMesh(o.geometry,o.material,48);mesh.count=0;mesh.visible=false;mesh.name=`Facade:${variant}:${o.name}`;mesh.receiveShadow=true;mesh.castShadow=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);this.group.add(mesh);batch.meshes.push(mesh);
   });root.clear();
   this.batches.push(batch);
   this.lastX=NaN; // A stationary viewer still needs the newly decoded kit.
  }).map(p=>p.catch(e=>{if(!this.retired)this.errors.push(`Facade glTF: ${String(e)}`);}))).then(()=>{});
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  if(this.retired||!viewer||!Number.isFinite(seconds)||seconds-this.last<.25&&seconds>=this.last)return;this.last=seconds;
  if(this.lastX===viewer.x&&this.lastZ===viewer.z&&this.lastBattery===battery)return;
  this.lastX=viewer.x;this.lastZ=viewer.z;this.lastBattery=battery;
  const selected=this.select(viewer,battery?135:240,battery?16:48);
  for(const {variant,sites,meshes} of this.batches){
   // The index returns immutable sites in draw order. A camera move that
   // preserves a variant's selection needs no bounds or buffer refresh.
   let count=0,changed=false;
   for(const site of selected){
    if(site.variant!==variant)continue;
    if(sites[count]!==site){sites[count]=site;changed=true;}
    count++;
   }
   if(!changed&&count===sites.length)continue;
   sites.length=count;
   // A kit's frame, sign, trim and AC meshes use the same transforms.
   for(let i=0;i<count;i++){
    const s=sites[i];
    this.dummy.position.set(s.x,.08,s.z);
    this.dummy.rotation.set(0,s.yaw,0);
    this.dummy.scale.set(Math.min(1,s.width/5.5),1,1);
    this.dummy.updateMatrix();
    for(const mesh of meshes)mesh.setMatrixAt(i,this.dummy.matrix);
   }
   for(const mesh of meshes){
    mesh.count=count;
    mesh.visible=count>0;
    if(!count)continue;
    const matrices=mesh.instanceMatrix;
    matrices.clearUpdateRanges();
    matrices.addUpdateRange(0,count*matrices.itemSize);
    matrices.needsUpdate=true;
    mesh.computeBoundingSphere();
   }
  }
 }
 /** Called BEFORE an owning renderer disposes its scene traversal. */
 retire(){this.retired=true;this.textures.forEach(t=>t.dispose());this.textures.clear();}
 dispose(){if(this.disposed)return;this.disposed=true;this.retire();for(const batch of this.batches)for(const mesh of batch.meshes)mesh.dispose();release(this.group);this.group.removeFromParent();this.batches=[];}
}
