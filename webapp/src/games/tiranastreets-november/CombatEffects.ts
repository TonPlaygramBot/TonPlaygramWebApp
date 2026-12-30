import {WEAPON_BY_ID} from './shared/weapons.mjs';
import {LudoImpactVisuals} from './LudoImpactVisuals';
import {CombatTraceMarks} from './CombatTraceMarks';
import {topAt,type PavingSource} from '../tirana-neighbourhood/raisedPaving';
import * as T from 'three';
import {placeMasonry,wallCourses,type WallFace,type WallPiece} from './wallCollapse';
import {tracerSpan} from './tracerCore.mjs';
import {roadCrashVisuals} from './roadCrashVisuals.mjs';
import {arcadeBlastFrame} from './street-career/arcadeActionCue.mjs';
type Point = {x:number;y:number;z:number};
type Event = {face?:WallFace;id:number;kind:string;x:number;y?:number;z:number;toX:number;toY?:number;toZ:number;radius?:number;severity?:number;ejectX?:number;ejectY?:number;ejectZ?:number;weapon?:string;hitKind?:string;nx?:number;ny?:number;nz?:number;floorY?:number};
type Landing = {x:number;z:number;slopeX:number;slopeZ:number;primary:boolean};
const finishes={
  wall:   {chip:0xc3ad90, haze:0xd2baa1, spread:.78,  lift:1.18, size:.032, life:.43},
  ground: {chip:0x6a6964, haze:0x958f84, spread:1.38, lift:.78,  size:.037, life:.48},
  car:    {chip:0x9eafc0, haze:0xffdfa8, spread:.68,  lift:1.42, size:.021, life:.3},
  glass:  {chip:0xb7e0e9, haze:0xd9fcff, spread:1.18, lift:1.35, size:.048, life:1.12}
};
type Finish=keyof typeof finishes;
type Fragment={phase:'fall'|'bounce'|'roll';remaining:number};
type Particle = {
  p:T.Vector3;v:T.Vector3;age:number;life:number;size:number;spin:number;floor:number;kind:number;
  trace?:{from:T.Vector3;distance:number};rendered?:boolean;caseLength?:number;
  piece?:WallPiece;landing?:Landing;settled?:boolean;roadDebris?:boolean;flame?:boolean;finish?:Finish;fragment?:Fragment
};
type Pool = {mesh:T.InstancedMesh;alpha:T.InstancedBufferAttribute;items:Particle[];free:Particle[];capacity:number};
const flat=(_x:number,_z:number)=>0;
const rollDuration=.14;
const fallTime=(height:number,rise:number)=>(rise+Math.sqrt(rise*rise+19.62*Math.max(0,height)))/9.81;

/** Bounded instanced particles and ground traces. Simulation owns damage;
 * these reusable pools never create a mesh/material for an individual shot. */
export class CombatEffects {
  readonly group = new T.Group();
  private ludoImpact:LudoImpactVisuals;
  private bloodMarks=new CombatTraceMarks();
  private bloodEnabled=true;
  private terrain=flat;
  private pools:Pool[]=[];
  private transform=new T.Object3D();
  private color=new T.Color();
  private contactNormal=new T.Vector3();
  private tangent=new T.Vector3();
  private bitangent=new T.Vector3();
  private velocity=new T.Vector3();
  private viewRotation=new T.Quaternion();
  private lastEvent=0;
  private emission=0;
  private flamePhase=new T.InstancedBufferAttribute(new Float32Array(64),1);
  private readonly blastRingGeometry=new T.RingGeometry(.88,1,24).rotateX(-Math.PI/2);
  private readonly reducedMotion=typeof window!=='undefined'?window.matchMedia?.('(prefers-reduced-motion: reduce)'):undefined;
  private readonly blastRings=Array.from({length:3},()=>{
    const mesh=new T.Mesh(this.blastRingGeometry,new T.MeshBasicMaterial({
      color:0xffcf96,transparent:true,opacity:0,depthWrite:false,side:T.DoubleSide
    }));
    mesh.visible=false;
    this.group.add(mesh);
    return {mesh,age:Infinity};
  });
  private trails=new Map<number,Point>();
  private dustQueue:{at:Point;radius:number;floor:number;delay:number}[]=[];
  private trailDirection=new T.Vector3();
  private trailUp=new T.Vector3(0,0,1);
  private lights=[new T.PointLight(0xffb35d,0,18,2),new T.PointLight(0xff7d32,0,18,2)];
  private lightTime=[0,0];
  private cuts=Array.from({length:12},()=>new T.Vector4(0,-10000,0,0));
  private patched=new Map<T.Material,{compile:T.Material['onBeforeCompile'];key:T.Material['customProgramCacheKey']}>();
  constructor(scene:T.Scene,private readonly paving?:PavingSource,private readonly careerDetail=false) {
    this.group.name='Tirana:combat-effects';scene.add(this.group);const impactGroup=new T.Group();impactGroup.name='Ludo missile impacts';this.group.add(impactGroup);this.ludoImpact=new LudoImpactVisuals(impactGroup);
    for(let kind=0;kind<8;kind++) {
      const capacity=kind===7?72:kind===1?120:kind===2?160:kind===3?80:kind===4?48:64;
      const billboard=kind<2||kind===5||kind===6;
      const geometry=kind===7?new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute([-.5,-.4,0,.5,-.2,0,-.1,.6,0],3)):billboard?new T.PlaneGeometry(1,1):kind===3||kind===4?new T.CylinderGeometry(.5,.5,1,10).rotateX(Math.PI/2):new T.BoxGeometry(1,1,1);
      if(kind===7)geometry.computeVertexNormals();
      const material=kind===2||kind===3||kind===7 ? new T.MeshStandardMaterial({roughness:kind===7?.12:kind===3?.3:.95,metalness:kind===3?.75:0,transparent:true,depthWrite:kind!==7,side:kind===7?T.DoubleSide:T.FrontSide})
        : new T.MeshBasicMaterial({transparent:true,depthWrite:false,blending:kind===0||kind===4?T.AdditiveBlending:T.NormalBlending,side:T.DoubleSide});
      if(kind===0)geometry.setAttribute('flamePhase',this.flamePhase);
      material.onBeforeCompile=shader=>{
        shader.vertexShader='attribute float particleAlpha; varying float vParticleAlpha;\n'+shader.vertexShader;
        shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvParticleAlpha=particleAlpha;');
        // Only sustained fire uses an upright, curling silhouette. Muzzle
        // flashes and blast bursts share the same draw and keep their falloff.
        if(kind===0){
          shader.vertexShader='attribute float flamePhase; varying float vFlame;\n'+shader.vertexShader.replace(
            '#include <begin_vertex>','#include <begin_vertex>\nvFlame=flamePhase;');
          shader.fragmentShader='varying float vFlame;\n'+shader.fragmentShader;
        }
        shader.fragmentShader='varying float vParticleAlpha;\n'+shader.fragmentShader;
        shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
          diffuseColor.a *= vParticleAlpha;
          ${kind===0?`if(vFlame>0.){
            float h=vUv.y;
            float bend=h*(.16*sin(8.*h-vFlame)+.08*sin(19.*h-vFlame*1.7));
            float x=abs(vUv.x-.5+bend);
            float width=(1.-h)*(.42+.08*sin(h*17.+vFlame));
            float edge=(1.-smoothstep(.52*width,width+.045,x))*smoothstep(.01,.24,h);
            diffuseColor.a*=edge*(1.-smoothstep(.55,1.,h))*.78;
            diffuseColor.rgb=mix(vec3(1.,.42,.055),vec3(.91,.036,.002),clamp(h+x*1.5,0.,1.));
            if(diffuseColor.a<.015)discard;
          }else` : ''}
          ${billboard?'{float r=length(vUv-.5)*2.; diffuseColor.a*=(1.-smoothstep(.25,1.,r)); if(diffuseColor.a<.015)discard;}':''}`);
      };
      // Billboard smoke and flame use UVs even without a texture map.
      if(billboard)material.defines={USE_UV:''};
      material.customProgramCacheKey=()=>`tirana-particle-${kind}`;
      const mesh=new T.InstancedMesh(geometry,material,capacity);
      const alpha=new T.InstancedBufferAttribute(new Float32Array(capacity),1);
      geometry.setAttribute('particleAlpha',alpha);mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.renderOrder=kind<2?8:3;
      const free=Array.from({length:capacity},():Particle=>({p:new T.Vector3(),v:new T.Vector3(),age:0,life:1,size:0,spin:0,floor:0,kind}));
      this.group.add(mesh);this.pools.push({mesh,alpha,items:[],free,capacity});
    }
    this.group.add(this.bloodMarks.mesh);this.lights.forEach(l=>this.group.add(l));
  }
  private particle(kind:number,at:Point,v:Point,life:number,size:number,floor=0) {
    const pool=this.pools[kind],p=pool.free.pop()??pool.items.shift()!;
    p.p.set(at.x,at.y,at.z);p.v.set(v.x,v.y,v.z);p.age=0;p.life=life;p.size=size;p.spin=Math.random()*Math.PI*2;p.floor=floor;p.rendered=false;p.caseLength=undefined;
    p.piece=undefined;p.settled=false;p.roadDebris=false;p.finish=undefined;p.flame=false;
    if(p.fragment){p.fragment.phase='fall';p.fragment.remaining=-1;}
    pool.items.push(p);
    return p;
  }
  setBloodEnabled(enabled:boolean){
    if(this.bloodEnabled===enabled)return;this.bloodEnabled=enabled;
    if(!enabled){const pool=this.pools[6];pool.free.push(...pool.items);pool.items.length=0;pool.mesh.count=0;this.bloodMarks.reset();}
  }
  // The street mesh sits above raw terrain. Use the actual clipped walkway
  // when present, including its sloped crossings. Never sample a whole scene.
  private visibleFloor(x:number,z:number,offset:number){
    const base=this.terrain(x,z);
    if(!this.paving)return base+offset;
    const mesh=this.paving.raisedPavingAt(x,z);
    const walk=mesh?topAt(mesh,x,z):-Infinity;
    // UrbanRoadCells draws the near asphalt at +.09. Walks can rise to
    // the same .24 upper limit used by the walking presentation.
    return Math.max(base+Math.max(.09,offset),Math.min(base+.24,walk));
  }
  // Split only at the two visible contacts. Carry the rest of the frame
  // into the next animation phase, even on slow displays.
  private advanceFragment(p:Particle,dt:number,reduced:boolean){
    const fleck=p.kind===3, clearance=p.piece?p.piece.depth*.5:p.size*(fleck?.8:.45);
    const f=p.fragment??={phase:'fall',remaining:-1};
    if(reduced){
      if((fleck||p.roadDebris||p.piece)&&this.paving){
        const y=this.visibleFloor(p.p.x,p.p.z,0);
        if(Number.isFinite(y))p.floor=y;
      }
      p.p.y=p.floor+clearance;p.v.setScalar(0);p.settled=true;
      return;
    }
    while(dt>0){
      if(f.phase==='roll'){
        const step=Math.min(dt,f.remaining);
        // Translation already has the current velocity. The angular
        // velocity starts at 8 and slows by the same fraction.
        const travelTime=step*(1-.5*step/f.remaining);
        p.p.addScaledVector(p.v,travelTime);
        p.spin+=travelTime*8*f.remaining/rollDuration;
        p.v.multiplyScalar(1-step/f.remaining);
        f.remaining-=step;
        if(f.remaining<=1e-8)p.settled=true;
        return;
      }
      if(f.remaining<0){
        // Look up the visible sidewalk at the expected landing, once per
        // descent. Other debris already has the contact surface's floor.
        if((fleck||p.roadDebris||p.piece)&&this.paving){
          const time=fallTime(p.p.y-p.floor-clearance,p.v.y);
          const y=this.visibleFloor(p.p.x+p.v.x*time,p.p.z+p.v.z*time,0);
          if(Number.isFinite(y))p.floor=y;
        }
        f.remaining=fallTime(p.p.y-p.floor-clearance,p.v.y);
      }
      const step=Math.min(dt,f.remaining);
      p.p.addScaledVector(p.v,step);
      p.p.y-=4.905*step*step;p.v.y-=9.81*step;
      p.spin+=step*(f.phase==='bounce'?8:fleck?13:6+p.size*90);
      dt-=step;f.remaining-=step;
      if(f.remaining>1e-8)return;
      p.p.y=p.floor+clearance;
      if(p.piece?.dust && f.phase==='fall' && p.v.y< -1.6){
        // One short chalk puff on the first contact of a cluster only.
        this.particle(5,p.p,{x:p.v.x*.14,y:.38,z:p.v.z*.14},.81,.28,p.floor).finish='wall';
      }
      if(f.phase==='fall'&&p.v.y< -1.6){
        f.phase='bounce';f.remaining=-1;
        p.v.set(p.v.x*.36,-p.v.y*.19,p.v.z*.36);
      }else if(fleck){
        f.phase='roll';f.remaining=rollDuration;
        p.v.set(p.v.x*.48,0,p.v.z*.48);
      }else{
        p.v.setScalar(0);p.settled=true;
        return;
      }
    }
  }
  /** A short tapered stroke from a confirmed avatar event. Compute landing
   * points once so frame rate cannot change the spacing or paint a lower
   * street through a roof. Reduced motion gets a single stationary mark. */
  blood(at:Point,direction:Point={x:0,y:.15,z:0},floor=0){
    if(!this.bloodEnabled||![at.x,at.y,at.z,floor].every(Number.isFinite))return;
    const length=Math.hypot(direction.x,direction.z);
    const directed=Number.isFinite(length)&&length>1e-5&&!this.reducedMotion?.matches;
    const ux=directed?direction.x/length:0,uz=directed?direction.z/length:0;
    const angle=directed?Math.atan2(-uz,ux):0;
    const offset=floor-this.terrain(at.x,at.z);
    const street=offset>=-.01&&offset<=.12;
    for(let i=0;i<(directed?3:1);i++){
      const distance=.075+i*.205,size=.24*Math.pow(.65,i);
      const x=at.x+ux*distance,z=at.z+uz*distance;
      const y=street?this.visibleFloor(x,z,offset):floor;
      if(!Number.isFinite(y))continue;
      // A kerb edge is a step, not a steeply slanted surface.
      const gx=street?(this.visibleFloor(x+.06,z,offset)-y)/.06:0;
      const gz=street?(this.visibleFloor(x,z+.06,offset)-y)/.06:0;
      const slopeX=Math.abs(gx)<.6?gx:0,slopeZ=Math.abs(gz)<.6?gz:0;
      if(this.reducedMotion?.matches || at.y<=y){
        this.bloodMarks.add(x,y,z,size,angle,slopeX,slopeZ);
        continue;
      }
      const rise=.12+i*.21,life=fallTime(at.y-y,rise);
      const p=this.particle(6,at,{x:ux*distance/life,y:rise,z:uz*distance/life},life,size/3,y);
      p.spin=angle;
      const landing=p.landing??={x:0,z:0,slopeX:0,slopeZ:0,primary:false};
      landing.x=x;landing.z=z;landing.slopeX=slopeX;landing.slopeZ=slopeZ;landing.primary=i===0;
    }
  }
  /** A material-aware, surface-directed impact burst; marks are owned by
   * SurfaceImpactMarks, which anchors moving vehicle panels correctly. */
  surfaceHit(at:Point,normal:Point={x:0,y:1,z:0},kind='wall',floor=0){
    if(![at.x,at.y,at.z,normal.x,normal.y,normal.z,floor].every(Number.isFinite))return;
    const finish:Finish=kind==='glass'||kind==='car'||kind==='ground'?kind:'wall';
    const style=finishes[finish],v=this.velocity;
    if(this.reducedMotion?.matches){
      const cue=this.particle(5,at,v.setScalar(0),.35,.14,floor);
      cue.finish=finish;cue.settled=true;
      return;
    }
    // Spread in the tangent plane, keeping every chip on the visible
    // side of the surface, even at steep slopes and rounded panels.
    const n=this.contactNormal.set(normal.x,normal.y,normal.z).normalize();
    if(!n.lengthSq())n.set(0,1,0);
    const side=this.tangent;
    if(Math.abs(n.y)>.95)side.set(1,0,0);else side.set(0,1,0);
    side.cross(n).normalize();
    const up=this.bitangent.crossVectors(n,side);
    const glass=finish==='glass',count=glass?9:4,start=Math.random()*Math.PI*2;
    for(let i=0;i<count;i++){
      const angle=start+i*2*Math.PI/count;
      const radial=style.spread*(.55+Math.random()*.6);
      v.copy(n).multiplyScalar(style.lift*(.72+.55*Math.random()));
      v.addScaledVector(side,Math.cos(angle)*radial);
      v.addScaledVector(up,Math.sin(angle)*radial+(Math.abs(n.y)<.95?.55:0));
      this.particle(glass?7:2,at,v,style.life*(.72+Math.random()*.48),style.size*(.7+Math.random()*.7),floor).finish=finish;
    }
    if(glass)return;
    const glint=finish==='car';
    v.copy(n).multiplyScalar(.18);
    if(!glint)v.y+=finish==='ground'?.16:.34;
    this.particle(glint?0:5,at,v,glint?.085:.48,glint?.12:.17,floor).finish=finish;
  }
  shot(from:Point,to:Point,floor=0,ejection?:Point,weapon?:string) {
    const d=new T.Vector3(to.x-from.x,to.y-from.y,to.z-from.z),length=d.length();d.normalize();
    this.particle(4,from,{x:d.x*180,y:d.y*180,z:d.z*180},Math.max(1/60,length/180),.027,floor);
    const tracer=this.pools[4].items.at(-1)!;tracer.trace??={from:new T.Vector3(),distance:0};tracer.trace.from.set(from.x,from.y,from.z);tracer.trace.distance=length;
    for(let i=0;i<3;i++)this.particle(0,from,{x:d.x*2,y:d.y*2,z:d.z*2},.055+i*.015,.2+i*.08,floor);
    const port=ejection??{x:from.x-d.x*.45,y:from.y-.045,z:from.z-d.z*.45};
    const category=WEAPON_BY_ID.get(weapon||'')?.category;
    const size=category==='shotgun'?.018:category==='sidearm'||category==='smg'?.009:.01;
    this.particle(3,port,{x:-d.z*1.8,y:1.1+Math.random()*.4,z:d.x*1.8},1.6,size,floor);
    this.pools[3].items.at(-1)!.caseLength=category==='sidearm'||category==='smg'?.022:.05;
  }
  explosion(at:Point,radius=8,floor=0) {
    for(let i=0;i<36;i++){
      const angle=Math.random()*Math.PI*2,up=Math.random(),speed=2+Math.random()*radius;
      const v={x:Math.cos(angle)*speed,y:up*speed+2,z:Math.sin(angle)*speed};
      this.particle(2,at,v,2+Math.random()*3,.1+Math.random()*.32,floor);
      if(i<16)this.particle(0,at,{x:v.x*.4,y:v.y*.35,z:v.z*.4},.3+Math.random()*.5,1+Math.random()*2,floor);
      if(i<18)this.particle(1,at,{x:v.x*.15,y:1+up*3,z:v.z*.15},2+Math.random()*4,1+Math.random()*2,floor);
    }
    if(this.dustQueue.length>=12)this.dustQueue.shift();
    this.dustQueue.push({at:{...at},radius,floor,delay:.14});
    const slot=this.lightTime[0]<=this.lightTime[1]?0:1;
    this.lights[slot].position.set(at.x,at.y+1,at.z);this.lightTime[slot]=.3;
  }
  private dust(at:Point,radius:number,floor:number) {
    for(let i=0;i<16;i++){
      const a=i*Math.PI*2/16, speed=1+Math.random()*Math.min(radius,9);
      this.particle(5,{x:at.x,y:floor+.2,z:at.z},{x:Math.cos(a)*speed,y:.25+Math.random()*.4,z:Math.sin(a)*speed},2.5+Math.random()*2,.8+Math.random(),floor);
    }
  }
  demolition(at:Point,radius=4,floor=0) {
    // Structural breakup follows the blast event; it must not create a second fireball.
    for(let i=0;i<28;i++)this.particle(2,{x:at.x+(Math.random()-.5)*radius,y:at.y+(Math.random()-.5)*radius,z:at.z+(Math.random()-.5)*radius},
      {x:(Math.random()-.5)*4,y:Math.random()*3,z:(Math.random()-.5)*4},2+Math.random()*3,.12+Math.random()*.38,floor);
    this.dust(at,radius,floor);
  }
  consume(events:Event[],floor:(x:number,z:number)=>number=flat,surfaceFeedback=true) {
    this.terrain=floor;
    for(let index=0;index<events.length;index++){
      const e=events[index];
      if(!Number.isFinite(e.id)||e.id<=this.lastEvent)continue;
      this.lastEvent=e.id;
      const p={x:e.x,y:e.y??floor(e.x,e.z)+1.3,z:e.z};
      if(['blast','vehicle-explosion','explosion'].includes(e.kind)){
        const ring=this.blastRings.reduce((a,b)=>a.age>=b.age?a:b);
        ring.age=0;ring.mesh.position.set(p.x,p.y+.06,p.z);
      }
      if(e.kind==='shot')this.shot(p,{x:e.toX,y:e.toY??floor(e.toX,e.toZ)+1.2,z:e.toZ},floor(e.x,e.z),e.ejectX!==undefined?{x:e.ejectX,y:e.ejectY!,z:e.ejectZ!}:undefined,e.weapon);
      if(e.kind==='blast'){
        this.ludoImpact.spawn(p,e.radius||11);
        const next=events[index+1];
        // One explosion and one structural event. Never stack a random
        // cloud of boxes over the same localized wall breakup.
        if(!(this.careerDetail && next?.kind==='fracture' && next.id===e.id+1 && next.face))
          this.demolition(p,Math.min(4,e.radius||4),floor(e.x,e.z));
      }
      if(['vehicle-explosion','explosion'].includes(e.kind))this.explosion(p,e.radius||8,floor(e.x,e.z));
      if(e.kind==='hit'&&surfaceFeedback)this.surfaceHit(p,{x:e.nx??0,y:e.ny??1,z:e.nz??0},e.hitKind,floor(e.x,e.z));
      if(e.kind==='blood')this.blood(p,{x:e.toX,y:e.toY??.15,z:e.toZ},Number.isFinite(e.floorY)?e.floorY!:floor(e.x,e.z));
      if(e.kind==='crash'){
        const {debris,dustRadius,kick}=roadCrashVisuals(e.severity,e.radius),ground=floor(e.x,e.z);
        if(dustRadius>0)this.dust(p,dustRadius,ground);
        // Reuse the existing contact solver and GPU slots. A crash used
        // to leave this pool on the generic free-fall path, below the road.
        for(let i=0;i<debris;i++){
          const angle=i*2.39996323+e.id, speed=(1.1+(i%4)*.68)*kick;
          const v={x:Math.cos(angle)*speed,y:(.7+(i%5)*.45)*kick,z:Math.sin(angle)*speed};
          this.particle(2,p,v,1.1+(i%3)*.14,.028+(i%4)*.005,ground).roadDebris=true;
        }
      }
      if(e.kind==='fracture'){
        if(!this.careerDetail || !e.face)this.demolition(p,e.radius||4,floor(e.x,e.z));
        else if(!this.reducedMotion?.matches){
          const base=this.visibleFloor(p.x,p.z,.09);
          wallCourses(p,e.face,e.radius||4,base,e.id,(at,velocity,piece)=>{
            const life=Math.min(10,3.2+piece.wait+fallTime(at.y-base,velocity.y));
            const chip=this.particle(2,at,velocity,life,piece.height,base);
            chip.piece=piece;chip.finish='wall';
          });
        }
      }
    }
  }
  /** Localized spherical breaches in static masonry; collision uses the same cuts. */
  fracture(scene:T.Scene,sections:(Point&{radius:number})[],excluded:T.Object3D[]=[]) {
    this.cuts.forEach(c=>c.set(0,-10000,0,0));
    sections.slice(0,12).forEach((s,i)=>this.cuts[i].set(s.x,s.y,s.z,s.radius));
    const box=new T.Box3(),size=new T.Vector3();
    const visit=(o:T.Object3D)=>{
      if(excluded.includes(o)||o===this.group)return;
      if(o instanceof T.Mesh && !(o instanceof T.SkinnedMesh)) {
        box.setFromObject(o);box.getSize(size);
        if(size.y>4&&sections.some(s=>box.intersectsSphere(new T.Sphere(new T.Vector3(s.x,s.y,s.z),s.radius+.5)))) {
          for(const material of Array.isArray(o.material)?o.material:[o.material]){
            if(this.patched.has(material)||!(material instanceof T.MeshStandardMaterial||material instanceof T.MeshBasicMaterial))continue;
            const compile=material.onBeforeCompile,key=material.customProgramCacheKey;
            this.patched.set(material,{compile,key});
            material.onBeforeCompile=(shader,renderer)=>{
              compile.call(material,shader,renderer);shader.uniforms.tiranaCuts={value:this.cuts};
              shader.vertexShader='varying vec3 vTiranaWorld;\n'+shader.vertexShader;
              shader.vertexShader=shader.vertexShader.replace('#include <worldpos_vertex>',`#include <worldpos_vertex>
                vec4 cutPos=vec4(transformed,1.);
                #ifdef USE_INSTANCING
                cutPos=instanceMatrix*cutPos;
                #endif
                vTiranaWorld=(modelMatrix*cutPos).xyz;`);
              shader.fragmentShader='uniform vec4 tiranaCuts[12]; varying vec3 vTiranaWorld;\n'+shader.fragmentShader;
              shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
                for(int i=0;i<12;i++){if(tiranaCuts[i].w<=0.)continue;
                  float d=distance(vTiranaWorld,tiranaCuts[i].xyz);
                  if(d<tiranaCuts[i].w)discard;
                  diffuseColor.rgb*=mix(.16,1.,smoothstep(tiranaCuts[i].w,tiranaCuts[i].w+.5,d));}`);
            };
            material.customProgramCacheKey=()=>key.call(material)+'-tirana-breach-v1';material.needsUpdate=true;
          }
        }
      }
      for(const child of o.children)visit(child);
    };visit(scene);
  }
  update(dt:number,camera:T.Camera,fires:Point[]=[],missiles:(Point&{id?:number;direction?:Point})[]=[],battery=false) {
    if(!Number.isFinite(dt)||dt<=0)return;
    const reduced=!!this.reducedMotion?.matches;
    for(const ring of this.blastRings){
      ring.age+=dt;
      const frame=battery||reduced?null:arcadeBlastFrame(ring.age);
      ring.mesh.visible=!!frame;
      if(frame){ring.mesh.scale.setScalar(frame.scale);ring.mesh.material.opacity=frame.opacity;}
    }
    for(let i=this.dustQueue.length-1;i>=0;i--){const q=this.dustQueue[i];q.delay-=dt;if(q.delay<=0){if(q.delay> -4.5)this.dust(q.at,q.radius,q.floor);this.dustQueue.splice(i,1);}}
    const ids=new Set<number>();
    for(const [index,missile]of missiles.slice(0,8).entries()){
      const d=missile.direction??{x:0,y:0,z:0};
      const at={...missile,x:missile.x-d.x*.84,y:missile.y-d.y*.84,z:missile.z-d.z*.84};
      const id=at.id??index;ids.add(id);const previous=this.trails.get(id);
      if(previous){
        const distance=Math.hypot(at.x-previous.x,at.y-previous.y,at.z-previous.z),count=Math.min(battery?6:14,Math.floor(distance/.7));
        for(let i=0;i<count;i++){const t=(i+1)/Math.max(1,count);this.particle(1,{x:previous.x+(at.x-previous.x)*t,y:previous.y+(at.y-previous.y)*t,z:previous.z+(at.z-previous.z)*t},{x:.25,y:.2,z:.1},1.1,.18,at.y-200);}
        if(count)this.trails.set(id,{...at});
      }else this.trails.set(id,{...at});
    }
    for(const id of this.trails.keys())if(!ids.has(id))this.trails.delete(id);
    this.ludoImpact.update(dt);
    this.emission+=dt;
    if(this.emission>.075){this.emission=0;
      for(const at of fires.slice(0,battery?4:8)){
        this.particle(0,{x:at.x+(Math.random()-.5)*.54,y:at.y+.32,z:at.z+(Math.random()-.5)*.54},
          {x:.12,y:1.4,z:0},.65,.48+Math.random()*.38,at.y-1).flame=true;
        this.particle(1,{x:at.x,y:at.y+.88,z:at.z},{x:.25,y:1.6,z:0},3.3,.72,at.y-1);
      }

    }
    for(let k=0;k<this.pools.length;k++){
      const pool=this.pools[k];
      if((k===6||k===2&&this.careerDetail)&&pool.items.length)this.viewRotation.copy(camera.quaternion).invert();
      for(let i=pool.items.length-1;i>=0;i--){
        const p=pool.items[i];
        let step=p.rendered||p.finish||k===3||k===6?dt:0;
        p.age+=step;
        if(p.piece)step=Math.max(0,Math.min(step,p.age-p.piece.wait));
        if(reduced&&(p.finish||p.roadDebris||k===6)&&!p.settled)p.age=p.life;
        // Visibility only limits GPU submissions. Every live slot ages, including
        // particles omitted by battery mode, so hidden effects cannot accumulate.
        p.rendered=true;
        if(p.age>=p.life){
          if(k===6&&p.landing&&(!reduced||p.landing.primary)){
            const {x,z,slopeX,slopeZ}=p.landing;
            this.bloodMarks.add(x,p.floor,z,p.size*3,p.spin,slopeX,slopeZ);
          }
          pool.items.splice(i,1);pool.free.push(p);continue;
        }
        if(p.settled)continue;
        if(k===3||p.roadDebris||p.finish&&(k===2||k===7)){
          this.advanceFragment(p,step,reduced);
          continue;
        }
        if(k===1||k===5&&!p.finish){const blend=1-Math.exp(-step*.25);p.v.x+=(.22-p.v.x)*blend;p.v.z+=(.12-p.v.z)*blend;}
        if(k!==4){p.p.addScaledVector(p.v,step);if(k===2||k===6){p.p.y-=4.905*step*step;p.v.y-=9.81*step;if(k!==6)p.spin+=step*5;}}
        if(k===2)p.v.multiplyScalar(Math.exp(-step*.22));
        if(k===2&&p.p.y<p.floor+.03){p.p.y=p.floor+.03;p.v.y=Math.abs(p.v.y)*.22;p.v.x*=.7;p.v.z*=.7;}
      }
      const budget=battery?Math.ceil(pool.capacity*.55):pool.capacity,range=k===7?(battery?40:75):k===6?(battery?40:75):k===3?(battery?35:65):(battery?160:300);
      let count=0;
      for(let i=pool.items.length-1;i>=0&&count<budget;i--){
        const p=pool.items[i],t=Math.min(1,p.age/p.life);
        if(p.p.distanceToSquared(camera.position)>range*range)continue;
        this.transform.position.copy(p.p);
        this.transform.quaternion.copy(camera.quaternion);
        if(k===0)this.flamePhase.setX(count,p.flame?1+p.spin+t*6:0);
        if(p.piece)placeMasonry(this.transform,p.piece,p.age,p.fragment?.phase,p.fragment?.remaining??-1,p.floor);
        else if(p.flame)this.transform.scale.set(p.size*(1-.52*t),p.size*(1.95-.4*t),1);
        else if(k<2||k===5)this.transform.scale.setScalar(p.settled?p.size:p.size*(1+t*(k===0?1.3:2.5)));
        else if(k===3){
          const tilt=p.settled?0:p.fragment?.phase==='roll'?p.fragment.remaining/rollDuration:1;
          this.transform.rotation.set(Math.sin(p.spin)*tilt,p.spin*.7,Math.cos(p.spin)*tilt);
          this.transform.scale.set(p.size*1.35,p.size*1.35,p.caseLength??p.size*2.8);
        }
        else if(k===6){
          // Project motion into the view plane. The soft cue rounds out
          // near the apex and follows the arc without adding trail meshes.
          const v=this.velocity.copy(p.v).applyQuaternion(this.viewRotation);
          const stretch=1+Math.min(.95,Math.hypot(v.x,v.y)*.23);
          this.transform.rotateZ(Math.atan2(-v.x,v.y));
          this.transform.scale.set(p.size/Math.sqrt(stretch),p.size*stretch,1);
        }
        else if(k===4){
          const span=tracerSpan(p.trace!.distance,Math.max(p.age,Math.min(dt,p.life,1/60)));this.trailDirection.copy(p.v).normalize();
          this.transform.position.copy(p.trace!.from).addScaledVector(this.trailDirection,span.center);
          this.transform.quaternion.setFromUnitVectors(this.trailUp,this.trailDirection);
          this.transform.scale.set(p.size,p.size,span.length);
        }
        else if(this.careerDetail && k===2 && p.finish==='car' && t<.38 && !p.settled){
          // Reuse the four moving slivers, with brief velocity-aligned
          // highlights. The analytic bounce and impact location do not change.
          const v=this.velocity.copy(p.v).applyQuaternion(this.viewRotation);
          const length=Math.min(3.6,Math.hypot(v.x,v.y)*1.7);
          const heat=1-t/.38;
          this.transform.rotateZ(Math.atan2(v.y,v.x));
          this.transform.scale.set(p.size*(1.45+length*heat),p.size*.72,p.size*.26);
        }
        else if(p.finish||p.roadDebris){
          if(p.settled)this.transform.rotation.set(-Math.PI/2,0,p.spin);
          else this.transform.rotation.set(p.spin,p.spin*.7,p.spin*.3);
          const sliver=p.roadDebris||p.finish==='car'||p.finish==='glass';
          this.transform.scale.set(p.size*(sliver?1.45:1),p.size*.72,p.size*(sliver?.26:.7));
        }
        else{this.transform.rotation.set(p.spin,p.spin*.7,p.spin*.3);this.transform.scale.setScalar(p.size);}
        if(!p.piece)this.transform.updateMatrix();
        pool.mesh.setMatrixAt(count,this.transform.matrix);
        if(p.finish){
          const style=finishes[p.finish];
          this.color.set(k===2||k===7?style.chip:style.haze);
          if(p.piece)this.color.multiplyScalar(p.piece.shade);
          if(this.careerDetail&&p.finish==='car'&&k===2&&!p.settled&&t<.38){
            const heat=1-t/.38;
            this.color.r+=heat*2.4;this.color.g+=heat*.82;this.color.b*=1-.72*heat;
          }
        }else this.color.set(k===0?(t<.25?0xffedbc:t<.65?0xffa336:0xb13912):k===1?0x555559:k===2?0x82796b:k===3?0xe4b858:k===5?0xa79a84:k===6?0xb72a36:0xffd794);
        const alpha=p.piece?Math.min(1,p.life-p.age):k===3?Math.min(1,(1-t)*3):k===6?1-.45*t:k===4?Math.max(.3,1-t):(1-t)*(k===1||k===5?.45:k===7?.78:1);
        pool.mesh.setColorAt(count,this.color);pool.alpha.setX(count,alpha);count++;
      }
      if(k===0 && count)this.flamePhase.needsUpdate=true;
      pool.mesh.count=count;
      if(this.careerDetail){
        pool.mesh.visible=count>0;
        if(!count)continue;
        for(const attr of [pool.mesh.instanceMatrix,pool.mesh.instanceColor,pool.alpha]){
          if(!attr)continue;
          attr.clearUpdateRanges();attr.addUpdateRange(0,count*attr.itemSize);
        }
      }
      pool.mesh.instanceMatrix.needsUpdate=true;if(pool.mesh.instanceColor)pool.mesh.instanceColor.needsUpdate=true;pool.alpha.needsUpdate=true;
    }
    this.bloodMarks.update(dt,camera,battery);
    this.lights.forEach((l,i)=>{this.lightTime[i]=Math.max(0,this.lightTime[i]-dt);l.intensity=battery?0:this.lightTime[i]*120;});
  }
  private restoreMaterials() {
    for(const [m,saved]of this.patched){m.onBeforeCompile=saved.compile;m.customProgramCacheKey=saved.key;m.needsUpdate=true;}
    this.patched.clear();
  }
  reset() {
    for(const ring of this.blastRings){ring.age=Infinity;ring.mesh.visible=false;}
    this.ludoImpact.reset();
    this.lastEvent=0;this.emission=0;this.trails.clear();this.dustQueue=[];this.terrain=flat;
    this.pools.forEach(p=>{p.free.push(...p.items);p.items.length=0;p.mesh.count=0;});this.bloodMarks.reset();this.cuts.forEach(c=>c.set(0,-10000,0,0));
    this.lightTime=[0,0];this.lights.forEach(l=>l.intensity=0);this.restoreMaterials();
  }
  dispose() {
    for(const {mesh} of this.blastRings)mesh.material.dispose();
    this.blastRingGeometry.dispose();
    this.reset();this.ludoImpact.dispose();this.bloodMarks.dispose();this.group.removeFromParent();for(const p of this.pools){p.mesh.dispose();p.mesh.geometry.dispose();(p.mesh.material as T.Material).dispose();}
  }
}
