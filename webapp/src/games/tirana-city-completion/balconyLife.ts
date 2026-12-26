import * as T from 'three';
import type {facadeModules} from './facadeCore.mjs';

type Bay = ReturnType<typeof facadeModules>[number];
type V = [number,number,number];
type RawTemplate={positions:Float32Array;normals:Float32Array;colors:Float32Array;flutter:Float32Array};
type Template=RawTemplate&{indices:Uint16Array|Uint32Array};

// Pack only byte-identical full vertices, including the cloth animation
// weight. The original triangle stream and all seams/poses are preserved.
export function compactBalconyTemplate(source:RawTemplate):Template{
 const attrs=[source.positions,source.normals,source.colors,source.flutter];
 const stride=[3,3,3,1],bits=attrs.map(a=>new Uint32Array(a.buffer,a.byteOffset,a.length));
 const unique:number[]=[],indices:number[]=[],seen=new Map<string,number>();
 for(let i=0;i<source.flutter.length;i++){
  const j=i*3,p=bits[0],n=bits[1],c=bits[2];
  const key=p[j]+':'+p[j+1]+':'+p[j+2]+':'+n[j]+':'+n[j+1]+':'+n[j+2]+':'+c[j]+':'+c[j+1]+':'+c[j+2]+':'+bits[3][i];
  let vertex=seen.get(key);
  if(vertex===undefined){vertex=unique.length;seen.set(key,vertex);unique.push(i);}
  indices.push(vertex);
 }
 const packed=bits.map((a,j)=>{
  const output=new Float32Array(unique.length*stride[j]),outputBits=new Uint32Array(output.buffer);
  const width=stride[j];
  for(let d=0;d<unique.length;d++)for(let k=0;k<width;k++)outputBits[d*width+k]=a[unique[d]*width+k];
  return output;
 });
 return {positions:packed[0],normals:packed[1],colors:packed[2],flutter:packed[3],
  indices:unique.length<=65536?new Uint16Array(indices):new Uint32Array(indices)};
}
const linen = [0xe7e0c8,0xb65036,0x306477,0xf3eee5,0xcb9741,0x467879,0x8e3540,0x99b3bd];
const iron = 0x494e4b;
const fullLimit = 56, lowLimit = 16;

// Coordinates are local to the two existing balcony_bay meshes (Blender
// and baked fallback). The floor is at -.92, the handrail at +.072, the
// outer slab edge at +1.04. Never shift a host to fit a decoration.
export function makeTemplate(variant:number) {
  const points:number[] = [], normals:number[] = [], colors:number[] = [], flutter:number[] = [];
  const rgb = new T.Color(), normal = new T.Vector3(), cross = new T.Vector3();
  function tri(a:V,b:V,c:V,paint:number,fa=0,fb=0,fc=0) {
    cross.set(c[0]-a[0],c[1]-a[1],c[2]-a[2]);
    normal.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).cross(cross).normalize();
    points.push(...a,...b,...c);
    rgb.setHex(paint);
    for(let i=0;i<3;i++){
      normals.push(normal.x,normal.y,normal.z);
      colors.push(rgb.r,rgb.g,rgb.b);
    }
    flutter.push(fa,fb,fc);
  }
  function quad(a:V,b:V,c:V,d:V,color:number,top=0,base=0) {
    tri(a,b,c,color,top,base,base);
    tri(a,c,d,color,top,base,top);
  }
  function box(x:number,y:number,z:number,w:number,h:number,d:number,color:number){
    const p=(i:number,j:number,k:number):V=>[x+i*w/2,y+j*h/2,z+k*d/2];
    for(const i of [-1,1]){
      quad(p(-i,1,i),p(-i,-1,i),p(i,-1,i),p(i,1,i),color);
      quad(p(i,1,i),p(i,-1,i),p(i,-1,-i),p(i,1,-i),color);
      quad(p(-1,i,-i),p(-1,i,i),p(1,i,i),p(1,i,-i),color);
    }
  }
  function planter(x:number,large:boolean) {
    const width=large?1.03:.65, terracotta=variant%2?0xaf6144:0x93503b;
    box(x,-.09,.829,width,.21,.23,terracotta);
    box(x,.006,.829,width+.056,.058,.264,0xc47c56);
    // Mounts bridge the inside of the original top rail and the rim.
    for(const side of [-1,1])box(x+side*width*.36,.044,.901,.042,.054,.24,iron);
    const bunches=large?5:3;
    for(let i=0;i<bunches;i++){
      const mid=x+(i-(bunches-1)/2)*.2;
      const y=.145+.045*Math.sin(variant+i*5);
      for(let j=0;j<7;j++){
        const a=j*2.4+i, dx=Math.cos(a)*.145, dz=Math.sin(a)*.119;
        const leaf:V=[mid+dx,y+.03*Math.sin(j*3),.83+dz];
        tri([mid-.057,.026,.83],leaf,[mid+.064,.06,.86],j%2?0x496e2c:0x789449);
      }
      if ((variant+i)%4!==0) {
        const petal=[0xe6ab9f,0xe54c37,0xf0e5c3][(i+variant)%3];
        for(let j=0;j<5;j++) {
          const a=1.257*j;
          tri([mid,y-.041,.912],[mid+.069*Math.cos(a),y+.063*Math.sin(a),.938],
            [mid+.068*Math.cos(a+1.25),y+.064*Math.sin(a+1.25),.938],petal);
        }
      }
    }
  }
  // Two pins per piece, shallow folds with a constrained top edge and an
  // independently moving hem. Sleeves and neck openings have real outlines.
  function washing() {
    const z=.76,h=.85;
    for(const side of [-1,1])box(1.18*side,.45,z,.029,.82,.029,iron);
    box(0,h,z,2.36,.012,.012,0xc6bdab);
    const total=variant%2?3:4;
    const span=2.17/total;
    for(let j=0;j<total;j++){
      const x=span*(j-(total-1)/2),size=span*.76;
      const shirt=(j+variant)%3===1;
      const length=shirt ? .65 : .55+.085*((variant+j)%4);
      const paint=linen[(variant+3*j)%linen.length];
      const pt=(u:number,t:number):V=>[
        x+(u-.5)*size*(shirt && t>.3 ? .78 : 1)+.016*t*Math.sin(j+variant),
        h-length*t-(shirt ? .075 : 0)*(1-t)*Math.max(0,1-5*Math.abs(.5-u)),
        z+.025*Math.sin(15*u+variant+j)+.03*t
      ];
      const rows=shirt ? [0,.32,1] : [0,.79,.87,1];
      for(let c=0;c<6;c++){
        const u=c/6,v=(c+1)/6;
        for(let r=1;r<rows.length;r++){
          const a=rows[r-1],b=rows[r];
          quad(pt(u,a),pt(u,b),pt(v,b),pt(v,a),!shirt&&r===2?linen[(variant+3*j+3)%8]:paint,a,b);
        }
      }
      if(shirt)for(const side of [-1,1]){
        const u=(side+1)/2;
        quad(pt(u,0),pt(u,.32),[x+side*size*.58,h-.245,z],[x+side*size*.704,h-.114,z],paint,0,.32);
      }
      for (const side of [-1,1])box(x+side*size*.38,h,z+.03,.03,.078,.036,0xca9a61);
    }
  }
  function shade() {
    const main=[0x365f5a,0xb46243,0x3c6688,0xd19c4f][variant%4];
    const drop=variant%2 ? .18 : .37;
    for(const side of [-1,1]) {
      box(side*1.11,.427,.88,.032,.829,.032,iron);
      box(side*1.11,.85,.54,.048,.044,.723,iron);
    }
    for(let i=0;i<11;i++){
      const a=(i-5.5)*.207, b=a+.207;
      const color=i%2?0xe7e2cd:main;
      quad([a,1.08,.16],[a,.88,.91],[b,.88,.91],[b,1.08,.16],color);
      quad([a,.88,.91],[a,.88-drop,.91],[b,.88-drop,.91],[b,.88,.91],color,0,.22);
      tri([a,.88-drop,.91],[(a+b)/2,.843-drop,.91],[b,.88-drop,.91],color,.22,.25,.22);
    }
  }
  if(variant<6)washing();
  else if(variant<12){
    planter(variant%2 ? .59 : -.59,true);
    if(variant%3===0)planter(variant%2?-.52:.52,false);
  }else{
    shade();
    if(variant%2)planter(-.4,false);
  }
  return {
    positions:Float32Array.from(points),normals:Float32Array.from(normals),
    colors:Float32Array.from(colors),flutter:Float32Array.from(flutter)
  };
}

// Stable across culling, kit swap and changes of transport or game.
export function balconyVariant(b:Bay) {
  let x=Math.imul(Math.round(b.x*100),73856093)^Math.imul(Math.round(b.z*100),19349663)^Math.imul(Math.round(b.y*100),83492791);
  x=Math.imul(x^(x>>>16),0x45d9f3b);
  return ((x^(x>>>16))>>>0)%25; // nine in 25 balconies remain bare
}

function buildPool(){
  const templates=Array.from({length:16},(_,i)=>compactBalconyTemplate(makeTemplate(i)));
  const max=fullLimit*Math.max(...templates.map(t=>t.flutter.length));
  const maxIndices=fullLimit*Math.max(...templates.map(t=>t.indices.length));
  const geometry=new T.BufferGeometry();
  const attribute=(name:string,size:number)=>{
    const buffer=new T.BufferAttribute(new Float32Array(max*size),size);
    buffer.setUsage(T.DynamicDrawUsage);
    geometry.setAttribute(name,buffer);
    return buffer;
  };
  const pos=attribute('position',3),normal=attribute('normal',3);
  const color=attribute('color',3),weight=attribute('cloth',1);
  const index=new T.BufferAttribute(max<=65536?new Uint16Array(maxIndices):new Uint32Array(maxIndices),1);
  index.setUsage(T.DynamicDrawUsage);geometry.setIndex(index);
  const time={value:0},sway={value:0};
  const material=new T.MeshStandardMaterial({vertexColors:true,roughness:.84,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.balconyTime=time;
    shader.uniforms.balconyWind=sway;
    shader.vertexShader=shader.vertexShader
      .replace('#include <common>','#include <common>\nattribute float cloth; uniform float balconyTime; uniform float balconyWind;')
      .replace('#include <begin_vertex>',`#include <begin_vertex>
        float gust=balconyTime*1.7 + position.x*.73 + position.z*.46;
        transformed.xz += vec2(.029,.036)*cloth*balconyWind*sin(gust);
        transformed.y += .011*cloth*balconyWind*cos(gust*2.0);`);
  };
  material.customProgramCacheKey=()=>'tirana-balcony-linen-v1';
  const mesh=new T.Mesh(geometry,material);
  mesh.name='Tirana:balcony-life';
  mesh.visible=false;
  mesh.frustumCulled=false;
  mesh.receiveShadow=true;
  function write(b:Bay,t:Template,start:number,indexStart:number){
    const c=Math.cos(b.yaw),s=Math.sin(b.yaw);
    const p=t.positions,n=t.normals;
    for(let j=0,i=start;j<p.length;j+=3,i++){
      pos.setXYZ(i,b.x+c*p[j]+s*p[j+2],b.y+p[j+1],b.z-s*p[j]+c*p[j+2]);
      normal.setXYZ(i,c*n[j]+s*n[j+2],n[j+1],-s*n[j]+c*n[j+2]);
    }
    color.set(t.colors,start*3);
    weight.set(t.flutter,start);
    for(let j=0;j<t.indices.length;j++)index.array[indexStart+j]=start+t.indices[j];
  }
  function commit(n:number,indexCount:number){
    geometry.setDrawRange(0,indexCount);
    mesh.visible=n>0;
    if(!n)return;
    index.clearUpdateRanges();index.addUpdateRange(0,indexCount);index.needsUpdate=true;
    for(const attr of [pos,normal,weight,color]){
      attr.clearUpdateRanges();
      attr.addUpdateRange(0,n*attr.itemSize);
      attr.needsUpdate=true;
    }
  }
  return {mesh,templates,write,commit,time,sway};
}

/** Select only the existing visible Blender balconies. Keep one dynamic
 * draw and a bounded typed buffer, even at dense apartment blocks. */
export class BalconyLife {
  private pool?:ReturnType<typeof buildPool>;
  private visible:Bay[]=[];
  private next:Bay[]=[];
  private motion=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;
  constructor(private group:T.Group){}
  clock(seconds:number,battery:boolean){
    if(!this.pool)return;
    this.pool.time.value=seconds;
    this.pool.sway.value=battery||this.motion?.matches?0:1;
  }
  include(b:Bay,viewer:{x:number;z:number},battery:boolean){
    if(this.next.length>=(battery?lowLimit:fullLimit))return;
    const dx=viewer.x-b.x,dz=viewer.z-b.z;
    if(dx*dx+dz*dz>(battery ? 39**2 : 72**2)||dx*Math.sin(b.yaw)+dz*Math.cos(b.yaw)<-.5)return;
    if(balconyVariant(b)<16)this.next.push(b);
  }
  flush(seconds:number,battery:boolean){
    const old=this.visible,fresh=this.next;
    if(old.length===fresh.length&&fresh.every((b,i)=>b===old[i])){fresh.length=0;return;}
    if(!this.pool){
      this.pool=buildPool();
      this.group.add(this.pool.mesh);
      this.clock(seconds,battery);
    }
    let n=0,indexCount=0;
    for(const b of fresh){
      const template=this.pool.templates[balconyVariant(b)];
      this.pool.write(b,template,n,indexCount);
      n+=template.flutter.length;indexCount+=template.indices.length;
    }
    this.pool.commit(n,indexCount);
    this.pool.mesh.userData.balconies=fresh.length;
    this.next=old;old.length=0;
    this.visible=fresh;
  }
  dispose(){
    this.visible.length=this.next.length=0;
    if(!this.pool)return;
    const {mesh}=this.pool;
    mesh.removeFromParent();
    mesh.geometry.dispose();
    mesh.material.dispose();
    this.pool=undefined;
  }
}
