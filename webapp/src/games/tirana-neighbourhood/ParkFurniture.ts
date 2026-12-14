import type {PublicSeat} from '../tirana-street-life/SeatedResidents';
import * as T from 'three';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import type {StreetDetailOptions} from '../tirana-street-detail/StreetDetailLayer';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {BENCHES} from './benchSites.mjs';
import {benchKit,BENCH_FINISHES,BENCH_WIDTH} from './BenchKits';

const sites=BENCHES.map(([id,x,z,yaw,width,style,pavement])=>({
  id,x,z,yaw,width:width/100,style,pavement:pavement/100
}));

/** Shared city benches. The original nearby cap and race clearance are
 * unchanged. Every selected seat can appear on the first visible frame. */
export class ParkFurniture {
  readonly seats:PublicSeat[]=[];
  readonly group=new T.Group();
  private near:ReturnType<typeof nearbyIndex<(typeof sites)[number]>>;
  private meshes=new Map<number,T.InstancedMesh>();
  private material=new T.MeshStandardMaterial({vertexColors:true,roughness:.77});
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
    let mesh=this.meshes.get(style);
    if(mesh)return mesh;
    mesh=new T.InstancedMesh(benchKit(style),this.material,48);
    mesh.name='Mapped bench · '+BENCH_FINISHES[style];
    mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(mesh);this.meshes.set(style,mesh);
    return mesh;
  }

  update(viewer:{x:number;z:number},battery:boolean){
    if(this.dead)return;
    const points=this.near(viewer,battery?110:200,battery?24:48);
    for(const mesh of this.meshes.values())mesh.count=0;
    this.seats.length=0;
    for(const p of points){
      const mesh=this.kit(p.style);
      this.pose.position.set(p.x,groundHeight(p.x,p.z)+p.pavement,p.z);
      if(p.width>=1.35){
        const top=p.style===2||p.style===3?.483:.478;
        this.seats.push({id:p.id,x:p.x,y:this.pose.position.y+top,z:p.z,yaw:p.yaw+Math.PI,shelter:false});
      }
      this.pose.rotation.set(0,p.yaw,0);
      this.pose.scale.set(p.width/BENCH_WIDTH,1,1);
      this.pose.updateMatrix();
      this.tone.setScalar(.86+(p.id%11)*.017);
      mesh.setColorAt(mesh.count,this.tone);
      mesh.setMatrixAt(mesh.count++,this.pose.matrix);
    }
    for(const mesh of this.meshes.values()){
      mesh.visible=mesh.count>0;mesh.castShadow=!battery;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;
      if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }

  dispose(){
    if(this.dead)return;
    this.dead=true;
    for(const mesh of this.meshes.values()){mesh.geometry.dispose();mesh.dispose();}
    this.material.dispose();
    this.meshes.clear();this.group.clear();this.group.removeFromParent();
  }
}
