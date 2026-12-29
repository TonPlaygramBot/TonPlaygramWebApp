import * as T from 'three';
import { publishRaceInstances } from './RaceItemEffects';
import { ROAD_SURFACE_Y } from './roadFeel.mjs';
import type { Racer } from './simulation.mjs';
import { racingContactDepth, racingTyreSlip, racingTyresDown, type TyrePatch } from './raceWetContact.mjs';
import type { StopSignal } from './KartBrakeLamps';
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
      contact:{x:0,y:0,z:0,side:index%2===0?1:-1,depth:0},
      dryFrame:-1, dryPoint:new T.Vector3(),
      previous:new T.Vector3(), marking:false, liveSegment:-1
    };
  });
}

// At 108 km/h a tyre covers a metre per 30 Hz frame. Probe between
// dry endpoints only, using the same clipped film as the road shader.
// Aim for 18 cm spacing (about one tyre width), capped at five extra
// samples. Avoid short moves and corrections across a gap or height step.
function sampleCrossing(from:T.Vector3,point:TyrePatch,water:(x:number,z:number)=>number){
  const dx=point.x-from.x,dy=point.y-from.y,dz=point.z-from.z;
  const squared=dx*dx+dz*dz;
  if(squared<=.36*.36 || squared>2.5*2.5 || Math.abs(dy)>=.7)return;
  const steps=Math.min(6,Math.ceil(Math.sqrt(squared)/.18));
  for(let i=1;i<steps;i++){
    const t=i/steps,x=from.x+dx*t,z=from.z+dz*t;
    const depth=racingContactDepth(water(x,z));
    if(depth>point.depth){
      point.x=x;point.y=from.y+dy*t;point.z=z;point.depth=depth;
      if(depth===1)break;
    }
  }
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

// Longitudinal rubber drag with scuffed shoulders. Leave the ends open so
// successive segments join without a crosswise gap at high speed.
function rubberMap(){
  const size=64,pixels=new Uint8Array(size*size*4).fill(255);
  let seed=641;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let x=0;x<size;x++){
    const edge=T.MathUtils.smoothstep(Math.min(x,size-1-x),0,9);
    const drag=.64+.36*random();
    for(let z=0;z<size;z++)pixels[(z*size+x)*4+3]=Math.round(255*edge*drag*(.54+.46*random()));
  }
  const map=new T.DataTexture(pixels,size,size);
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipmapLinearFilter;
  map.generateMipmaps=true;map.userData.ephemeral=true;map.needsUpdate=true;
  return map;
}

const batch=(capacity:number,material:T.MeshBasicMaterialParameters)=>{
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1).rotateX(-Math.PI/2),
    new T.MeshBasicMaterial({transparent:true,depthWrite:false,...material}),capacity);
  mesh.count=0;
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  return mesh;
};

/** A soft undertray and four small contact shadows share one draw, including
 * when the directional shadow map is disabled on mobile. The two rear contact
 * paths feed the existing 512-segment tyre mark budget independently. */
export class KartGround {
  readonly shade=batch(maxDrivers*5,{map:contactMap(),color:0x101010,opacity:.56,vertexColors:true});
  // One RGBA value per instance. MeshBasicMaterial consumes the alpha
  // directly, keeping the contact pass at one draw even during a jump.
  private shadeColors = new T.InstancedBufferAttribute(new Float32Array(maxDrivers*5*4).fill(1),4)
    .setUsage(T.DynamicDrawUsage);
  readonly rubber=batch(trailBudget,{map:rubberMap(),color:0x101010,opacity:.64});
  private transform=new T.Object3D();
  private tail=0;
  private firstDirty=Infinity;
  private changed=false;
  readonly brakeSpill?:ReturnType<typeof batch>;
  readonly patches=new Map<string,readonly TyrePatch[]>();
  constructor(private weather:'dry'|'night'|'rain'='dry',private sampleWater?:(x:number,z:number)=>number) {
    if(weather!=='dry'){
      this.brakeSpill=batch(maxDrivers*2,{
        color:0xff260c,map:contactMap(),blending:T.AdditiveBlending,
        opacity:weather==='night' ? .37 : .25,toneMapped:false
      });
      this.brakeSpill.name='Brake light on asphalt';
      this.brakeSpill.renderOrder=2;
    }
    this.shade.geometry.setAttribute('color',this.shadeColors);
    this.shade.name='Kart tyre and chassis contact';
    this.rubber.name='Rear tyre traces';
    // Keep unsubmitted segments until Three has actually sent the buffer.
    this.rubber.instanceMatrix.onUpload(()=>{this.firstDirty=Infinity;});
    this.shade.renderOrder=1;
  }

  private frame=0;
  // Invalidate even a pause/resume between paints, without visiting every rig.
  breakWaterHistory(){this.frame++;}

  begin() {
    this.frame++;
    this.patches.clear();
    this.shade.count=0;
    if(this.brakeSpill)this.brakeSpill.count=0;
    this.changed=false;
  }

  private shadow(x:number,y:number,z:number,yaw:number,pitch:number,roll:number,width:number,length:number,weight=1) {
    if(this.shade.count>=maxDrivers*5)return;
    const m=this.transform;
    m.position.set(x,y,z);
    m.rotation.set(pitch,yaw,roll,'YXZ');
    m.scale.set(width,1,length);
    m.updateMatrix();
    this.shadeColors.setW(this.shade.count,weight);
    this.shade.setMatrixAt(this.shade.count++,m.matrix);
  }

  add(r:Racer,visual:T.Group,axles:ReturnType<typeof fittedAxles>,motion:KartMotion,
      drawTrace:boolean,lowDetail:boolean,traceEnabled=true,signal?:StopSignal){
    const {x,y,z}=visual.position;
    const yaw=visual.rotation.y, s=Math.sin(yaw), c=Math.cos(yaw);
    const airborne=r.airborne || motion.lift>.02 || Math.abs(motion.tumble)>.02;
    const jump=Math.max(0,r.jumpHeight||0);
    // A chase view interpolates the airborne mesh. Project onto the sampled
    // road below, never onto that interpolated height during flight.
    const road=(r.airborne?(r.groundY??y-.13-jump):y-.13)+ROAD_SURFACE_Y+.013;
    const down=visual.visible && !airborne && racingTyresDown(r);
    const slip=down && traceEnabled ? racingTyreSlip(r) : 0;
    // The camera looks towards +Z. Store right (-X), then left (+X).
    // Reverse uses the opposite trailing axle without adding a second spray.
    const rear=r.speed<0?0:2;
    if(down && Math.abs(r.speed)>=4){
      this.patches.set(r.id,[axles[rear+1].contact,axles[rear].contact]);
    }
    const [fl,fr,rl,rr]=motion.wheelTravel;
    const track=Math.max(.6,axles[0].x-axles[1].x);
    const base=Math.max(.7,axles[0].z-axles[2].z);
    const pitch=airborne?0:motion.deckPitch+Math.atan((rl+rr-fl-fr)/(2*base));
    const roll=airborne?0:Math.atan((fl+rl-fr-rr)/(2*track));

    if(visual.visible){
      const gap=airborne?Math.max(jump,motion.lift):0;
      const scale=1+Math.min(.42,gap*.11);
      const height=airborne?0:(fl+fr+rl+rr)*.25;
      this.shadow(x,road+height,z,yaw,pitch,roll,(track+.85)*scale,(base+1.62)*scale,1/(1+gap*.94));
    }
    // Project the fitted bumper positions onto the rear contact plane.
    // Do not persist a pool after pedal release or when the kart lifts off.
    const spill=this.brakeSpill;
    if(spill&&signal&&visual.visible&&r.braking&&!airborne&&!lowDetail&&!r.retired&&!r.disconnected){
      const wet=this.weather==='rain';
      const back=signal.z-(wet ? .34 : .17);
      const planeY=road+(rl+rr)*.5-(back-axles[2].z)*Math.tan(pitch);
      for(let side=signal.halfSpan?-1:0;side<=1;side+=2){
        if(spill.count>=maxDrivers*2)break;
        const across=side*signal.halfSpan;
        const m=this.transform;
        m.position.set(x+c*across+s*back,planeY+across*Math.tan(roll),z+c*back-s*across);
        m.rotation.set(pitch,yaw,roll,'YXZ');
        m.scale.set(wet ? .43 : .67,1,wet?1.28:.80);
        m.updateMatrix();
        spill.setMatrixAt(spill.count++,m.matrix);
      }
    }
    const water=down && jump<=.02 ? this.sampleWater : undefined;
    const sweep=water && traceEnabled && Math.abs(r.speed)>=6;
    for(let i=0;i<4;i++){
      const patch=axles[i];
      if(!slip)patch.marking=false;
      if(!visual.visible || airborne)continue;
      const px=x+c*patch.x+s*patch.z, pz=z+c*patch.z-s*patch.x;
      const py=road+motion.wheelTravel[i]-Math.sin(motion.deckPitch)*patch.z;
      const point=patch.contact;
      point.x=px;point.y=py;point.z=pz;
      point.depth=water?racingContactDepth(water(px,pz)):0;
      if(sweep && (i===rear || i===rear+1) && !point.depth){
        if(patch.dryFrame===this.frame-1)sampleCrossing(patch.dryPoint,point,water);
        // The shared FX/audio point may now be inside the puddle. Always
        // start the next sweep at the true tyre position, not at that hit.
        patch.dryPoint.set(px,py,pz);
        patch.dryFrame=this.frame;
      }
      const steering=i===0?motion.leftSteer:i===1?motion.rightSteer:0;
      if(!lowDetail)this.shadow(px,py,pz,yaw+steering,pitch,roll,.43,.53);
      if(i<2 || !slip)continue;
      if(point.depth){patch.marking=false;continue;}

      const last=patch.previous;
      if(!patch.marking){
        patch.liveSegment=-1;
        last.set(px,py,pz);
        patch.marking=true;
      }else{
        const dx=px-last.x,dy=py-last.y,dz=pz-last.z;
        const length=Math.hypot(dx,dy,dz);
        // Break at network corrections, respawns and changes in elevation.
        if(length>=6||Math.abs(dy)>=.7){
          patch.liveSegment=-1;
          last.set(px,py,pz);
        }else if(length>.02){
          // Extend one live segment to the interpolated tyre every frame.
          // Commit at the renderer's normal cadence, keeping the 512-slot
          // ring even on 120 Hz displays. Outside tyres carry more load.
          if(patch.liveSegment<0||patch.liveSegment<this.tail-trailBudget)patch.liveSegment=this.tail++;
          const load=clamp(-(r.yawRate||0)*r.speed*Math.sign(patch.x)/30,-1,1);
          const width=.178+.036*load+.054*slip;
          const m=this.transform;
          m.position.set(px-dx*.5,py-dy*.5,pz-dz*.5);
          m.rotation.set(-Math.asin(dy/length),Math.atan2(dx,dz),0,'YXZ');
          m.scale.set(width,1,length+.008);
          m.updateMatrix();
          this.rubber.setMatrixAt(patch.liveSegment%trailBudget,m.matrix);
          this.firstDirty=Math.min(this.firstDirty,patch.liveSegment);
          this.changed=true;
          if(drawTrace){
            patch.liveSegment=-1;
            last.set(px,py,pz);
          }
        }
      }
    }
  }
  end(){
    if(this.brakeSpill)publishRaceInstances(this.brakeSpill);
    publishRaceInstances(this.shade,this.shadeColors);
    if(this.changed){
      this.rubber.visible=true;
      this.rubber.count=Math.min(trailBudget,this.tail);
      // Live strips can be extended in place. Transfer from the oldest
      // edited segment to the head, splitting only at the ring boundary.
      const matrix=this.rubber.instanceMatrix;
      const count=Math.min(trailBudget,this.tail-this.firstDirty);
      const start=count===trailBudget?0:this.firstDirty%trailBudget;
      const first=Math.min(count,trailBudget-start);
      matrix.clearUpdateRanges();
      matrix.addUpdateRange(start*matrix.itemSize,first*matrix.itemSize);
      if(first<count)matrix.addUpdateRange(0,(count-first)*matrix.itemSize);
      matrix.needsUpdate=true;
    }
  }
}
