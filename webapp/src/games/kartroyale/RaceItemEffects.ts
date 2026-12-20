import * as T from 'three';
import {raceItemPickups} from './raceItems.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import type {Racer,Track} from './simulation.mjs';

const TRAIL_SIZE=7;
const TRAIL_LIFETIME=.24;
type TrailSample = {x:number;y:number;z:number;time:number};
type RocketTrail = {id:number; samples:TrailSample[]};
type ImpactPresentation = {
  spawn(point:{x:number;y:number;z:number},scale:number):void;
  update(dt:number):void;
  reset():void;
  dispose():void;
};

function makeArcadeRocket(){
  // Stylized race pickup silhouette, with the local +Y axis as the nose.
  const profile=[[0,-.45],[.11,-.45],[.12,-.34],[.14,-.33],[.11,.31],[.09,.42],[0,.57]];
  const geometry=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),12);
  const positions=geometry.attributes.position;
  const colors=['#d4ebee','#ef6d42','#374958'].map(css=>new T.Color(css));
  const values=new Float32Array(positions.count*3);
  for(let i=0;i<positions.count;i++){
    const y=positions.getY(i);
    colors[y<-.335?2:y>.3?1:0].toArray(values,i*3);
  }
  geometry.setAttribute('color',new T.BufferAttribute(values,3));
  return geometry;
}

/** Fixed instance budgets; presentation never applies a hit or grants an item. */
export class RaceItemEffects {
  readonly group=new T.Group();
  private transform=new T.Object3D();
  private color=new T.Color();
  private boxes=this.batch(new T.OctahedronGeometry(.45,0),32);
  private tireTraps=this.batch(new T.RingGeometry(.48,.62,3),12);
  private rings=this.batch(new T.RingGeometry(.65,.8,24),32,true);
  private trails=new Map<Racer['id'],RocketTrail>();
  private lastTime=-Infinity;
  private lastRocketHit=new Map<Racer['id'],number>();
  private aviationImpact?:ImpactPresentation;
  private rockets=this.batch(makeArcadeRocket(),12,false,true);
  private trailsMesh=this.batch(new T.IcosahedronGeometry(1,0),12*TRAIL_SIZE,true);
  private flash=this.batch(new T.SphereGeometry(1,12,6),12,true);
  private flames=this.batch(new T.ConeGeometry(.09,.5,8),12);
  private impacts=this.batch(new T.RingGeometry(.75,1,24),12,true);
  private shields=this.batch(new T.SphereGeometry(1,12,8),12,true);
  constructor(impactFactory?:(group:T.Group)=>ImpactPresentation){
    this.group.name='Tirana Racing Streets · race pickups';
    this.boxes.name='Race pickup boxes';this.rings.name='Race pickup rings';
    this.flames.name='Arcade rocket exhaust';this.shields.name='Race item shields';
    this.rockets.name='Arcade rocket shell';this.trailsMesh.name='Arcade rocket trail';this.flash.name='Race impact flash';
    this.tireTraps.name='Tire trap arcade markers';
    this.group.add(this.boxes,this.rings,this.tireTraps,this.rockets,this.flames,this.shields,this.impacts,this.trailsMesh,this.flash);
    (this.trailsMesh.material as T.MeshBasicMaterial).opacity=.30;
    (this.flash.material as T.MeshBasicMaterial).blending=T.AdditiveBlending;
    (this.shields.material as T.MeshBasicMaterial).opacity=.16;
    (this.shields.material as T.MeshBasicMaterial).wireframe=true;
    this.aviationImpact=impactFactory?.(this.group);
  }
  private batch(geometry:T.BufferGeometry,max:number,transparent=false,vertexColors=false){
    const mesh=new T.InstancedMesh(geometry,new T.MeshBasicMaterial({vertexColors,transparent,opacity:transparent?.7:1,depthWrite:!transparent,toneMapped:false,side:T.DoubleSide}),max);
    mesh.count=0;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);return mesh;
  }
  private put(mesh:T.InstancedMesh,i:number,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:string,rx=0,ry=0){
    if(i>=mesh.instanceMatrix.count)return i;
    this.transform.position.set(x,y,z);this.transform.scale.set(sx,sy,sz);this.transform.rotation.set(rx,ry,0,'YXZ');this.transform.updateMatrix();
    mesh.setMatrixAt(i,this.transform.matrix);mesh.setColorAt(i,this.color.set(color));return i+1;
  }
  update(racers:Racer[],me:Racer,track:Track,time:number,reduced=false){
    const elapsed=time-this.lastTime;
    if(reduced||elapsed<0){
      this.trails.clear();this.aviationImpact?.reset();
      this.lastRocketHit.clear();
    }
    this.lastTime=time;
    let boxes=0,rings=0,rockets=0,flames=0,shields=0,impacts=0,smoke=0,flashes=0,tireTraps=0;
    for(const p of raceItemPickups(track)){
      if((me.itemCooldowns?.[p.id]||0)>time)continue;
      const color=p.kind==='rocket'?'#ff985b':p.kind==='shield'?'#68dfff':p.kind==='hazard'?'#f0a76d':p.kind==='tireRepair'?'#e1ffed':'#bcf75c';
      const y=surfaceHeight(track,p.x,p.z);
      boxes=this.put(this.boxes,boxes,p.x,y+.75+(reduced?0:Math.sin(time*2+p.id)*.08),p.z,1,1,1,color,0,reduced?0:time*.7);
      rings=this.put(this.rings,rings,p.x,y+.08,p.z,1,1,1,color,-Math.PI/2);
    }
    for(const r of racers){
      const trap=r.tireHazard;
      if(trap&&trap.expiresAt>time)
        tireTraps=this.put(this.tireTraps,tireTraps,trap.x,trap.y+.035,trap.z,1.6,1.6,1.6,'#ffc675',-Math.PI/2);
      const p=r.itemRocket;
      if(p){
        const yaw=Math.atan2(p.vx,p.vz),y=p.y;
        rockets=this.put(this.rockets,rockets,p.x,y,p.z,1,1,1,'#ffffff',Math.PI/2,yaw);
        const length=Math.hypot(p.vx,p.vz)||1;
        const plume=reduced?.8:.82+.18*Math.sin(time*39+p.id);
        const x=p.x-p.vx/length*.55,z=p.z-p.vz/length*.55;
        flames=this.put(this.flames,flames,x,y,z,.85,plume,.85,'#ff801f',-Math.PI/2,yaw);
        if(!reduced){
          let trail=this.trails.get(r.id);
          if(trail?.id!==p.id){
            trail={id:p.id,samples:[]};
            this.trails.set(r.id,trail);
          }
          const samples=trail.samples,last=samples[samples.length-1];
          if(!last||time-last.time>=.032){
            if(samples.length===TRAIL_SIZE)samples.shift();
            samples.push({x,y,z,time});
          }
        }
      }
      if(!reduced&&(r.hitFlash||0)>0){
        const phase=1-Math.min(1,r.hitFlash/.3);
        const ground=r.groundY||0,jump=r.jumpHeight||0;
        const radius=.55+phase*1.7;
        impacts=this.put(this.impacts,impacts,r.x,ground+.12,r.z,radius,radius,radius,'#ffb06d',-Math.PI/2);
        const rocketHit=r.itemEventKind==='hit'&&(r.itemHitImmunity||0)>0&&phase<.55;
        if(rocketHit && this.aviationImpact){
          const event=r.itemEvent||0;
          if(this.lastRocketHit.get(r.id)!==event){
            this.lastRocketHit.set(r.id,event);
            // Use the existing aircraft impact timeline, scaled to a race kart.
            this.aviationImpact.spawn({x:r.x,y:ground+jump+.20,z:r.z},1.75);
          }
        }else if(phase<.48){
          const burst=.6+phase*.6;
          flashes=this.put(this.flash,flashes,r.x,ground+jump+.38,r.z,burst,burst*.55,burst,'#ffc37a');
        }
      }
      if((r.itemShield||0)>0)shields=this.put(this.shields,shields,r.x,(r.groundY||0)+(r.jumpHeight||0)+.65,r.z,(r.bodyWidth||1.27)*.7,.95,(r.bodyLength||2)*.63,'#68dfff',0,r.yaw);
    }
    for(const [id,trail] of this.trails){
      const {samples}=trail;
      while(samples.length&&time-samples[0].time>=TRAIL_LIFETIME)samples.shift();
      if(!samples.length){this.trails.delete(id);continue;}
      for(const sample of samples){
        const age=Math.max(0,(time-sample.time)/TRAIL_LIFETIME),size=(.1+age*.23)*(1-age);
        smoke=this.put(this.trailsMesh,smoke,sample.x,sample.y+age*.18,sample.z,size,size,size,age<.3?'#bc9b78':'#667383');
      }
    }
    if(!reduced)this.aviationImpact?.update(T.MathUtils.clamp(elapsed,0,.1));
    for(const [mesh,count] of [[this.boxes,boxes],[this.rings,rings],[this.tireTraps,tireTraps],[this.rockets,rockets],[this.flames,flames],[this.shields,shields],[this.impacts,impacts],[this.trailsMesh,smoke],[this.flash,flashes]] as const){
      mesh.count=count;if(!count)continue;
      mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    }
  }
  dispose(){
    this.trails.clear();this.lastRocketHit.clear();this.aviationImpact?.dispose();
    this.group.removeFromParent();
    for(const mesh of [this.boxes,this.rings,this.tireTraps,this.rockets,this.flames,this.shields,this.impacts,this.trailsMesh,this.flash]){
      mesh.geometry.dispose();(mesh.material as T.Material).dispose();mesh.dispose();
    }
    this.group.clear();
  }
}
