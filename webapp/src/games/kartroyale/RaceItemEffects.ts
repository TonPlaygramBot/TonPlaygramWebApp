import * as T from 'three';
import {raceItemPickups,type RaceItemPickup} from './raceItems.mjs';
import {surfaceHeight} from './racingSurface.mjs';
import type {Racer,Track} from './simulation.mjs';

const TRAIL_SIZE=7;
const TRAIL_LIFETIME=.24;
const RACERS=12;
const SPARKS=14;
const CONTACT_LIFE=.5;
const PICKUP_COLORS = {rocket:0xff985b,shield:0x68dfff,hazard:0xf0a76d,tireRepair:0xe1ffed,boost:0xbcf75c};
type TrailSample = {x:number;y:number;z:number;time:number};
type RocketTrail = {id:number; samples:TrailSample[];start:number;count:number};
type ImpactPresentation = {
  spawn(point:{x:number;y:number;z:number},scale:number):void;
  update(dt:number):void;
  reset():void;
  dispose():void;
};

// These batches overwrite every visible instance, so intermediate frames
// can be discarded even when the renderer skips an upload.
function publishPrefix(attribute:T.InstancedBufferAttribute,count:number){
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,count*attribute.itemSize);
  attribute.needsUpdate=true;
}

export function publishRaceInstances(mesh:T.InstancedMesh,colors=mesh.instanceColor){
  mesh.visible=mesh.count>0;
  if(!mesh.visible)return;
  publishPrefix(mesh.instanceMatrix,mesh.count);
  if(colors)publishPrefix(colors,mesh.count);
}

// Keep the fins, painted bands, nose and inset exhaust in one draw per fleet.
function makeArcadeRocket(){
  const profile=[[0,-.43],[.085,-.43],[.105,-.46],[.12,-.45],[.12,-.34],
    [.14,-.33],[.14,-.25],[.126,-.24],[.126,.16],[.13,.17],[.13,.24],
    [.125,.25],[.12,.31],[.084,.45],[.025,.55],[0,.57]];
  const shell=new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),16);
  const xyz=Array.from(shell.attributes.position.array);
  const indices=Array.from(shell.index!.array);
  const colors:number[]=[];
  const color=new T.Color();
  for(let i=0;i<shell.attributes.position.count;i++){
    const y=shell.attributes.position.getY(i);
    color.set(y<-.335?0x303945:y<-.245||y>.245?0xff5223:y>.165?0x293344:0xd9e4eb).toArray(colors,i*3);
  }
  for(let i=0;i<4;i++){
    const angle=i*Math.PI/2,first=xyz.length/3;
    for(const [radius,y] of [[.12,-.32],[.255,-.44],[.255,-.32],[.12,-.045]]){
      xyz.push(Math.sin(angle)*radius,y,Math.cos(angle)*radius);
      color.set(radius>.2?0xff6128:0x374957).toArray(colors,colors.length);
    }
    indices.push(first,first+1,first+2,first,first+2,first+3);
  }
  shell.dispose();
  const geometry=new T.BufferGeometry();
  geometry.setIndex(indices);
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  return geometry;
}

// Smoke stays in world space as a rocket passes. Billboard the puffs in
// camera space so a rear-view pass never sees a flat edge or a polygon seam.
function plumeMaterial(flash=false){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    defines:flash?{CONTACT_FLASH:1}:{},
    vertexShader:`
      varying vec2 local;
      varying vec4 shade;
      void main(){
        local=position.xy;
        float phase=0.;
        #ifdef USE_INSTANCING_COLOR
          phase=instanceColor.r;
        #endif
        vec4 centre=modelViewMatrix*instanceMatrix[3];
        centre.xy+=local*instanceMatrix[0].x;
        gl_Position=projectionMatrix*centre;
        shade=vec4(mix(vec3(1.,.55,.16),vec3(.20,.235,.26),smoothstep(0.,.33,phase)),.68*(1.-phase));
        #if defined(CONTACT_FLASH) && defined(USE_INSTANCING_COLOR)
          shade=vec4(instanceColor,.95);
        #endif
      }
    `,
    fragmentShader:`
      varying vec2 local;
      varying vec4 shade;
      void main(){
        float alpha=1.-smoothstep(.05,1.,dot(local,local));
        gl_FragColor=vec4(shade.rgb,shade.a*alpha);
        #include <colorspace_fragment>
      }
    `
  });
}

function makeWave(){
  const ring=new T.RingGeometry(.81,1,52,3);
  const colors:number[]=[];
  for(let i=0;i<ring.attributes.position.count;i++){
    const power=[0,.18,1,0][Math.floor(i/53)];
    colors.push(power,power,power);
  }
  ring.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  return ring;
}

// Keep the centre clear from the driver's viewpoint. The bright cyan rim
// marks a live counter window; the deeper blue marks ordinary protection.
function shieldMaterial(){
  return new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    vertexShader:`
      varying vec4 shade;
      void main(){
        vec4 eye=modelViewMatrix*instanceMatrix*vec4(position,1.);
        mat3 basis=mat3(instanceMatrix);
        vec3 scaleSq=vec3(dot(basis[0],basis[0]),dot(basis[1],basis[1]),dot(basis[2],basis[2]));
        vec3 n=normalize(normalMatrix*basis*(normal/scaleSq));
        float edge=1.-max(0.,dot(n,normalize(-eye.xyz)));
        shade=vec4(.15,.65,1.,.04+.72*edge*edge);
        #ifdef USE_INSTANCING_COLOR
          shade.rgb=instanceColor;
        #endif
        gl_Position=projectionMatrix*eye;
      }
    `,
    fragmentShader:`
      varying vec4 shade;
      void main(){
        gl_FragColor=shade;
        #include <colorspace_fragment>
      }
    `
  });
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
  private rockets=this.batch(makeArcadeRocket(),RACERS,false,
    new T.MeshStandardMaterial({vertexColors:true,roughness:.42,metalness:.35,side:T.DoubleSide}));
  private trailsMesh=this.batch(new T.PlaneGeometry(2,2),RACERS*TRAIL_SIZE,true,plumeMaterial());
  // Impact, deflection and one AI launch cue per kart can coincide.
  private flash=this.batch(new T.PlaneGeometry(2,2),RACERS*3,true,plumeMaterial(true));
  private flames=this.batch(new T.ConeGeometry(.09,.5,8),RACERS);
  private impacts=this.batch(makeWave(),RACERS*3,true,
    new T.MeshBasicMaterial({vertexColors:true,transparent:true,toneMapped:false,depthWrite:false,side:T.DoubleSide}));
  private shields=this.batch(new T.SphereGeometry(1,24,14),RACERS,true,shieldMaterial());
  private sparks=this.batch(new T.OctahedronGeometry(1),RACERS*SPARKS*2,true);
  private pickups:RaceItemPickup[]=[];
  private heights:number[]=[];
  private boxTime:number|null=null;
  private dynamicLayers=[this.tireTraps,this.rockets,this.flames,
    this.shields,this.impacts,this.trailsMesh,this.flash,this.sparks];
  private layers=[this.boxes,this.rings,...this.dynamicLayers];
  constructor(impactFactory?:(group:T.Group)=>ImpactPresentation){
    this.group.name='Tirana Racing Streets · race pickups';
    this.boxes.name='Race pickup boxes';this.rings.name='Race pickup rings';
    this.flames.name='Arcade rocket exhaust';this.shields.name='Race item shields';
    this.rockets.name='Arcade rocket shell';this.trailsMesh.name='Arcade rocket trail';this.flash.name='Race impact flash';
    this.tireTraps.name='Tire trap arcade markers';
    this.sparks.name='Rocket contact sparks';this.impacts.name='Race contact waves';
    this.group.add(...this.layers);
    this.flash.renderOrder=1;
    for(const layer of [this.flash,this.sparks,this.impacts]){
      layer.material.blending=T.AdditiveBlending;
      layer.material.forceSinglePass=true;
    }
    this.aviationImpact=impactFactory?.(this.group);
  }
  private batch(geometry:T.BufferGeometry,max:number,transparent=false,
    material:T.Material=new T.MeshBasicMaterial({transparent,opacity:transparent?.7:1,depthWrite:!transparent,toneMapped:false,side:T.DoubleSide})){
    const mesh=new T.InstancedMesh(geometry,material,max);
    mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);return mesh;
  }
  private put(mesh:T.InstancedMesh,x:number,y:number,z:number,sx:number,sy:number,sz:number,color:T.ColorRepresentation,rx=0,ry=0){
    if(mesh.count>=mesh.instanceMatrix.count)return;
    const i=mesh.count++;
    this.transform.position.set(x,y,z);this.transform.scale.set(sx,sy,sz);this.transform.rotation.set(rx,ry,0,'YXZ');this.transform.updateMatrix();
    mesh.setMatrixAt(i,this.transform.matrix);mesh.setColorAt(i,color===this.color?this.color:this.color.set(color));
  }
  // Position, colour and velocity all follow the same authoritative age.
  // Sparks fan back from the incoming vector and cool as
  // they fall. Rendering twice at the same timestamp never integrates twice.
  private contact(hit:NonNullable<Racer['itemImpact']>,time:number,deflect:boolean,reduced:boolean){
    const age=time-hit.at;
    if(age<0||age>=CONTACT_LIFE)return;
    const t=age/CONTACT_LIFE,remaining=1-t;
    const tint=deflect?0x32edff:0xff8426;
    const radius=reduced?1.3:.24+(deflect?2.38:1.82)*(1-remaining*remaining);
    this.put(this.impacts,hit.x,hit.y,hit.z,radius,radius,radius,
      this.color.set(tint).multiplyScalar(reduced?.82:remaining*remaining*1.42),-Math.PI/2);
    if(reduced)return;
    if(deflect){
      // A second ripple crosses the car in the incoming vertical plane.
      this.put(this.impacts,hit.x,hit.y,hit.z,radius*.68,radius*.68,1,
        this.color.set(0x8affff).multiplyScalar(remaining*remaining),0,hit.yaw);
    }
    if(age<.14){
      const size=.5+age*5;
      this.put(this.flash,hit.x,hit.y,hit.z,size,size*.72,size,
        this.color.set(deflect?0x75ffff:0xffcc71).multiplyScalar(1-age/.14));
    }
    for(let i=0;i<SPARKS;i++){
      const seed=hit.id*.71+i*2.39996;
      const fade=1-age/(.32+.15*Math.sin(seed*2));
      if(fade<=0)continue;
      const yaw=hit.yaw+Math.PI+Math.sin(seed)*(deflect?1.27:2.42);
      const speed=6.5+3*Math.cos(seed*3),lift=2.2+2.8*Math.sin(seed*5);
      const distance=speed*age/(1+age),height=age*(lift-5*age);
      const pitch=-Math.atan2(lift-10*age,speed/((1+age)*(1+age)));
      const width=.014+.013*fade;
      this.put(this.sparks,
        hit.x+Math.sin(yaw)*distance,hit.y+height,hit.z+Math.cos(yaw)*distance,
        width,width,.055+.19*fade,this.color.set(fade>.67?0xfff5db:tint).multiplyScalar(fade*1.85),pitch,yaw);
    }
  }
  // raceItemPickups returns stable objects per track. Compare the compacted
  // sequence rather than its size: one cooldown may expire as another starts.
  private updatePickups(me:Racer,track:Track,time:number,reduced:boolean){
    let count=0,changed=false;
    if(!me.rush)for(const p of raceItemPickups(track)){
      if((me.itemCooldowns?.[p.id]||0)>time)continue;
      if(this.pickups[count]!==p){
        this.pickups[count]=p;
        changed=true;
      }
      count++;
    }
    const layoutChanged=changed||count!==this.rings.count;
    if(layoutChanged){
      this.pickups.length=count;
      this.rings.count=0;
      this.boxes.count=count;
      for(let i=0;i<count;i++){
        const p=this.pickups[i],y=surfaceHeight(track,p.x,p.z);
        this.heights[i]=y;
        this.color.set(PICKUP_COLORS[p.kind]);
        this.boxes.setColorAt(i,this.color);
        this.put(this.rings,p.x,y+.08,p.z,1,1,1,this.color,-Math.PI/2);
      }
      publishRaceInstances(this.rings);
    }
    const poseTime=reduced?null:time;
    if(!layoutChanged&&poseTime===this.boxTime)return;
    this.boxTime=poseTime;
    // All boxes have the same yaw and scale. Only their translations differ.
    if(count){
      this.transform.scale.set(1,1,1);
      this.transform.rotation.set(0,reduced?0:time*.7,0,'YXZ');
      this.transform.updateMatrix();
      for(let i=0;i<count;i++){
        const p=this.pickups[i];
        const y=this.heights[i]+.75+(reduced?0:Math.sin(time*2+p.id)*.08);
        this.boxes.setMatrixAt(i,this.transform.matrix.setPosition(p.x,y,p.z));
      }
    }
    publishRaceInstances(this.boxes,layoutChanged?this.boxes.instanceColor:null);
  }
  update(racers:Racer[],me:Racer,track:Track,time:number,reduced=false){
    const elapsed=time-this.lastTime;
    if(reduced||elapsed<0){
      this.trails.clear();this.aviationImpact?.reset();
      if(elapsed<0)this.lastRocketHit.clear();
    }
    this.lastTime=time;
    for(const layer of this.dynamicLayers)layer.count=0;
    this.updatePickups(me,track,time,reduced);
    for(const r of racers){
      const trap=r.tireHazard;
      if(!me.rush&&trap&&trap.expiresAt>time)
        this.put(this.tireTraps,trap.x,trap.y+.035,trap.z,1.6,1.6,1.6,'#ffc675',-Math.PI/2);
      const p=r.itemRocket;
      const rush=r.rush;
      if(me.rush&&r.ai&&rush?.aim&&rush.aimTime>0&&!p&&!r.retired&&!r.finished&&!r.disconnected){
        // The light belongs to the firing bumper. It follows the heading
        // while a rival turns, and never reveals a hidden target position.
        const reach=((r.bodyLength||2)*.5+.09)*(rush.aim==='rear'?-1:1);
        const rise=reduced?.5:1-Math.min(1,rush.aimTime/.2);
        const width=.19+.15*rise;
        this.put(this.flash,r.x+Math.sin(r.yaw)*reach,(r.groundY||0)+(r.jumpHeight||0)+.58,
          r.z+Math.cos(r.yaw)*reach,width,width,width,
          this.color.setRGB(1.1+rise*.7,.19+rise*.48,.03+rise*.09));
      }
      if(p){
        const yaw=Math.atan2(p.vx,p.vz),y=p.y;
        this.put(this.rockets,p.x,y,p.z,1,1,1,'#ffffff',Math.PI/2,yaw);
        const length=Math.hypot(p.vx,p.vz)||1;
        const plume=reduced?.8:.82+.18*Math.sin(time*39+p.id);
        const x=p.x-p.vx/length*.55,z=p.z-p.vz/length*.55;
        this.put(this.flames,x,y,z,.85,plume,.85,'#ff991f',-Math.PI/2,yaw);
        if(!reduced){
          let trail=this.trails.get(r.id);
          if(!trail){
            trail={id:p.id,start:0,count:0,samples:Array.from({length:TRAIL_SIZE},()=>({x:0,y:0,z:0,time:0}))};
            this.trails.set(r.id,trail);
          }
          if(trail.id!==p.id){trail.id=p.id;trail.count=0;trail.start=0;}
          const last=trail.samples[(trail.start+trail.count+TRAIL_SIZE-1)%TRAIL_SIZE];
          if(!trail.count||time-last.time>=.032){
            const sample=trail.samples[(trail.start+trail.count)%TRAIL_SIZE];
            sample.x=x;sample.y=y;sample.z=z;sample.time=time;
            if(trail.count===TRAIL_SIZE)trail.start=(trail.start+1)%TRAIL_SIZE;
            else trail.count++;
          }
        }
      }
      if(r.itemDeflect)this.contact(r.itemDeflect,time,true,reduced);
      const hit=r.itemImpact;
      if(hit && time>=hit.at && time-hit.at<CONTACT_LIFE){
        this.contact(hit,time,false,reduced);
        if(this.aviationImpact&&this.lastRocketHit.get(r.id)!==hit.id){
          this.lastRocketHit.set(r.id,hit.id);
          if(!reduced)this.aviationImpact.spawn({x:hit.x,y:hit.y,z:hit.z},1.75);
        }
      }else if(!reduced&&(r.hitFlash||0)>0){
        // Preserve plain collisions and older online snapshots.
        const phase=1-Math.min(1,r.hitFlash/.3);
        const ground=r.groundY||0,jump=r.jumpHeight||0;
        const radius=.55+phase*1.7;
        this.put(this.impacts,r.x,ground+.12,r.z,radius,radius,radius,'#ffb06d',-Math.PI/2);
        const rocketHit=!hit&&r.itemEventKind==='hit'&&(r.itemHitImmunity||0)>0&&phase<.55;
        if(rocketHit && this.aviationImpact){
          const event=r.itemEvent||0;
          if(this.lastRocketHit.get(r.id)!==event){
            this.lastRocketHit.set(r.id,event);
            // Use the existing aircraft impact timeline, scaled to a race kart.
            this.aviationImpact.spawn({x:r.x,y:ground+jump+.20,z:r.z},1.75);
          }
        }else if(phase<.48){
          const burst=.6+phase*.6;
          this.put(this.flash,r.x,ground+jump+.38,r.z,burst,burst*.55,burst,'#ffc37a');
        }
      }
      if((r.itemShield||0)>0){
        const tint=(r.rush?.perfectWindow??0)>0?0x51ffff:0x4090ff;
        this.put(this.shields,r.x,(r.groundY||0)+(r.jumpHeight||0)+.65,r.z,(r.bodyWidth||1.27)*.7,.95,(r.bodyLength||2)*.63,tint,0,r.yaw);
      }
    }
    for(const [id,trail] of this.trails){
      const {samples}=trail;
      while(trail.count&&time-samples[trail.start].time>=TRAIL_LIFETIME){
        trail.start=(trail.start+1)%TRAIL_SIZE;trail.count--;
      }
      if(!trail.count){this.trails.delete(id);continue;}
      for(let j=0;j<trail.count;j++){
        const sample=samples[(trail.start+j)%TRAIL_SIZE];
        const age=Math.max(0,(time-sample.time)/TRAIL_LIFETIME),size=.18+age*.54;
        this.put(this.trailsMesh,sample.x,sample.y+age*.31,
          sample.z,size,size,size,this.color.setRGB(age,0,0));
      }
    }
    if(!reduced)this.aviationImpact?.update(T.MathUtils.clamp(elapsed,0,.1));
    for(const mesh of this.dynamicLayers)publishRaceInstances(mesh);
  }
  dispose(){
    this.trails.clear();this.lastRocketHit.clear();this.aviationImpact?.dispose();
    this.group.removeFromParent();
    for(const mesh of this.layers){
      mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
    this.group.clear();
  }
}
