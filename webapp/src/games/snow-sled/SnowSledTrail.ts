import * as T from 'three';

/** A host-owned bounded visual layer. Tracks are not a second collision surface. */
export interface SnowTrailRider {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  grounded: boolean;
  brake?: number;
  slip?: number;
  landing?: number;
}
export type SnowHeightAt = (x: number, z: number) => number | null;
const clamp = (x: number, min: number, max: number) => Math.max(min, Math.min(max, x));
const finite = (...v: number[]) => v.every(Number.isFinite);
const STEP = .20, MAX_STEP = 2.8, RUNNER_HALF = .22;
const EDGE = [-.055, -.034, 0, .034, .055];
const TINT = [[.76,.85,.92], [.39,.50,.61], [.31,.41,.53], [.44,.56,.67], [.78,.86,.93]];
const OPACITY = [0, .23, .34, .23, 0];
const VERTICES = 20; // two runners, two cross sections, five vertices per section
const INDICES = 48;
interface Anchor { x: number; z: number; yaw: number; emitCarry: number; lastLanding: number; }
interface Flake { x:number;y:number;z:number;vx:number;vy:number;vz:number;life:number;maxLife:number;size:number; }

export class SnowSledTrail {
  readonly group = new T.Group();
  private readonly geometry = new T.BufferGeometry();
  private readonly sprayGeometry = new T.BufferGeometry();
  private readonly positions: Float32Array;
  private readonly colors: Float32Array;
  private readonly ages: Float32Array;
  private readonly flakes: Flake[] = [];
  private readonly flakePos: Float32Array;
  private readonly flakeAlpha: Float32Array;
  private readonly flakeSize: Float32Array;
  private readonly marks: T.Mesh;
  private readonly spray: T.Points;
  private readonly markMaterial: T.MeshBasicMaterial;
  private readonly sprayMaterial: T.ShaderMaterial;
  private readonly anchors = new Map<string, Anchor>();
  private capacity: number;
  private sprayCapacity: number;
  private ttl: number;
  private cursor=0;
  private count=0;
  private disposed=false;
  private seed=0x638315a;
  constructor(options: { maxSegments?: number; maxParticles?: number; seconds?: number; pixelRatio?: number }={}) {
    this.capacity=Math.floor(clamp(options.maxSegments ?? 650,32,1400));
    this.sprayCapacity=Math.floor(clamp(options.maxParticles ?? 256,0,512));
    this.ttl=clamp(options.seconds ?? 18,3,60);
    this.positions=new Float32Array(this.capacity*VERTICES*3);
    this.colors=new Float32Array(this.capacity*VERTICES*4);
    this.ages=new Float32Array(this.capacity).fill(Infinity);
    const indices=new Uint16Array(this.capacity*INDICES);
    for(let seg=0;seg<this.capacity;seg++) for(let runner=0;runner<2;runner++) for(let j=0;j<4;j++) {
      const a=seg*VERTICES+runner*10+j,b=a+5,k=seg*INDICES+runner*24+j*6;
      indices.set([a,b,a+1,a+1,b,b+1],k);
    }
    this.geometry.setAttribute('position',new T.BufferAttribute(this.positions,3).setUsage(T.DynamicDrawUsage));
    this.geometry.setAttribute('color',new T.BufferAttribute(this.colors,4).setUsage(T.DynamicDrawUsage));
    this.geometry.setIndex(new T.BufferAttribute(indices,1));
    this.geometry.setDrawRange(0,0);
    this.markMaterial=new T.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:T.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    this.marks=new T.Mesh(this.geometry,this.markMaterial);
    this.marks.name='Sled runner marks'; this.marks.renderOrder=2; this.marks.frustumCulled=false;
    this.flakePos=new Float32Array(this.sprayCapacity*3);
    this.flakeAlpha=new Float32Array(this.sprayCapacity);
    this.flakeSize=new Float32Array(this.sprayCapacity);
    this.sprayGeometry.setAttribute('position',new T.BufferAttribute(this.flakePos,3).setUsage(T.DynamicDrawUsage));
    this.sprayGeometry.setAttribute('opacityFactor',new T.BufferAttribute(this.flakeAlpha,1).setUsage(T.DynamicDrawUsage));
    this.sprayGeometry.setAttribute('sizeMetres',new T.BufferAttribute(this.flakeSize,1).setUsage(T.DynamicDrawUsage));
    this.sprayGeometry.setDrawRange(0,0);
    this.sprayMaterial=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{pixelRatio:{value:clamp(options.pixelRatio??1,1,2)}},
      vertexShader:`attribute float opacityFactor; attribute float sizeMetres; varying float vAlpha; uniform float pixelRatio;
        void main(){vec4 eye=modelViewMatrix*vec4(position,1.0);vAlpha=opacityFactor;gl_Position=projectionMatrix*eye;
          gl_PointSize=clamp(sizeMetres*projectionMatrix[1][1]*240.0*pixelRatio/max(1.0,-eye.z),1.0,24.0);}`,
      fragmentShader:`varying float vAlpha; void main(){float r=length(gl_PointCoord-.5)*2.;
        float edge=1.-smoothstep(.17,1.,r); if(edge<.008)discard;gl_FragColor=vec4(.84,.91,.97,vAlpha*edge);}`});
    this.spray=new T.Points(this.sprayGeometry,this.sprayMaterial);
    this.spray.name='Displaced powder'; this.spray.frustumCulled=false; this.spray.renderOrder=3;
    this.group.name='Winter sports trail layer';this.group.add(this.marks,this.spray);
  }
  private random(){this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;return this.seed/4294967296;}
  private validSection(x:number,z:number,yaw:number,heightAt:SnowHeightAt) {
    const cs=Math.cos(yaw),sn=Math.sin(yaw), values:number[]=[];
    for (const centre of [-RUNNER_HALF,RUNNER_HALF]) for(const e of EDGE) {
      const px=x+cs*(centre+e),pz=z-sn*(centre+e),py=heightAt(px,pz);
      if(py===null||!finite(px,py,pz))return null;
      values.push(px,py+.008,pz);
    }
    return values;
  }
  private segment(ax:number,az:number,ayaw:number,bx:number,bz:number,byaw:number,height:SnowHeightAt) {
    const a=this.validSection(ax,az,ayaw,height),b=this.validSection(bx,bz,byaw,height);
    if(!a||!b)return false;
    const idx=this.cursor; const order=[...a.slice(0,15),...b.slice(0,15),...a.slice(15),...b.slice(15)];
    this.positions.set(order,idx*VERTICES*3);this.ages[idx]=0;
    for(let v=0;v<VERTICES;v++){let j=v%5,k=(idx*VERTICES+v)*4;this.colors.set([...TINT[j],OPACITY[j]],k);}
    this.cursor=(idx+1)%this.capacity;this.count=Math.min(this.capacity,this.count+1);
    this.geometry.setDrawRange(0,this.count*INDICES);return true;
  }
  private emit(r:SnowTrailRider,n:number,heightAt:SnowHeightAt) {
    // Use the physical runner spacing and trail behind the direction of motion.
    const fy=heightAt(r.x,r.z);if(fy===null||!Number.isFinite(fy))return;
    for(let i=0;i<n&&this.flakes.length<this.sprayCapacity;i++){
      const side=this.random()<.5?-1:1, lat=side*(RUNNER_HALF+this.random()*.055),cs=Math.cos(r.yaw),sn=Math.sin(r.yaw);
      const along=-.54-this.random()*.14;
      const impact=clamp(r.landing??0,0,1),energy=clamp(r.speed/18,0,1);
      const life=.30+this.random()*.52,spread=(.55+energy*.95+clamp(Math.abs(r.slip??0),0,1))*(.6+this.random());
      this.flakes.push({x:r.x+cs*lat+sn*along,y:fy+.044,z:r.z-sn*lat+cs*along,
        vx:cs*spread*side-sn*(.5+energy*1.9),vy:.5+this.random()*(1.5+impact*2.1),vz:-sn*spread*side-cs*(.5+energy*1.9),life,maxLife:life,size:.035+this.random()*.11});
    }
  }
  update(riders: readonly SnowTrailRider[],dt:number,heightAt:SnowHeightAt) {
    if(this.disposed||!Number.isFinite(dt)||dt<=0)return;const delta=clamp(dt,0,.05);
    for(let i=0;i<this.count;i++) {
      this.ages[i]+=delta;const fade=clamp((this.ttl-this.ages[i])/Math.min(4,this.ttl*.4),0,1);
      for(let v=0;v<VERTICES;v++)this.colors[(i*VERTICES+v)*4+3]=OPACITY[v%5]*fade;
    }
    const active=new Set<string>();
    for(const r of riders) {
      if(!r.id||active.has(r.id)||!finite(r.x,r.z,r.yaw,r.speed))continue;
      active.add(r.id);let prev=this.anchors.get(r.id);
      if(!r.grounded||r.speed<.3){this.anchors.delete(r.id);continue;}
      if(!prev)prev={x:r.x,z:r.z,yaw:r.yaw,emitCarry:0,lastLanding:0};
      const travel=Math.hypot(r.x-prev.x,r.z-prev.z);
      if(travel>MAX_STEP){prev={x:r.x,z:r.z,yaw:r.yaw,emitCarry:0,lastLanding:0};}
      else if(travel>=STEP) {
        const n=Math.min(14,Math.floor(travel/STEP)),end={x:r.x,z:r.z,yaw:r.yaw};
        const angle=Math.atan2(Math.sin(end.yaw-prev.yaw),Math.cos(end.yaw-prev.yaw));
        const origin={...prev}; let last=origin;
        for(let k=1;k<=n;k++){
          const t=k*STEP/travel,next={x:origin.x+(end.x-origin.x)*t,z:origin.z+(end.z-origin.z)*t,yaw:origin.yaw+angle*t,emitCarry:0,lastLanding:0};
          this.segment(last.x,last.z,last.yaw,next.x,next.z,next.yaw,heightAt);last=next;
        }
        prev.x=last.x;prev.z=last.z;prev.yaw=last.yaw;
      }
      const speed=clamp(r.speed,0,40),brake=clamp(r.brake??0,0,1),slip=clamp(Math.abs(r.slip??0),0,1),landing=clamp(r.landing??0,0,1);
      prev.emitCarry+=delta*(speed*.65+brake*10+slip*12);
      const burst=landing>.1&&prev.lastLanding<=.1?Math.round(landing*10):0;
      const qty=Math.min(12,Math.floor(prev.emitCarry)+burst);prev.emitCarry-=Math.floor(prev.emitCarry);prev.lastLanding=landing;
      if(qty)this.emit(r,qty,heightAt);
      this.anchors.set(r.id,prev);
    }
    for(const key of this.anchors.keys())if(!active.has(key))this.anchors.delete(key);
    let i=0;
    for(let j=this.flakes.length-1;j>=0;j--){const f=this.flakes[j];f.life-=delta;f.vy-=9.81*delta;f.x+=f.vx*delta;f.y+=f.vy*delta;f.z+=f.vz*delta;
      const y=heightAt(f.x,f.z);if(f.life<=0||y===null||!finite(y)||f.y<y){this.flakes[j]=this.flakes[this.flakes.length-1];this.flakes.pop();}}
    for(const f of this.flakes){const k=i*3;this.flakePos.set([f.x,f.y,f.z],k);this.flakeAlpha[i]=clamp(f.life/f.maxLife,0,1)*.65;this.flakeSize[i]=f.size;i++;}
    this.sprayGeometry.setDrawRange(0,i);
    for(const name of ['position','color'])this.geometry.getAttribute(name).needsUpdate=true;
    for(const name of ['position','opacityFactor','sizeMetres'])this.sprayGeometry.getAttribute(name).needsUpdate=true;
  }
  reset(){if(this.disposed)return;this.cursor=0;this.count=0;this.ages.fill(Infinity);this.geometry.setDrawRange(0,0);this.sprayGeometry.setDrawRange(0,0);this.flakes.length=0;this.anchors.clear();}
  dispose(){if(this.disposed)return;this.reset();this.disposed=true;this.group.removeFromParent();this.geometry.dispose();this.markMaterial.dispose();this.sprayGeometry.dispose();this.sprayMaterial.dispose();}
}
