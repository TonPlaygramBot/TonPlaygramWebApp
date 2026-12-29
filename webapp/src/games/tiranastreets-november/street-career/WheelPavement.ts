import {Quaternion,type Object3D} from 'three';
import {groundHeight} from '../../tirana-east/terrainCore.mjs';
import {topAt,type PavingSource} from '../../tirana-neighbourhood/raisedPaving';
import {vehicleSize} from '../shared/trafficSimulation.mjs';
import type {Car} from '../shared/engine.mjs';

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

  constructor(private paving:PavingSource){}
  reset(){this.key=undefined;this.pitch=this.roll=this.lift=0;}
  sample(car:Car,dt:number,calm=false){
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
  }
  apply(root:Object3D,heading:number){
    if(!this.lift&&!this.pitch&&!this.roll)return;
    this.root=root;this.orientation.copy(root.quaternion);this.baseY=root.position.y;
    root.position.y+=this.lift;
    // Tilt in the simulation frame. Imported fleets may have opposite local +Z.
    const half=Math.hypot(this.pitch,this.roll)/2;
    if(half>0){
      const c=Math.cos(heading),s=Math.sin(heading),sinc=Math.sin(half)/(2*half);
      root.quaternion.premultiply(tilt.set((c*this.pitch+s*this.roll)*sinc,0,
        (c*this.roll-s*this.pitch)*sinc,Math.cos(half)));
    }
  }
  restore(){
    if(!this.root)return;
    this.root.position.y=this.baseY;this.root.quaternion.copy(this.orientation);
    this.root=undefined;
  }
}
const tilt=new Quaternion();
