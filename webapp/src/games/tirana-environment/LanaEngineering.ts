import * as T from 'three';
import {lanaOutfalls,type LanaOutlet} from './lanaOutfalls.mjs';
import type {WaterPath} from './riverGeometry';

const MOUTH=-1.836;
const REACH=7;
type Clock={value:number};

// Local +Z faces the channel. The headwall extends back into the shoulder.
// All parts share one static vertex-coloured instance, including the shadow
// behind the pipe, a rolled flange, the recessed bore and its fixings.
export function outletGeometry(){
  const pos:number[]=[],rgb:number[]=[],normal:number[]=[];
  const colour=new T.Color();
  function part(g:T.BufferGeometry,paint:number){
    colour.setHex(paint);
    const p=g.getAttribute('position'),n=g.getAttribute('normal');
    for(let i=0;i<(g.index?.count??p.count);i++){
      const j=g.index?.getX(i)??i;
      const shade=.78+.22*Math.max(0,Math.min(1,(p.getY(j)+2.24)/.8));
      pos.push(p.getX(j),p.getY(j),p.getZ(j));
      normal.push(n.getX(j),n.getY(j),n.getZ(j));
      rgb.push(colour.r*shade,colour.g*shade,colour.b*shade);
    }
    g.dispose();
  }
  part(new T.BoxGeometry(1.27,.79,1.26).translate(0,-1.88,.236),0xa19d90);
  part(new T.BoxGeometry(1.43,.112,1.38).translate(0,-1.443,.228),0xc6bfb0);
  part(new T.BoxGeometry(1.33,.028,.135).translate(0,-1.511,.834),0x706e5f);
  for(const s of [-1,1]){
    part(new T.BoxGeometry(.177,.375,1.53).rotateX(.583).rotateY(.36*s)
      .translate(.793*s,-2.109,1.11),0x888878);
    part(new T.BoxGeometry(.202,.051,1.55).rotateX(.583).rotateY(.36*s)
      .translate(.835*s,-1.956,1.225),0xb4ae9b);
  }
  const pipe=(radius:number,z:number,l:number,paint:number)=>{
    part(new T.CylinderGeometry(radius,radius,l,24,1,true).rotateX(Math.PI/2).translate(0,MOUTH,z),paint);
  };
  const ring=(inside:number,outside:number,z:number,paint:number)=>{
    part(new T.RingGeometry(inside,outside,24).translate(0,MOUTH,z),paint);
  };
  ring(0,.29,.872,0x252926);
  pipe(.264,.914,.089,0x5d5549);
  ring(.2,.264,.959,0x867663);
  pipe(.201,1.048,.22,0x514a40);
  pipe(.214,1.164,.047,0x655c50);
  ring(.16,.214,1.188,0x999180);
  pipe(.16,1.032,.31,0x282c29);
  ring(0,.161,.88,0x090e0f);
  for(let j=0;j<8;j++){
    const a=(j+.5)*Math.PI/4;
    part(new T.CylinderGeometry(.016,.017,.019,6,1).rotateX(Math.PI/2)
      .translate(.234*Math.sin(a),MOUTH+.234*Math.cos(a),.968),0x423d36);
  }
  return new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('normal',new T.Float32BufferAttribute(normal,3))
    .setAttribute('color',new T.Float32BufferAttribute(rgb,3));
}

// The same outlet fits the two game datums. End the run on the exposed
// side of the sloping liner. The rings use the landscape's water clock.
function runoff(level:number,time:Clock){
  const start=MOUTH-.147,drop=start-level,run=1.12*Math.sqrt(drop);
  const stream=new T.TubeGeometry(new T.QuadraticBezierCurve3(
    new T.Vector3(0,start,1.165),new T.Vector3(0,start,1.165+run*.5),
    new T.Vector3(0,level-.015,1.165+run)),9,.024,6,false);
  const pos:number[]=[],phase:number[]=[];
  function add(g:T.BufferGeometry,index:number){
    const p=g.getAttribute('position'),uv=g.getAttribute('uv');
    for(let k=0;k<(g.index?.count??p.count);k++){
      const j=g.index?.getX(k)??k;
      pos.push(p.getX(j),p.getY(j),p.getZ(j));phase.push(index===0?-uv.getX(j):index);
    }
    g.dispose();
  }
  add(stream,0);
  for(const k of [1,2])add(new T.RingGeometry(.268,.288,20).rotateX(-Math.PI/2).translate(0,level+.014,0),k);
  const geometry=new T.BufferGeometry().setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('runoffPhase',new T.Float32BufferAttribute(phase,1));
  geometry.computeVertexNormals();
  const material=new T.MeshStandardMaterial({roughness:.23,color:0xabc2b4,transparent:true,
    opacity:.67,depthWrite:false,side:T.DoubleSide});
  material.forceSinglePass=true;
  material.customProgramCacheKey=()=> 'lana-outlet-water-v1';
  material.onBeforeCompile=shader=>{
    shader.uniforms.lanaTime=time;
    shader.uniforms.lanaSplash={value:1.165+run};
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float runoffPhase; varying float vRunoff; uniform float lanaTime; uniform float lanaSplash;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        if(runoffPhase>0.){
          float ringAge=fract(runoffPhase*.5+lanaTime*.83);
          transformed.xz*=.29+.71*ringAge;
          transformed.z+=lanaSplash;
          vRunoff=(1.-ringAge)*.92;
        }else vRunoff=.72+.21*sin(lanaTime*17.+runoffPhase*13.);`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying float vRunoff;')
      .replace('#include <color_fragment>','#include <color_fragment>\ndiffuseColor.a*=vRunoff;');
  };
  return new T.InstancedMesh(geometry,material,REACH);
}

export class LanaEngineering {
  readonly group=new T.Group();
  private sites:LanaOutlet[];
  private readonly headwall=new T.InstancedMesh(outletGeometry(),
    new T.MeshStandardMaterial({vertexColors:true,roughness:.86,side:T.DoubleSide}),REACH);
  private readonly water:ReturnType<typeof runoff>;
  private readonly scratch=new T.Matrix4();
  private dead=false;
  private anchor={x:Infinity,z:Infinity,battery:false};
  constructor(paths:readonly WaterPath[],roads:Parameters<typeof lanaOutfalls>[1],level:number,time:Clock){
    this.sites=lanaOutfalls(paths,roads);
    this.group.name='Lana · bank drainage';
    this.group.userData={outlets:this.sites.length,source:'Original details on mapped banks, estimated locations'};
    this.water=runoff(level,time);
    this.water.name='Lana · outlet ripples';
    this.headwall.name='Lana · concrete outlets';
    this.headwall.receiveShadow=true;
    for(const mesh of [this.headwall,this.water]){
      mesh.visible=false;mesh.count=0;mesh.frustumCulled=false;
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.raycast=()=>{};
      this.group.add(mesh);
    }
  }
  update(viewer:{x:number;z:number},battery:boolean) {
    const {x,z}=viewer;
    if(this.dead||battery===this.anchor.battery&&Math.hypot(x-this.anchor.x,z-this.anchor.z)<5)return;
    this.anchor={x,z,battery};
    this.headwall.count=this.water.count=0;
    for(let i=0;i<this.sites.length;i++){
      const p=this.sites[i],d=Math.hypot(x-p.x,z-p.z);
      if(d>(battery?84:164)||this.headwall.count>=(battery?3:REACH))continue;
      this.scratch.makeRotationY(p.yaw).setPosition(p.x,0,p.z);
      this.headwall.setMatrixAt(this.headwall.count++,this.scratch);
      if(!battery&&d<48&&(i%3===0||Math.abs(p.x)<145))this.water.setMatrixAt(this.water.count++,this.scratch);
    }
    for(const mesh of [this.headwall,this.water]){
      mesh.visible=mesh.count>0;if(mesh.visible)mesh.instanceMatrix.needsUpdate=true;
    }
  }
  dispose(){
    if(this.dead)return;
    this.dead=true;this.sites=[];
    for(const mesh of [this.headwall,this.water]){
      mesh.geometry.dispose();mesh.material.dispose();mesh.dispose();
    }
    this.group.clear();this.group.removeFromParent();
  }
}
