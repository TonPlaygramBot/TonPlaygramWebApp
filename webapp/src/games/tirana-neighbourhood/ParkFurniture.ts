import type {PublicSeat} from '../tirana-street-life/SeatedResidents';
import * as T from 'three';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import type {PavingSource} from './raisedPaving';
import {BenchSupport} from './BenchSupport';
import {BENCH_SCAN_URL,benchDepth,benchSurface} from './BenchSurface';
import {BENCHES} from './benchSites.mjs';
import {benchKit,BENCH_FINISHES,BENCH_WIDTH} from './BenchKits';

const sites=BENCHES.map(([id,x,z,yaw,width,style,pavement],order)=>({
  id,x,z,yaw,width:width/100,style,pavement:pavement/100,order
}));
type Bench=(typeof sites)[number];
type Batch={mesh:T.InstancedMesh;slots:(Bench|undefined)[];selected:Map<Bench,BenchSupport>;drops:T.InstancedBufferAttribute};
const padding=16;

function queueUpload(attribute:T.InstancedBufferAttribute,first:number,end:number){
  // Three uploads the whole array at creation without clearing its ranges.
  if(attribute.version===0)attribute.onUpload(()=>attribute.clearUpdateRanges());
  // Include any writes since the last render, even across visibility changes.
  let start=first*attribute.itemSize,stop=end*attribute.itemSize;
  for(const range of attribute.updateRanges){
    start=Math.min(start,range.start);
    stop=Math.max(stop,range.start+range.count);
  }
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(start,stop-start);
  attribute.needsUpdate=true;
}

/** Shared city benches. The original nearby cap and race clearance are
 * unchanged. Every selected seat can appear on the first visible frame. */
export class ParkFurniture {
  readonly seats:PublicSeat[]=[];
  readonly group=new T.Group();
  private near:ReturnType<typeof nearbyIndex<Bench>>;
  private batches=new Map<number,Batch>();
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastBattery?:boolean;
  private originX=Infinity;
  private originZ=Infinity;
  private candidates:{bench:Bench;distance:number;support?:BenchSupport}[]=[];
  private material=benchSurface();
  private scannedMaterial?:T.MeshStandardMaterial;
  private scanTexture?:T.Texture;
  private scanAttempted=false;
  private depth=benchDepth();
  private paving?:PavingSource;
  private dead=false;
  private pose=new T.Object3D();
  private tone=new T.Color();

  constructor(options:StreetDetailOptions & {paving?:PavingSource}={}){
    this.paving=options.paving;
    this.group.name='Tirana:OSM-park-benches';
    const blocked=options.track?ribbonExclusion(options.track):null;
    const eligible=blocked?sites.filter(p=>!blocked(p.x,p.z,1.1)):sites;
    this.near=nearbyIndex(eligible);
    this.group.userData={sites:eligible.length,source:'OpenStreetMap contributors',orientation:'Fitted to rows and adjacent paths'};
  }

  private displayMaterial(style:number,battery:boolean){
    // Stone remains exactly procedural; only existing timber/metal seats
    // receive the source scans, and battery mode keeps the original shader.
    return !battery&&(style<2||style>=4)&&this.scannedMaterial
      ? this.scannedMaterial : this.material;
  }

  private refreshMaterials(battery:boolean){
    for(const [style,{mesh}] of this.batches)mesh.material=this.displayMaterial(style,battery);
  }

  private maybeScan(){
    if(this.scanAttempted||this.dead||typeof Image==='undefined')return;
    this.scanAttempted=true;
    void new T.TextureLoader().loadAsync(BENCH_SCAN_URL).then(texture=>{
      if(this.dead){texture.dispose();return;}
      texture.colorSpace=T.NoColorSpace;
      texture.wrapS=texture.wrapT=T.RepeatWrapping;
      texture.minFilter=T.LinearMipmapLinearFilter;
      texture.magFilter=T.LinearFilter;
      texture.anisotropy=2;
      texture.needsUpdate=true;
      this.scanTexture=texture;
      this.scannedMaterial=benchSurface(texture);
      this.refreshMaterials(!!this.lastBattery);
    }).catch(()=>{/* Retain original procedural mats on offline/error. */});
  }

  private kit(style:number){
    const existing=this.batches.get(style);
    if(existing)return existing;
    const mesh=new T.InstancedMesh(benchKit(style),this.displayMaterial(style,!!this.lastBattery),48);
    mesh.name='Mapped bench · '+BENCH_FINISHES[style];
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const drops=new T.InstancedBufferAttribute(new Float32Array(mesh.instanceMatrix.count*4),4);
    drops.setUsage(T.DynamicDrawUsage);
    mesh.geometry.setAttribute('benchDrop',drops);
    mesh.customDepthMaterial=this.depth;
    const batch:Batch={mesh,slots:[],selected:new Map(),drops};
    this.group.add(mesh);this.batches.set(style,batch);
    return batch;
  }

  private draw({mesh,slots,selected,drops}:Batch,battery:boolean){
    // Keep existing benches in place even when their distance ranks swap.
    const count=selected.size;
    mesh.count=count;mesh.visible=count>0;mesh.castShadow=!battery;
    slots.length=count;
    for(let i=0;i<count;i++){
      const bench=slots[i];
      if(!bench)continue;
      const fit=selected.get(bench);
      if(fit&&mesh.instanceMatrix.array[16*i+13]===Math.fround(fit.base)
        &&drops.getX(i)===fit.drop[0]&&drops.getY(i)===fit.drop[1]
        &&drops.getZ(i)===fit.drop[2]&&drops.getW(i)===fit.drop[3]){
        selected.delete(bench);
      }else slots[i]=undefined;
    }
    let first=count,slot=0;
    for(const [p,fit] of selected){
      while(slots[slot])slot++;
      slots[slot]=p;
      first=Math.min(first,slot);
      this.pose.position.set(p.x,fit.base,p.z);
      drops.set(fit.drop,4*slot);
      this.pose.rotation.set(0,p.yaw,0);
      this.pose.scale.set(p.width/BENCH_WIDTH,1,1);
      this.pose.updateMatrix();
      this.tone.setScalar(.86+(p.id%11)*.017);
      mesh.setColorAt(slot,this.tone);
      mesh.setMatrixAt(slot++,this.pose.matrix);
    }
    selected.clear();
    if(first===count)return;
    queueUpload(mesh.instanceMatrix,first,slot);
    queueUpload(mesh.instanceColor!,first,slot);
    queueUpload(drops,first,slot);
  }

  update(viewer:{x:number;z:number},battery:boolean){
    const {x,z}=viewer;
    const stationary=this.lastBattery===battery&&this.lastX===x&&this.lastZ===z;
    // A pavement cell may stream in while the camera stands still.
    if(this.dead||(stationary&&!this.paving))return;
    const radius=battery?110:200,limit=battery?24:48;
    // Cache the entire padded circle. Until the viewer leaves the margin
    // every bench in range is here, including ones beyond the previous cap.
    const refresh=this.lastBattery!==battery||Math.hypot(x-this.originX,z-this.originZ)>=padding;
    if(refresh){
      this.originX=x;this.originZ=z;
      this.candidates=this.near(viewer,radius+padding,sites.length).map(bench=>({bench,distance:0}));
    }
    const batteryChanged=this.lastBattery!==battery;
    this.lastX=x;this.lastZ=z;this.lastBattery=battery;
    if(batteryChanged)this.refreshMaterials(battery);
    if(!stationary)for(const row of this.candidates)row.distance=Math.hypot(row.bench.x-x,row.bench.z-z);
    // The spatial query already sorted a freshly loaded circle.
    if(!refresh&&!stationary)this.candidates.sort((a,b)=>a.distance-b.distance||a.bench.order-b.bench.order);
    // Residents need the exact nearest-first order, independent of GPU slots.
    let seat=0;
    for(let i=0;i<limit&&i<this.candidates.length;i++){
      const {bench:p,distance}=this.candidates[i];
      if(distance>=radius)break;
      if(!battery&&distance<16&&(p.style<2||p.style>=4))this.maybeScan();
      const fit=this.candidates[i].support??=new BenchSupport(p);
      fit.sample(this.paving);
      this.kit(p.style).selected.set(p,fit);
      if(p.width<1.35)continue;
      const y=fit.base+(p.style===2||p.style===3 ? .483 : .478);
      if(this.seats[seat]?.id!==p.id||this.seats[seat].y!==y){
        this.seats[seat]={id:p.id,x:p.x,y,z:p.z,yaw:p.yaw+Math.PI,shelter:false};
      }
      seat++;
    }
    this.seats.length=seat;
    for(const batch of this.batches.values())this.draw(batch,battery);
  }

  dispose(){
    if(this.dead)return;
    this.dead=true;
    for(const {mesh} of this.batches.values()){mesh.geometry.dispose();mesh.dispose();}
    this.material.dispose();this.depth.dispose();
    this.scannedMaterial?.dispose();this.scanTexture?.dispose();
    this.scannedMaterial=undefined;this.scanTexture=undefined;
    this.candidates.length=0;this.seats.length=0;
    this.batches.clear();this.group.clear();this.group.removeFromParent();
  }
}
