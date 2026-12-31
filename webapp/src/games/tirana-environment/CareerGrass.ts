import * as T from 'three';
import {GrassFootprints,GRASS_CONTACTS,type GrassFeet} from './grassFootprints.mjs';

type Point={x:number;z:number};
const STEP=.44, RADIUS=6.8, REFRESH=.85, SIDE=7;
const CAPACITY=(Math.ceil(2*RADIUS/STEP)+2)**2;

// Each little crown has three differently lit blades around a common
// root. The entire lawn shares one prototype and its per-blade data.
function tuft(){
  const geo=new T.InstancedBufferGeometry();
  const positions:number[]=[],colors:number[]=[],normals:number[]=[],indices:number[]=[];
  let seed=621;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
  for(let i=0;i<SIDE*SIDE;i++){
    const x=((i%SIDE+random())/SIDE-.5)*STEP;
    const z=((Math.floor(i/SIDE)+random())/SIDE-.5)*STEP;
    const angle=random()*Math.PI*2,width=.006+random()*.003;
    const height=.104+random()*.048,light=.81+random()*.36,straw=random()**4;
    const k=positions.length/3;
    for(let leaf=0;leaf<3;leaf++){
      const a=angle+leaf*(Math.PI*2/3);
      const b=a+Math.PI/3+(random()-.5)*1.04;
      const reach=.022+random()*.072,c=Math.cos(b),s=Math.sin(b);
      positions.push(x+Math.cos(a)*width,0,z+Math.sin(a)*width,
        x+c*reach,height*(.67+random()*.44),z+s*reach);
      normals.push(0,1,0,c*.4,1,s*.4);
      const tip=light*(.83+.37*random());
      colors.push(.022,.051,.014,(.163+.152*straw)*tip,.313*tip,(.063+.023*straw)*tip);
      indices.push(k+leaf*2,k+leaf*2+1,k+((leaf+1)%3)*2);
    }
  }
  geo.setIndex(indices);
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geo.instanceCount=0;
  return geo;
}

const bend=/* glsl */`
  vec2 east = grassBasis;
  vec2 offset = mat2(east,vec2(-east.y,east.x)) * position.xz;
  vec2 root = grassSite.xz + offset;
  vec2 delta = root - grassView.xy;
  float fade = 1. - smoothstep(grassView.z*.55,grassView.z,length(delta));
  float h = position.y * grassSite.w * fade;
  vec2 push = vec2(0.);
  float pressure = 0.;
  if (h > 0. && dot(delta,delta) < 16.) {
    for (int i=0;i<4;i++){
      vec4 stepAt = grassSteps[i];
      vec2 away = root - stepAt.xy;
      float d2 = dot(away,away);
      if (stepAt.w > 0. && d2 < .04 && abs(stepAt.z-grassSite.y)<.23) {
        // Join a tapered heel and a wider toe in the direction of
        // travel. Roots outside the sole remain erect between the steps.
        vec2 forward = grassStepDirections[i];
        vec2 sole = vec2(dot(away,vec2(-forward.y,forward.x)),dot(away,forward));
        vec2 heel = vec2(sole.x/.048,(sole.y+.065)/.089);
        vec2 toe = vec2(sole.x/.067,(sole.y-.051)/.105);
        float shape = min(dot(heel,heel),dot(toe,toe));
        float contact = stepAt.w * (1.-smoothstep(.48,1.12,shape));
        if (contact > pressure) {
          pressure = contact;
          push = away * inversesqrt(.0025+d2);
        }
      }
    }
  }
  float gust = grassView.w * sin(dot(root,vec2(1.7,-1.2)) + grassTime);
  float flex = min(1., position.y * 8.);
  transformed.xz = root + h * flex * (.88*pressure*push + .105*gust*vec2(.92,-.35));
  transformed.y = grassSite.y - .003 + h * (1. - .83*pressure);
  vColor.rgb *= (.56+.52*grassSite.w)*(1.-.36*pressure);
  #ifdef USE_MAP
    vMapUv = root*.5;
  #endif
`;

/** One opaque, two-sided draw. Only a bounded window of tuft locations
 * changes while walking. The shader keeps the terrain relief and shadows. */
export class CareerGrass {
  private readonly sites=new T.InstancedInterleavedBuffer(new Float32Array(CAPACITY*6),6).setUsage(T.DynamicDrawUsage);
  private readonly view={value:new T.Vector4()};
  private readonly time={value:0};
  private readonly trail=new GrassFootprints();
  private readonly steps={value:Array.from({length:GRASS_CONTACTS},()=>new T.Vector4(0,0,0,0))};
  private readonly stepDirections={value:Array.from({length:GRASS_CONTACTS},()=>new T.Vector2(0,-1))};
  private lastX=Infinity;
  private lastZ=Infinity;
  private lastRadius=0;
  private previous=new Map<number,number>();
  private current=new Map<number,number>();
  readonly mesh=new T.Mesh(tuft(),new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));

  constructor(){
    const {geometry,material}=this.mesh;
    this.mesh.name='Tirana · living park blades';
    this.mesh.visible=false;
    this.mesh.receiveShadow=true;
    geometry.setAttribute('grassSite',new T.InterleavedBufferAttribute(this.sites,4,0));
    geometry.setAttribute('grassBasis',new T.InterleavedBufferAttribute(this.sites,2,4));
    geometry.boundingSphere=new T.Sphere();
    material.customProgramCacheKey=()=> 'tirana-career-grass-v2';
    material.onBeforeCompile=shader=>{
      shader.uniforms.grassView=this.view;
      shader.uniforms.grassTime=this.time;
      shader.uniforms.grassSteps=this.steps;
      shader.uniforms.grassStepDirections=this.stepDirections;
      shader.vertexShader=`
        attribute vec4 grassSite;
        attribute vec2 grassBasis;
        uniform vec4 grassView;
        uniform vec4 grassSteps[4];
        uniform vec2 grassStepDirections[4];
        uniform float grassTime;
      `+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n'+bend);
      // Both leaf faces gather sky light. Use the lawn scan for fine
      // variation without repeating the dried leaf colours up each stem.
      shader.fragmentShader=shader.fragmentShader
        .replace('#include <normal_fragment_begin>','vec3 normal = normalize(vNormal);')
        .replace('#include <map_fragment>',`
          #ifdef USE_MAP
            diffuseColor.rgb *= .77 + dot(texture2D(map,vMapUv).rgb,vec3(.31,.52,.17));
          #endif`);
    };
  }

  footfall(seconds:number,feet:GrassFeet|undefined,y:number,reduced:boolean){
    const contacts=this.trail.update(seconds,feet,y);
    for(let i=0;i<GRASS_CONTACTS;i++){
      const c=contacts[i];
      this.steps.value[i].set(c.x,c.z,c.y,c.weight);
      this.stepDirections.value[i].set(c.dx,c.dz);
    }
    this.time.value=Number.isFinite(seconds)?(seconds%10)*Math.PI*.6:0;
    this.view.value.w=reduced?0:1;
  }

  update(viewer:Point,battery:boolean,scan:T.Texture|null,
         sample:(radius:number)=>((x:number,z:number,pad:number)=>number|undefined)|undefined){
    const radius=battery?4.1:RADIUS,{x,z}=viewer;
    const {geometry,material}=this.mesh;
    this.view.value.set(x,z,radius-REFRESH-.35,battery?0:this.view.value.w);
    if(material.map!==scan){material.map=scan;material.needsUpdate=true;}
    if(this.lastRadius===radius&&(x-this.lastX)**2+(z-this.lastZ)**2<REFRESH**2)return;
    this.lastX=x;this.lastZ=z;this.lastRadius=radius;
    const values=this.sites.array,levelAt=sample(radius);
    let count=0;
    this.current.clear();
    if(levelAt)for(let j=Math.floor((z-radius)/STEP);j<=Math.floor((z+radius)/STEP);j++){
      for(let i=Math.floor((x-radius)/STEP);i<=Math.floor((x+radius)/STEP);i++){
        const key=i*65536+j;
        const hash=Math.imul(i,73856093)^Math.imul(j,19349663);
        const u=(i+.43+.14*(hash&255)/255)*STEP,v=(j+.43+.14*((hash>>>8)&255)/255)*STEP;
        if((u-x)**2+(v-z)**2>radius*radius)continue;
        // Cache misses too. Only newly entered sites visit the polygon
        // masks. The two maps never grow with the distance walked.
        const y=this.previous.get(key)??levelAt(u,v,.41)??NaN;
        this.current.set(key,y);
        if(!Number.isFinite(y))continue;
        const k=count++*6,angle=((hash>>>16)&3)*Math.PI*.5+((hash>>>18)/16384-.5)*.31;
        values[k]=u;values[k+1]=y;values[k+2]=v;
        values[k+3]=.83+.16*Math.sin(u*1.22+v*.92)+.22*(hash&255)/255;
        values[k+4]=Math.cos(angle);values[k+5]=Math.sin(angle);
      }
    }
    const old=this.previous;this.previous=this.current;this.current=old;
    geometry.instanceCount=count;this.mesh.visible=count>0;
    this.sites.clearUpdateRanges();
    if(!count)return;
    this.sites.addUpdateRange(0,count*6);
    this.sites.needsUpdate=true;
    geometry.boundingSphere!.center.set(x,.13,z);
    geometry.boundingSphere!.radius=radius+.55;
  }

  dispose(){
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
