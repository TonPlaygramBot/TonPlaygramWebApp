import * as T from 'three';
import { ROAD_SURFACE_Y } from './roadFeel.mjs';
import type { Racer } from './simulation.mjs';
import type { KartMotion } from './KartMotion';

const maxDrivers = 16;
const trailBudget = 512;
const clamp = (v:number,low:number,high:number) => Math.max(low,Math.min(high,v));

/** Cache the wheel centres in fitted metres once, before spawning. Mesh traversal
 * order varies between the high and low LODs and is not the suspension order. */
export function fittedAxles(wheels:T.Object3D[]) {
  return ['fl','fr','rl','rr'].map((suffix,index)=>{
    const wheel=wheels.find(mesh=>mesh.name.endsWith(suffix));
    const point=wheel?.getWorldPosition(new T.Vector3());
    return {
      x:point?.x??(index%2===0?.63:-.63), z:point?.z??(index<2?.6:-.6),
      previous:new T.Vector3(), marking:false
    };
  });
}

export function contactMap() {
  const size=32;
  const pixels=new Uint8Array(size*size*4);
  for(let i=0;i<size*size;i++){
    const x=((i%size)+.5)*2/size-1, y=(Math.floor(i/size)+.5)*2/size-1;
    const t=clamp(1-x*x-y*y,0,1);
    pixels.fill(255,i*4,i*4+3);
    pixels[i*4+3]=Math.round(255*t*t*(3-2*t));
  }
  const map=new T.DataTexture(pixels,size,size);
  map.magFilter=map.minFilter=T.LinearFilter;
  map.userData.ephemeral=true; // KartRenderer.release owns the world texture.
  map.needsUpdate=true;
  return map;
}

const batch=(capacity:number,material:T.MeshBasicMaterialParameters)=>{
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false,...material}),capacity);
  mesh.count=0;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
};

/** A soft undertray and four small contact shadows share one draw, including
 * when the directional shadow map is disabled on mobile. The two rear contact
 * paths feed the existing 512-segment tyre mark budget independently. */
export class KartGround {
  readonly shade=batch(maxDrivers*5,{map:contactMap(),color:0x0b1016,opacity:.48});
  readonly rubber=batch(trailBudget,{color:0x0b1012,opacity:.38});
  private transform=new T.Object3D();
  private tail=0;
  private changed=false;
  constructor() {
    this.shade.name='Kart tyre and chassis contact';
    this.rubber.name='Rear tyre traces';
    this.shade.renderOrder=1;
  }

  begin() {this.shade.count=0;this.changed=false;}

  private shadow(x:number,y:number,z:number,yaw:number,pitch:number,roll:number,width:number,length:number) {
    if(this.shade.count>=maxDrivers*5)return;
    const m=this.transform;
    m.position.set(x,y,z);
    m.rotation.set(pitch,yaw,roll,'YXZ');
    m.scale.set(width,1,length);
    m.updateMatrix();
    this.shade.setMatrixAt(this.shade.count++,m.matrix);
  }

  add(r:Racer,visual:T.Group,axles:ReturnType<typeof fittedAxles>,motion:KartMotion,
      drawTrace:boolean,lowDetail:boolean){
    const {x,y,z}=visual.position;
    const yaw=visual.rotation.y, s=Math.sin(yaw), c=Math.cos(yaw);
    const airborne=r.airborne || motion.lift>.02 || Math.abs(motion.tumble)>.02;
    const jump=Math.max(0,r.jumpHeight||0);
    // A chase view interpolates the airborne mesh. Project onto the sampled
    // road below, never onto that interpolated height during flight.
    const road=(r.airborne?(r.groundY??y-.13-jump):y-.13)+ROAD_SURFACE_Y+.013;
    const spin=r.drifting || (r.braking && r.acceleration < -15);
    const mark=visual.visible && spin && !r.retired && !r.finished && !airborne && r.speed>6;
    const [fl,fr,rl,rr]=motion.wheelTravel;
    const track=Math.max(.6,axles[0].x-axles[1].x);
    const base=Math.max(.7,axles[0].z-axles[2].z);
    const pitch=airborne?0:motion.deckPitch+Math.atan((rl+rr-fl-fr)/(2*base));
    const roll=airborne?0:Math.atan((fl+rl-fr-rr)/(2*track));

    if(visual.visible){
      const scale=airborne?1/(1+jump*.26):1;
      const height=airborne?0:(fl+fr+rl+rr)*.25;
      this.shadow(x,road+height,z,yaw,pitch,roll,(track+.85)*scale,(base+1.62)*scale);
    }
    for(let i=0;i<4;i++){
      const patch=axles[i];
      if(!mark)patch.marking=false;
      if(!visual.visible || airborne)continue;
      const px=x+c*patch.x+s*patch.z, pz=z+c*patch.z-s*patch.x;
      const py=road+motion.wheelTravel[i]-Math.sin(motion.deckPitch)*patch.z;
      const steering=i===0?motion.leftSteer:i===1?motion.rightSteer:0;
      if(!lowDetail)this.shadow(px,py,pz,yaw+steering,pitch,roll,.43,.53);
      if(i<2 || !mark || !drawTrace)continue;

      const last=patch.previous;
      if(patch.marking){
        const dx=px-last.x,dy=py-last.y,dz=pz-last.z;
        const length=Math.hypot(dx,dy,dz);
        // Break at network corrections, respawns and changes in elevation.
        if(length>.02 && length<6 && Math.abs(dy)<.7){
          const m=this.transform;
          m.position.set(px-dx*.5,py-dy*.5,pz-dz*.5);
          m.rotation.set(-Math.asin(dy/length),Math.atan2(dx,dz),0,'YXZ');
          m.scale.set(.16,1,length+.025);
          m.updateMatrix();
          this.rubber.setMatrixAt(this.tail++%trailBudget,m.matrix);
          this.changed=true;
        }
      }
      last.set(px,py,pz);
      patch.marking=true;
    }
  }
  end(){
    if(this.shade.count)this.shade.instanceMatrix.needsUpdate=true;
    if(this.changed){
      this.rubber.count=Math.min(trailBudget,this.tail);
      this.rubber.instanceMatrix.needsUpdate=true;
    }
  }
}
