import * as T from 'three';
import type { Racer } from './simulation.mjs';
import {racingRearWheelContacts} from './raceWetContact.mjs';
import {landingPuffCount,landingPuffPose} from './landingTyreVfx.mjs';
import {rollingKart} from './KartMotion';
const COUNT = 192;
type SmokeKind = 0 | 1 | 2; // contact haze, hot exhaust, damaged engine
const amount=(x:number,min:number,max:number)=>Math.max(min,Math.min(max,x));
const finite=(x:number|undefined,fallback=0)=>Number.isFinite(x)?x!:fallback;
const electric=new Set(['photon','vortex','aegis','ion-02','forge-06']);
/** Arcade visual cues only; no change to terrain, forces or state. */
export function kartSmokeCue(r:Racer,reduced=false):{kind:SmokeKind,rate:number}|null{
  if(r.retired||r.finished||r.disconnected||rollingKart(r)||r.airborne)return null;
  if(![r.x,r.z,r.yaw,r.speed].every(Number.isFinite))return null;
  const speed=Math.abs(r.speed), yaw=finite(r.yaw), lateral=speed*Math.abs(Math.sin(finite(r.velocityYaw,yaw)-yaw));
  const sliding=r.drifting&&speed>7;
  const lockup=r.braking&&finite(r.acceleration)<-13&&speed>6;
  const boosted=r.speed>3&&!r.braking&&(r.boosting===true||
    finite(r.throttle)>.1&&(finite(r.turbo)>0||r.input?.boost&&finite(r.boost)>1));
  const scale=reduced?.35:1;
  if(sliding||lockup)return {kind:0,rate:(sliding?14+amount(lateral*2,0,19):12+amount((-finite(r.acceleration)-13)*.7,0,13))*scale};
  if(finite(r.health,100)<25)return {kind:2,rate:(6+amount((25-r.health)*.29,0,7))*scale};
  if(boosted&&!electric.has(r.kartId))return {kind:1,rate:18*scale};
  return null;
}
/** One GPU draw, bounded storage, no meshes or textures allocated per frame. */
export class TyreSmoke {
  private positions = new Float32Array(COUNT * 3);
  private alpha = new Float32Array(COUNT);
  private size = new Float32Array(COUNT);
  private age = new Float32Array(COUNT).fill(10);
  private velocity = new Float32Array(COUNT * 3);
  private kind = new Float32Array(COUNT);
  private seeds = Float32Array.from({length: COUNT}, (_,i) => ((i*31+7)%127)/127);
  private cursor = 0;
  private airborne = new Set<string>();
  private rolling = new Set<string>();
  private electricBoost = new Set<string>();
  private landing = new Uint8Array(COUNT);
  private credits = new Map<string, number>();
  private wetCredits = new Map<string,[number,number]>();
  private wetTyres = new Map<string,number>();
  private geometry = new T.BufferGeometry();
  private material = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { pixelScale: { value: 500 } },
    vertexShader: `attribute float opacity; attribute float size; attribute float kind; attribute float seed;
      varying float a; varying float e; varying float noiseSeed;
      uniform float pixelScale;
      void main(){a=opacity;e=kind;noiseSeed=seed;vec4 p=modelViewMatrix*vec4(position,1.);
      gl_PointSize=clamp(size*pixelScale/max(1.,-p.z),1.,90.);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `varying float a; varying float e; varying float noiseSeed;
      void main(){if(a<=0.)discard; vec2 p=gl_PointCoord*2.-1.;
      float t=noiseSeed*6.283;vec2 q=vec2(cos(t)*p.x-sin(t)*p.y,sin(t)*p.x+cos(t)*p.y);
      if(e>2.5){
       float edge=1.-smoothstep(.05,1.,length(q*vec2(.66,1.5)));
       gl_FragColor=vec4(vec3(.84,.84,.81),a*edge*edge);return;
      }
      float wisps=.83+.11*sin(q.x*14.+q.y*8.+t)+.06*sin(q.y*17.-q.x*12.+t*2.);
      float edge=1.-smoothstep(.08,1.,length(q*vec2(1.,1.12))+.14*(1.-wisps));
      vec3 color=e>1.5?vec3(.25,.27,.28):e>.5?vec3(.51,.59,.63):vec3(.72,.73,.73);
      gl_FragColor=vec4(color,a*edge*edge*wisps);}`
  });
  readonly mesh: T.Points;
  constructor(private reducedMotion = false) {
    this.geometry.setAttribute('kind', new T.BufferAttribute(this.kind, 1).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('seed', new T.BufferAttribute(this.seeds, 1));
    this.geometry.setAttribute(
      'position',
      new T.BufferAttribute(this.positions, 3).setUsage(T.DynamicDrawUsage)
    );
    this.geometry.setAttribute(
      'opacity',
      new T.BufferAttribute(this.alpha, 1).setUsage(T.DynamicDrawUsage)
    );
    this.geometry.setAttribute(
      'size',
      new T.BufferAttribute(this.size, 1).setUsage(T.DynamicDrawUsage)
    );
    this.mesh = new T.Points(this.geometry, this.material);
    this.mesh.frustumCulled = false;
  }
  update(dt: number, racers: Racer[], wetSurface?:(x:number,z:number)=>number) {
    if (!(dt > 0)) return;
    dt = Math.min(dt, 0.1);
    const present = new Set(racers.map((r) => r.id));
    for (const id of this.credits.keys())
      if (!present.has(id)) this.credits.delete(id);
    for(const id of this.wetCredits.keys())if(!wetSurface||!present.has(id)){
      this.wetCredits.delete(id);this.wetTyres.delete(id);
    }
    for (const id of this.airborne)
      if (!present.has(id)) this.airborne.delete(id);
    for (const id of this.rolling)
      if (!present.has(id)) this.rolling.delete(id);
    for (const id of this.electricBoost)
      if (!present.has(id)) this.electricBoost.delete(id);
    for (const r of racers) {
      if(rollingKart(r)){
        this.rolling.add(r.id);
        this.airborne.delete(r.id);
        this.wetCredits.delete(r.id);this.wetTyres.delete(r.id);
        continue;
      }
      // Consume the transition once, even on repeated network snapshots.
      // A wet landing uses the normal splash below instead of dry smoke.
      const recovered=this.rolling.delete(r.id);
      const dust=recovered&&!r.airborne&&!r.disconnected&&!r.finished&&!r.retired&&
        !this.reducedMotion&&r.speed>4&&[r.x,r.z,r.yaw].every(Number.isFinite)&&
        (!wetSurface||wetSurface(r.x,r.z)<.39);
      const count = dust?4:landingPuffCount(this.airborne.has(r.id), r, this.reducedMotion);
      const wheels=wetSurface&&racingRearWheelContacts(r);
      if (r.airborne === true) this.airborne.add(r.id);
      else this.airborne.delete(r.id);
      for (let j = 0; j < count; j++) {
        const i = this.cursor++ % COUNT, k = i * 3;
        const [x,y,z,vx,vy,vz] = landingPuffPose(r,j);
        const patch=wheels?.[j%2];
        // A regular landing should raise dry dust only at a dry contact.
        // Keep the wet-wheel splash, including its original particle seed,
        // rather than adding a grey dust plume through the puddle.
        if(!dust&&wetSurface&&wetSurface(patch?.x??x,patch?.z??z)>.39){
          this.age[i]=10;this.landing[i]=0;
          continue;
        }
        this.positions[k]=x; this.positions[k+1]=y; this.positions[k+2]=z;
        this.velocity[k]=vx; this.velocity[k+1]=vy; this.velocity[k+2]=vz;
        this.kind[i]=0; this.landing[i]=1; this.age[i]=0;
      }
      let wet=0;
      if(wetSurface&&wheels){
        let amounts=this.wetCredits.get(r.id);
        if(!amounts){amounts=[0,0];this.wetCredits.set(r.id,amounts);}
        const old=this.wetTyres.get(r.id)||0,sin=Math.sin(r.yaw),cos=Math.cos(r.yaw);
        const speed=Math.abs(r.speed),travel=r.speed>=0?1:-1;
        for(let j=0;j<wheels.length;j++){
          const {x,z,side}=wheels[j],depth=wetSurface(x,z);
          if(!(depth>.39)){amounts[j]=0;continue;}
          const bit=1<<j;
          wet|=bit;
          const entersDeep=(old&bit)===0&&depth>.61;
          const credit=amounts[j]+dt*(5+Math.min(20,speed*.49))*depth*(this.reducedMotion?.32:1);
          const shots=Math.min(this.reducedMotion?1:3,Math.floor(credit));
          amounts[j]=credit-Math.floor(credit);
          for(let q=0;q<Math.max(shots,entersDeep&&!this.reducedMotion?2:0);q++){
            const i=this.cursor++%COUNT,k=i*3,seed=this.seeds[i];
            this.kind[i]=3;this.landing[i]=0;this.age[i]=0;
            this.positions[k]=x;this.positions[k+1]=finite(r.groundY)+.09;this.positions[k+2]=z;
            const outside=side*(.55+speed*.04+seed*.7),behind=travel*(.45+speed*.08);
            this.velocity[k]=cos*outside-sin*behind;
            this.velocity[k+1]=.85+speed*.024+seed*.6;
            this.velocity[k+2]=-sin*outside-cos*behind;
          }
        }
        this.wetTyres.set(r.id,wet);
      }else if(this.wetCredits.has(r.id)){
        this.wetCredits.delete(r.id);this.wetTyres.delete(r.id);
      }
      const normalCue=kartSmokeCue(r,this.reducedMotion);
      // Electric torque produces one short pair of rear tyre puffs at
      // boost onset. A held boost must never emit a continuous exhaust.
      const torque=r.boosting===true&&electric.has(r.kartId)&&r.speed>3&&r.throttle>.1&&
        !r.airborne&&!r.braking&&!r.retired&&!r.finished&&!r.disconnected&&!(r.rollTime>0)&&
        [r.x,r.z,r.yaw,r.speed].every(Number.isFinite);
      const puff=torque&&!this.electricBoost.has(r.id)&&!normalCue&&!wet&&!this.reducedMotion;
      if(torque)this.electricBoost.add(r.id);
      else this.electricBoost.delete(r.id);
      const cue=puff?{kind:0,rate:0}:wet&&normalCue?.kind===0?null:normalCue;
      let credit=puff?2:cue?(this.credits.get(r.id)||0)+dt*cue.rate:0;
      while(cue&&credit>=1){
        credit--;
        const i=this.cursor++%COUNT, side=i%2?1:-1, k=i*3;
        const sin=Math.sin(r.yaw),cos=Math.cos(r.yaw);
        const halfTrack=amount(finite(r.bodyWidth,1.48)*.43,.38,.82);
        const halfLength=amount(finite(r.bodyLength,2)*.5,.7,1.5);
        const contact=cue.kind===0;
        const mountX=contact?side*halfTrack:halfTrack*(cue.kind===1?.46:.36);
        const mountZ=halfLength*(contact?.60:cue.kind===1?.91:.51);
        this.kind[i]=cue.kind;this.landing[i]=0;this.age[i]=0;
        this.positions[k]=r.x+cos*mountX-sin*mountZ;
        // Particles sit on the road for tyre contact, not on chassis travel.
        this.positions[k+1]=finite(r.groundY)+finite(r.jumpHeight)+(contact?.06:cue.kind===1?.44:.47);
        this.positions[k+2]=r.z-sin*mountX-cos*mountZ;
        const movement=finite(r.velocityYaw,r.yaw),speed=amount(r.speed,-75,75),spread=.35+this.seeds[i]*.4;
        this.velocity[k]=-Math.sin(movement)*speed*.046+cos*side*spread;
        this.velocity[k+1]=(contact?.28:cue.kind===1?.43:.66)+this.seeds[i]*.24;
        this.velocity[k+2]=-Math.cos(movement)*speed*.046-sin*side*spread;
      }
      this.credits.set(r.id, credit);
    }
    for (let i = 0; i < COUNT; i++) {
      this.age[i] += dt;
      const age = this.age[i],
        k = i * 3;
      const isLanding=this.landing[i]===1, damage=this.kind[i]===2, spray=this.kind[i]===3;
      const life=spray?.28+this.seeds[i]*.12:isLanding?.48:damage?1.42:.92+this.seeds[i]*.30;
      this.alpha[i]=age<life?Math.min(1,age*(spray?40:isLanding?24:12))*(1-age/life)*(spray?.64:isLanding?.60:damage?.49:.36):0;
      this.size[i]=(spray?.06:isLanding?.18:damage?.20:.15)+Math.min(age,life)*(spray?.39:isLanding?1.1:damage?.64:.77);
      if(spray&&age<life)this.velocity[k+1]-=6.3*dt;
      if (this.alpha[i] > 0)
        for (let j = 0; j < 3; j++)
          this.positions[k + j] += this.velocity[k + j] * dt;
    }
    for (const key of ['position', 'opacity', 'size', 'kind'])
      this.geometry.attributes[key].needsUpdate = true;
  }
  clear() {
    this.age.fill(10);
    this.alpha.fill(0);
    this.geometry.attributes.opacity.needsUpdate = true;
    this.credits.clear();this.wetCredits.clear();this.wetTyres.clear();
    this.airborne.clear();this.rolling.clear();this.electricBoost.clear();
  }
  dispose() {
    this.mesh.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
