import * as T from 'three';
import type {Cloth} from './awningPlan';

type V=[number,number,number];

// Normalised around the retained span, rise and projection. The kit version
// lies above its original steel outriggers, which extend to the leading edge.
function clothGeometry(capacity:number,kit:boolean){
  const pos:number[]=[],uv:number[]=[],rgb:number[]=[];
  const tint=new T.Color();
  const front=kit?.285:.556;
  function tri(a:V,b:V,c:V,colour:number,weave=false){
    tint.setHex(colour);
    for(const p of [a,b,c]){
      pos.push(...p);
      rgb.push(tint.r,tint.g,tint.b);
      uv.push(p[0]+.5,weave?p[2]-p[1]:-1);
    }
  }
  function face(a:V,b:V,c:V,d:V,colour:number,weave=false){
    tri(a,b,c,colour,weave);tri(c,d,a,colour,weave);
  }
  const cloth=(i:number,t:number):V=>{
    const x=i/36-.5;
    const sag=Math.sin(t*Math.PI);
    const seam=i%4===0;
    const y=-.072-(front-.072)*t-.063*sag+(seam?.017:-.009)*sag;
    return [x,y,.055+t*.929];
  };
  const hem=(i:number):V=>[i/36-.5,-.846-.154*Math.sin(i*Math.PI*.25)**2,.984+.009*Math.sin(i*Math.PI/2)];
  for(let i=0;i<36;i++){
    const shade=i%4===0?0xe0dcd3:i%4===3?0xfffaf1:0xf4efe6;
    for(const [a,b] of [[0,.5],[.5,1]]){
      face(cloth(i,a),cloth(i+1,a),cloth(i+1,b),cloth(i,b),shade,true);
    }
    const a=hem(i),b=hem(i+1);
    const l:V=[a[0],a[1]+.042,a[2]],r:V=[b[0],b[1]+.042,b[2]];
    face(cloth(i,1),cloth(i+1,1),r,l,shade,true);
    face(l,r,b,a,0xf4deb3);
  }
  function beam(x:number,w:number,y:number,h:number,z:number,d:number,colour:number){
    const a=x-w/2,b=x+w/2,c=y-h;
    face([a,y,z],[b,y,z],[b,y,z+d],[a,y,z+d],colour);
    face([a,y,z+d],[b,y,z+d],[b,c,z+d],[a,c,z+d],colour);
    face([a,c,z+d],[b,c,z+d],[b,c,z],[a,c,z],0x5c584e);
    for(const v of [a,b])face([v,y,z],[v,y,z+d],[v,c,z+d],[v,c,z],0x68665c);
  }
  beam(0,.997,0,.198,0,.083,0xab9c81);
  beam(0,.992,-front-.008,.095,.942,.038,0x645d4d);
  for(const side of [-1,1]){
    const x=side*.441,m=side*.284;
    beam(x,.025,-.171,.412,.004,.057,0x554e41);
    // The two articulated arms meet at a folded brass elbow below the cloth.
    const arm=(x:number,y:number,z:number,u:number,v:number,w:number)=>{
      face([x-.007,y,z],[x+.007,y,z],[u+.007,v,w],[u-.007,v,w],0xafa894);
      face([x+.007,y,z],[u+.007,v,w],[u+.007,v-.091,w],[x+.007,y-.091,z],0x4e4940);
      face([x-.007,y-.091,z],[x+.007,y-.091,z],[u+.007,v-.091,w],[u-.007,v-.091,w],0x817968);
    };
    arm(x,-.338,.034,m,-front-.085,.507);
    arm(m,-front-.085,.507,x,-front-.035,.957);
    beam(m,.029,-front-.042,.184,.476,.061,0x9c784e);
  }
  const g=new T.BufferGeometry()
    .setAttribute('position',new T.Float32BufferAttribute(pos,3))
    .setAttribute('color',new T.Float32BufferAttribute(rgb,3))
    .setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    .setAttribute('clothStyle',new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage));
  g.computeVertexNormals();
  return g;
}

function clothMaterial(){
  const mat=new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true,roughness:.91});
  mat.customProgramCacheKey=()=> 'Tirana:shop-canvas-v1';
  mat.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float clothStyle; varying vec3 vWeave; varying vec3 vDye;')
      .replace('#include <color_vertex>',`#include <color_vertex>
        vColor.xyz=color.xyz;
        vWeave=vec3(uv,clothStyle);
        vDye=instanceColor;`);
    shader.fragmentShader=shader.fragmentShader
      .replace('#include <common>','#include <common>\nvarying vec3 vWeave; varying vec3 vDye;')
      .replace('#include <color_fragment>',`#include <color_fragment>
        if(vWeave.y>=0.){
          float style=vWeave.z;
          float stripe=vWeave.x*(style>3.5?9.:style>2.5?6.:5.);
          float edge=max(.001,fwidth(stripe));
          float band=abs(fract(stripe)-.5);
          float width=style<1.5?.245:style<2.5?.029:.183;
          float ivory=style<.5?0.:1.-smoothstep(width-edge,width+edge,band);
          float seam=abs(fract(vWeave.x*9.+.5)-.5);
          vec3 thread=mix(vDye,vec3(.964,.894,.72),ivory);
          thread*=.79+.21*smoothstep(.005,.021+edge,seam);
          float grain=vWeave.x*340.+vWeave.y*51.;
          thread*=1.+.068*cos(grain*6.28318)*(1.-smoothstep(.14,.48,fwidth(grain)));
          diffuseColor.rgb*=thread;
        }`);
  };
  return mat;
}

/** One instanced material for all accepted covers in an existing layer.
 * Both halves of a pergola are admitted together. */
export class ShopAwnings{
  readonly mesh:T.InstancedMesh;
  private readonly tint=new T.Color();
  private readonly pose=new T.Object3D();
  private readonly surface=clothMaterial();
  private readonly styles:T.InstancedBufferAttribute;
  constructor(group:T.Group,kit=false){
    const capacity=kit?48:24;
    this.mesh=new T.InstancedMesh(clothGeometry(capacity,kit),this.surface,capacity);
    this.mesh.name=kit?'Tirana:kit-canvas':'Tirana:shop-canvas';
    this.styles=this.mesh.geometry.getAttribute('clothStyle') as T.InstancedBufferAttribute;
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.setColorAt(0,this.tint);
    this.mesh.instanceColor?.setUsage(T.DynamicDrawUsage);
    this.mesh.count=0;this.mesh.visible=this.mesh.frustumCulled=false;
    this.mesh.receiveShadow=true;
    group.add(this.mesh);
  }
  begin(){this.mesh.count=0;}
  add(spans:readonly Cloth[],parent:T.Matrix4,low=false){
    const m=this.mesh;
    if(m.count+spans.length>(low?8:m.instanceMatrix.count))return false;
    for(const p of spans){
      const mount=p.mount??p.back;
      this.pose.position.set(0,p.top,mount);
      this.pose.rotation.y=p.reverse?Math.PI:0;
      this.pose.scale.set(p.width,p.drop,p.back+p.depth-mount);
      this.pose.updateMatrix();
      m.setMatrixAt(m.count,this.pose.matrix.premultiply(parent));
      m.setColorAt(m.count,this.tint.setHex(p.color));
      this.styles.setX(m.count++,p.pattern);
    }
    return true;
  }
  end(){
    const m=this.mesh;
    m.visible=m.count>0;
    if(!m.visible)return;
    for(const attr of [m.instanceMatrix,m.instanceColor,this.styles])if(attr){
      attr.clearUpdateRanges();attr.addUpdateRange(0,attr.itemSize*m.count);attr.needsUpdate=true;
    }
  }
  dispose(){this.mesh.removeFromParent();this.mesh.dispose();this.mesh.geometry.dispose();this.surface.dispose();}
}

// The authored Red canvas primitive contains one red fascia above two flat
// canvas boxes. Only split this exact GLB contract. Keep the original intact
// if a future asset moves the fascia or changes the triangle count.
export function cafeFascia(geometry:T.BufferGeometry){
  const pos=geometry.getAttribute('position');
  if(geometry.index||!pos||pos.count!==108)return false;
  const keep:number[]=[];
  for(let i=0;i<pos.count;i+=3){
    const high=[0,1,2].filter(j=>pos.getY(i+j)>2.95).length;
    if(high===3)keep.push(i,i+1,i+2);
    else if(high)return false;
  }
  if(keep.length!==36)return false;
  geometry.setIndex(keep);
  return true;
}

// Terminate the original steel rails behind the new hanging hem. Their tips
// are the only vertices at this height and depth in the retained café kit.
export function finishCafeArms(geometry:T.BufferGeometry){
  const p=geometry.getAttribute('position');
  if(p.count!==216)return;
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getZ(i)-1.55)<.001&&Math.abs(p.getY(i)-2.8)<.021)p.setZ(i,1.465);
  }
  p.needsUpdate=true;
}
