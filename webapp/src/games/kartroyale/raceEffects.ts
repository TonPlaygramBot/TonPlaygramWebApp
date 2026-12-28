import type {RaceHeadlights} from './RaceHeadlights';
import * as T from 'three';
import type { ContactMap } from './raceWetContact.mjs';
import { TyreSmoke } from './tyreSmoke';
import type { Racer } from './simulation.mjs';
const MAX = 192;
/** Contact haze and one bounded GPU batch for short impact fragments. */
export class RaceEffects {
  readonly group = new T.Group();
  private smoke: TyreSmoke;
  private sparks = new T.InstancedMesh(new T.SphereGeometry(1,5,4), new T.MeshBasicMaterial({toneMapped:false}), MAX);
  private transform = new T.Object3D();
  private readonly direction=new T.Vector3();
  private readonly axis=new T.Vector3(0,1,0);
  private readonly ember=new T.Color();
  private materialColors = {tree:new T.Color('#94704b'),wood:new T.Color('#b89160'),concrete:new T.Color('#c8c8bd'),metal:new T.Color('#ffd985'),water:new T.Color('#b5bec0'),kart:new T.Color('#ffbe43')};
  private impacts = new Map<string,{x:number;y:number;z:number;nx:number;nz:number;strength:number;age:number;material:keyof RaceEffects['materialColors']}>();
  constructor(_camera: T.PerspectiveCamera, private readonly reducedMotion = false, lamps?:RaceHeadlights) {
    this.smoke = new TyreSmoke(reducedMotion, lamps);
    this.sparks.count=0;this.sparks.visible=false;this.sparks.frustumCulled=false;this.sparks.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.group.add(this.smoke.mesh,this.sparks);
  }
  crash(racer:Racer){
    const nx=racer.impactNx,nz=racer.impactNz;
    const forward=Math.sin(racer.yaw)*nx+Math.cos(racer.yaw)*nz;
    const side=Math.cos(racer.yaw)*nx-Math.sin(racer.yaw)*nz;
    const radius=Math.hypot((racer.bodyLength||2)*.5*forward,(racer.bodyWidth||1.27)*.5*side);
    // Emit from the bumper's contact point, not underneath the driver's seat.
    this.impacts.set(racer.id,{x:racer.x+nx*radius,y:(racer.groundY||0)+(racer.jumpHeight||0),z:racer.z+nz*radius,nx,nz,strength:racer.impact,age:0,material:racer.impactMaterial||'kart'});
  }
  update(dt:number,racers:Racer[],_visuals:Map<string,T.Group>,_me:string,_driver:boolean,wetSurface?:(x:number,z:number)=>number,patches?:ContactMap){
    if(dt<=0)return;
    this.smoke.update(dt,racers,wetSurface,patches);
    let n=0;
    // One existing draw batch. Age, not the number of rendered frames,
    // controls the shape, cooling and flight of a bumper fragment.
    for(const [id,impact] of this.impacts){
      const hot=impact.material==='metal'||impact.material==='kart';
      const water=impact.material==='water';
      const life=this.reducedMotion?.12:hot?.29:water?.38:.48;
      impact.age+=dt;
      if(impact.age>=life){this.impacts.delete(id);continue;}
      const amt=this.reducedMotion?3:8;
      for(let i=0;i<amt&&n<MAX;i++){
        const duration=life*(1-(i%4)*.074),progress=impact.age/duration;
        if(progress>=1)continue;
        const angle=i*Math.PI/4, speed=(2+impact.strength*4)*(hot?1.6:water?.8:1);
        const vx=(Math.cos(angle)-impact.nx*.5)*speed,vz=(Math.sin(angle)-impact.nz*.5)*speed;
        const lift=(water?3.45:hot?1.25:2.15)+(i%3)*.42;
        const t=this.reducedMotion?0:impact.age;
        const radius=(water?.042:hot?.015:.047)*(1-progress*.85);
        const length=this.reducedMotion?radius:radius*(hot?6:water?2.3:1);
        this.direction.set(vx,lift-9.81*t,vz).normalize();
        this.transform.position.set(impact.x+vx*t,impact.y+Math.max(radius,.16+lift*t-4.905*t*t),impact.z+vz*t);
        this.transform.quaternion.setFromUnitVectors(this.axis,this.direction);
        this.transform.scale.set(radius,length,radius);
        this.transform.updateMatrix();
        this.sparks.setMatrixAt(n,this.transform.matrix);
        if(hot)this.ember.setRGB(1,.95-.78*progress,.67*(1-progress)**3);
        this.sparks.setColorAt(n++,hot?this.ember:this.materialColors[impact.material]);
      }
    }
    this.sparks.count=n;
    this.sparks.visible=n>0;
    if(n>0){
      this.sparks.instanceMatrix.needsUpdate=true;
      if(this.sparks.instanceColor)this.sparks.instanceColor.needsUpdate=true;
    }
  }
  clear(){this.impacts.clear();this.sparks.count=0;this.sparks.visible=false;this.smoke.clear();}
  dispose(){this.group.removeFromParent();this.smoke.dispose();this.sparks.geometry.dispose();(this.sparks.material as T.Material).dispose();this.sparks.dispose();}
}
