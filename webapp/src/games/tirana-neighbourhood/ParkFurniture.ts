import type {PublicSeat} from '../tirana-street-life/SeatedResidents';
import * as T from 'three';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {BENCHES} from './benchSites.mjs';
import {benchKit,BENCH_FINISHES,BENCH_WIDTH} from './BenchKits';

const sites=BENCHES.map(([id,x,z,yaw,width,style,pavement],order)=>({
  id,x,z,yaw,width:width/100,style,pavement:pavement/100,order
}));
type Bench=(typeof sites)[number];
type Batch={mesh:T.InstancedMesh;slots:(Bench|undefined)[];selected:Set<Bench>};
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
  private candidates:{bench:Bench;distance:number}[]=[];
  private material=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
  // Both painted metal kits already have their own instance batches. Give
  // their slats a satin reflection without polishing the timber or stone.
  private enamel=new T.MeshStandardMaterial({vertexColors:true,metalness:.12,roughness:.37});
  private dead=false;
  private pose=new T.Object3D();
  private tone=new T.Color();

  constructor(options:StreetDetailOptions={}){
    this.group.name='Tirana:OSM-park-benches';
    const blocked=options.track?ribbonExclusion(options.track):null;
    const eligible=blocked?sites.filter(p=>!blocked(p.x,p.z,1.1)):sites;
    this.near=nearbyIndex(eligible);
    this.group.userData={sites:eligible.length,source:'OpenStreetMap contributors',orientation:'Fitted to rows and adjacent paths'};
  }

  private kit(style:number){
    const existing=this.batches.get(style);
    if(existing)return existing;
    const finish=BENCH_FINISHES[style];
    const metal=finish==='metal'||finish==='metal-flat';
    const mesh=new T.InstancedMesh(benchKit(style),metal?this.enamel:this.material,48);
    mesh.name='Mapped bench · '+finish;
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    const batch:Batch={mesh,slots:[],selected:new Set()};
    this.group.add(mesh);this.batches.set(style,batch);
    return batch;
  }

  private draw({mesh,slots,selected}:Batch,battery:boolean){
    // Keep existing benches in place even when their distance ranks swap.
    const count=selected.size;
    mesh.count=count;mesh.visible=count>0;mesh.castShadow=!battery;
    slots.length=count;
    for(let i=0;i<count;i++){
      const bench=slots[i];
      if(bench&&!selected.delete(bench))slots[i]=undefined;
    }
    let first=count,slot=0;
    for(const p of selected){
      while(slots[slot])slot++;
      slots[slot]=p;
      first=Math.min(first,slot);
      this.pose.position.set(p.x,groundHeight(p.x,p.z)+p.pavement,p.z);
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
  }

  update(viewer:{x:number;z:number},battery:boolean){
    const {x,z}=viewer;
    if(this.dead||(this.lastBattery===battery&&this.lastX===x&&this.lastZ===z))return;
    const radius=battery?110:200,limit=battery?24:48;
    // Cache the entire padded circle. Until the viewer leaves the margin
    // every bench in range is here, including ones beyond the previous cap.
    const refresh=this.lastBattery!==battery||Math.hypot(x-this.originX,z-this.originZ)>=padding;
    if(refresh){
      this.originX=x;this.originZ=z;
      this.candidates=this.near(viewer,radius+padding,sites.length).map(bench=>({bench,distance:0}));
    }
    this.lastX=x;this.lastZ=z;this.lastBattery=battery;
    for(const row of this.candidates)row.distance=Math.hypot(row.bench.x-x,row.bench.z-z);
    // The spatial query already sorted a freshly loaded circle.
    if(!refresh)this.candidates.sort((a,b)=>a.distance-b.distance||a.bench.order-b.bench.order);
    // Residents need the exact nearest-first order, independent of GPU slots.
    let seat=0;
    for(let i=0;i<limit&&i<this.candidates.length;i++){
      const {bench:p,distance}=this.candidates[i];
      if(distance>=radius)break;
      this.kit(p.style).selected.add(p);
      if(p.width<1.35)continue;
      if(this.seats[seat]?.id!==p.id){
        const top=p.style===2||p.style===3?.483:.478;
        this.seats[seat]={id:p.id,x:p.x,y:groundHeight(p.x,p.z)+p.pavement+top,z:p.z,yaw:p.yaw+Math.PI,shelter:false};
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
    this.material.dispose();this.enamel.dispose();
    this.candidates.length=0;this.seats.length=0;
    this.batches.clear();this.group.clear();this.group.removeFromParent();
  }
}
