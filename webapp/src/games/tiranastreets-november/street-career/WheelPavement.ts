import {Quaternion,Vector3,type Object3D} from 'three';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {topAt,type PavingSource} from '../../tirana-neighbourhood/raisedPaving';
import {vehicleSize} from '../shared/trafficSimulation.mjs';
import {bodyImpulse} from './CrashSimulation.mjs';
import type {Car} from '../shared/engine.mjs';

type Hub={pivot:Object3D;rest:Vector3;world:Vector3};

// Four samples on the already streamed walks. Contact on a dropped crossing
// follows its actual ramp. A paint or normal map cannot trigger the suspension.
export class WheelPavement {
  lift=0; pitch=0; roll=0;
  private key?:string;
  private x=0; private z=0; private yaw=0;
  private supports=[0,0,0,0];
  private speeds=[0,0,0,0];
  private targets=[0,0,0,0];
  private root?:Object3D;
  private baseY=0;
  private orientation=new Quaternion();
  private wheelRigs=new WeakMap<Object3D,Hub[]>();
  private hubs?:Hub[];

  constructor(private paving:PavingSource){}
  reset(){this.key=undefined;this.pitch=this.roll=this.lift=0;}
  sample(car:Car,dt:number,calm=false,elapsed=0){
    if(!(dt>0))return;
    const {width,length}=vehicleSize(car);
    if(width<1.1){this.reset();return;}
    const spacing=width*.39, axle=length*.32;
    const c=Math.cos(car.heading),s=Math.sin(car.heading);
    const moved=(car.x-this.x)**2+(car.z-this.z)**2;
    const cut=car.id!==this.key||moved>16||dt>.15;
    if(cut||moved>.0009||Math.abs(car.heading-this.yaw)>.006){
      this.x=car.x;this.z=car.z;this.yaw=car.heading;this.key=car.id;
      for(let i=0;i<4;i++){
        const u=i%2?spacing:-spacing,v=i<2?-axle:axle;
        const x=car.x+c*u+s*v,z=car.z-s*u+c*v;
        const walk=this.paving.raisedPavingAt(x,z);
        this.targets[i]=walk?Math.max(0,Math.min(.16,topAt(walk,x,z)-groundHeight(x,z)-.03)):0;
      }
    }
    // Exact damped spring step. Heavy cabins settle more slowly.
    const rate=length>6?11:16,frequency=rate*1.36;
    const decay=Math.exp(-rate*dt),cos=Math.cos(frequency*dt),sin=Math.sin(frequency*dt);
    for(let i=0;i<4;i++){
      const x=this.supports[i]-this.targets[i],v=this.speeds[i];
      if(cut||calm||Math.abs(x)+Math.abs(v)<.0002){
        this.supports[i]=this.targets[i];this.speeds[i]=0;continue;
      }
      this.supports[i]=this.targets[i]+decay*(x*cos+(v+rate*x)*sin/frequency);
      this.speeds[i]=decay*(v*cos-(rate*v+(rate**2+frequency**2)*x)*sin/frequency);
    }
    const [fl,fr,rl,rr]=this.supports;
    this.lift=Math.max(0,(fl+fr+rl+rr)/4);
    this.pitch=(fl+fr-rl-rr)/(4*axle);
    this.roll=(fr+rr-fl-rl)/(4*spacing);
    // The body loads the struck end or side first. Use the actual change
    // in speed (not panel damage), so a yielding sign barely rocks the car.
    // Sample on the simulation clock: pauses freeze the response.
    const kick=!calm&&bodyImpulse(car);
    if(kick){
      const age=elapsed-kick.at;
      if(age>0&&age<.7){
        const travel=Math.min(.078,kick.delta*.005)*1.55*Math.exp(-7.5*age)*Math.sin(23*age);
        this.pitch-=travel*kick.back/axle;
        this.roll+=travel*kick.right/spacing;
      }
    }
  }
  apply(root:Object3D,heading:number){
    if(!this.lift&&!this.pitch&&!this.roll)return;
    this.root=root;this.orientation.copy(root.quaternion);this.baseY=root.position.y;
    // Tilt the sprung body, while the authored road-wheel hubs stay at
    // their individual support heights. Reuse rollingWheels' pivots only.
    let hubs=this.wheelRigs.get(root);
    if(!hubs){
      const rig:Hub[]=[];
      root.traverse(pivot=>{
        if(pivot!==root&&pivot.userData.rollingWheel)
          rig.push({pivot,rest:new Vector3(),world:new Vector3()});
      });
      hubs=rig.length===4?rig:[];
      this.wheelRigs.set(root,hubs);
    }
    this.hubs=hubs;
    const c=Math.cos(heading),s=Math.sin(heading);
    if(hubs.length){
      root.getWorldPosition(center);
      for(const {pivot,rest,world} of hubs){
        rest.copy(pivot.position);
        pivot.getWorldPosition(world);
        const dx=world.x-center.x,dz=world.z-center.z;
        const right=dx*c-dz*s>0,rear=dx*s+dz*c>0;
        world.y+=this.targets[(rear?2:0)+(right?1:0)];
      }
    }
    root.position.y+=this.lift;
    // Tilt in the simulation frame. Imported fleets may have opposite local +Z.
    const half=Math.hypot(this.pitch,this.roll)/2;
    if(half>0){
      const sinc=Math.sin(half)/(2*half);
      root.quaternion.premultiply(tilt.set((c*this.pitch+s*this.roll)*sinc,0,
        (c*this.roll-s*this.pitch)*sinc,Math.cos(half)));
    }
    for(const {pivot,world} of hubs){
      if(pivot.parent)pivot.position.copy(pivot.parent.worldToLocal(world));
    }
  }
  restore(){
    if(!this.root)return;
    this.root.position.y=this.baseY;this.root.quaternion.copy(this.orientation);
    if(this.hubs)for(const {pivot,rest} of this.hubs)pivot.position.copy(rest);
    this.hubs=undefined;
    this.root=undefined;
  }
}
const tilt=new Quaternion(),center=new Vector3();
