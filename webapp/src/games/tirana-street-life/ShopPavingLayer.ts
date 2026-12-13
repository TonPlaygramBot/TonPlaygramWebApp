import * as T from 'three';
import {SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {nearbyIndex} from './streetModels.mjs';
import {SHOP_PAVING,type Joint} from './shopPavingData.mjs';

type Site={x:number;z:number;row:Joint};
const MAX_VERTICES=4096, MAX_INDICES=12288;

// One near-field batch. Coordinates in metres in the shop frame keep the
// courses parallel to the facade even when the road is on a slight diagonal.
function limestone(){
 const m=new T.MeshStandardMaterial({color:0x66645e,roughness:.89,flatShading:true});
 m.onBeforeCompile=shader=>{
  shader.vertexShader='varying vec2 vPaver;\n'+shader.vertexShader.replace('#include <uv_vertex>',
   '#include <uv_vertex>\nvPaver=uv;');
  shader.fragmentShader='varying vec2 vPaver;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   vec2 course=vPaver/vec2(.48,.28);
   vec2 aa=max(fwidth(course),vec2(.001));
   course.x+=.5*mod(floor(course.y),2.);
   vec2 edge=.5-abs(fract(course)-.5);
   vec2 grout=smoothstep(vec2(.009,.014)-aa*.45,vec2(.009,.014)+aa*.45,edge);
   vec2 key=fract(floor(course)*vec2(.1031,.0973));
   key+=dot(key,key.yx+19.19);
   float fleck=fract(key.x*key.y);
   float detail=1.-smoothstep(.22,.89,max(aa.x,aa.y));
   float sill=1.-smoothstep(.11,.13,abs(vPaver.y-.065));
   diffuseColor.rgb*=mix(vec3(1.),vec3(.89+.22*fleck)*(.63+.37*grout.x*grout.y),detail);
   diffuseColor.rgb*=1.-.36*sill*detail;
   diffuseColor.rgb*=.80+.20*smoothstep(.05,.65,vPaver.y);
  `);
 };
 return m;
}
export class ShopPavingLayer {
 private readonly geometry=new T.BufferGeometry();
 private readonly position=new T.BufferAttribute(new Float32Array(MAX_VERTICES*3),3).setUsage(T.DynamicDrawUsage);
 private readonly uv=new T.BufferAttribute(new Float32Array(MAX_VERTICES*2),2).setUsage(T.DynamicDrawUsage);
 private readonly indices=new T.BufferAttribute(new Uint16Array(MAX_INDICES),1).setUsage(T.DynamicDrawUsage);
 readonly mesh=new T.Mesh(this.geometry,limestone());
 private readonly near:ReturnType<typeof nearbyIndex<Site>>;
 private lastX=Infinity;
 private lastZ=Infinity;
 private battery=false;
 private disposed=false;
 constructor(blocked?:((x:number,z:number,pad?:number)=>boolean)|null){
  const sites:Site[]=[];
  for(const row of SHOP_PAVING){
   const [x,z]=row;
   if(blocked){
    let radius=0;
    for(const [offsets] of row[6])for(let i=0;i<offsets.length;i+=2)
     radius=Math.max(radius,Math.hypot(offsets[i],offsets[i+1])*.001);
    if(blocked(x,z,radius+.05))continue;
   }
   sites.push({x,z,row});
  }
  this.near=nearbyIndex(sites);
  this.geometry.setAttribute('position',this.position);
  this.geometry.setAttribute('uv',this.uv);
  this.geometry.setIndex(this.indices);
  this.geometry.setDrawRange(0,0);
  this.mesh.name='Tirana · Shop thresholds';
  this.mesh.receiveShadow=true;
  this.mesh.frustumCulled=false;
  this.mesh.visible=false;
 }
 update(viewer:{x:number;z:number},battery:boolean){
  if(this.disposed||this.battery===battery&&Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<6)return;
  this.lastX=viewer.x;this.lastZ=viewer.z;this.battery=battery;
  let count=0,vertices=0;
  for(const {row} of this.near(viewer,battery?110:195,battery?46:124)){
   const [x,z,yaw,depth,slope,raised,patches]=row;
   const s=Math.sin(yaw),c=Math.cos(yaw);
   for(const [coords,holes,tris] of patches){
    const n=coords.length/2;
    if(vertices+2*n>MAX_VERTICES||count+tris.length+6*n>MAX_INDICES)continue;
    const base=vertices;
    for(let i=0;i<n;i++){
     const dx=coords[i*2]*.001,dz=coords[i*2+1]*.001;
     const u=dx*c-dz*s,v=dx*s+dz*c;
     const t=T.MathUtils.clamp(v/Math.max(.06,depth-u*slope),0,1);
     // Threshold at the shop's existing .12 datum. At the outer edge meet
     // either a low path or the raised sidewalk. Never cover the curb.
     const h=T.MathUtils.lerp(.117,raised?SIDEWALK_HEIGHT:.078,t);
     this.position.setXYZ(base+i,x+dx,h,z+dz);
     this.position.setXYZ(base+n+i,x+dx,-.015,z+dz);
     this.uv.setXY(base+i,u,v);this.uv.setXY(base+n+i,u,v-.15);
    }
    for(let i=0;i<tris.length;i+=3){
     this.indices.setXYZ(count,base+tris[i],base+tris[i+2],base+tris[i+1]);count+=3;
    }
    // Seal the outer flanks and the sides of each planted tree well.
    for(let r=0;r<=holes.length;r++){
     const start=base+(holes[r-1]??0),stop=base+(holes[r]??n);
     for(let a=start;a<stop;a++){
      const b=a+1===stop?start:a+1;
      this.indices.setXYZ(count,a,b,b+n);this.indices.setXYZ(count+3,a,b+n,a+n);count+=6;
     }
    }
    vertices+=n*2;
   }
  }
  this.geometry.setDrawRange(0,count);this.mesh.visible=count>0;
  if(count)for(const a of [this.position,this.uv,this.indices]){
   a.clearUpdateRanges();a.addUpdateRange(0,a===this.indices?count:vertices*a.itemSize);
   a.needsUpdate=true;
  }
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.mesh.removeFromParent();this.mesh.visible=false;
  this.geometry.dispose();this.mesh.material.dispose();
 }
}
