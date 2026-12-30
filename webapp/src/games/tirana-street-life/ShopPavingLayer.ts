import * as T from 'three';
import {lightPavers,thresholdOwners,ThresholdLamps,type ThresholdLighting} from './thresholdLighting';
import {pavementHeight,SIDEWALK_HEIGHT} from '../tiranastreets/shared/streetLayout.mjs';
import {planterFoot,shopPlanterGeometry} from './outdoorCafeGeometry';
import {shopPlanterMaterial} from './shopPlanterFinish';
import {ShopPlanterFlowers} from './ShopPlanterFlowers';
import {nearbyIndex} from './streetModels.mjs';
import {SHOP_LANDINGS,SHOP_PLANTERS,type Joint} from './shopPavingData.mjs';
import {shopPavingRows as allRows} from './barrikadaPaving.mjs';
import {BARRIKADA} from './barrikadaData.mjs';

type Planter={x:number;y:number;z:number;yaw:number};
type Site={x:number;z:number;row:Joint;finish:number;pot?:Planter;front?:ThresholdLighting['fronts'][number]};
type Table={x:number;z:number;yaw:number};

// Use the same ramp for the mesh and the furniture above it.
function ramp(u:number,v:number,row:Joint){
 const t=T.MathUtils.clamp(v/Math.max(.06,row[3]-u*row[4]),0,1);
 return T.MathUtils.lerp(.117,row[5]?SIDEWALK_HEIGHT:.078,t);
}

// A clipped triangle may have a different slope from the ideal plane.
// Test the actual triangles once at scene creation, including tree wells.
function surface(x:number,z:number,row:Joint){
 const h=(x-row[0])*1000,k=(z-row[1])*1000;
 for(const [p,,tris] of row[6]){
  for(let i=0;i<tris.length;i+=3){
   const a=tris[i]*2,b=tris[i+1]*2,c=tris[i+2]*2;
   const x1=p[b]-p[a],z1=p[b+1]-p[a+1],x2=p[c]-p[a],z2=p[c+1]-p[a+1];
   const det=x1*z2-x2*z1;
   if(!det)continue;
   const u=((h-p[a])*z2-(k-p[a+1])*x2)/det,v=(x1*(k-p[a+1])-z1*(h-p[a]))/det;
   if(u<0||v<0||u+v>1)continue;
   const cs=Math.cos(row[2]),sn=Math.sin(row[2]);
   const y=(j:number)=>ramp((cs*p[j]-sn*p[j+1])*.001,(sn*p[j]+cs*p[j+1])*.001,row);
   return (1-u-v)*y(a)+u*y(b)+v*y(c);
  }
 }
 return 0;
}
const MAX_VERTICES=4096, MAX_INDICES=12288;

// One near-field batch. Coordinates in metres in the shop frame keep the
// courses parallel to the facade even when the road is on a slight diagonal.
function limestone(weather?:ThresholdLighting['weather']){
 const m=new T.MeshStandardMaterial({color:0x66645e,roughness:.89,flatShading:true});
 m.customProgramCacheKey=()=>weather?'tirana-shop-pavers-weather-v1':'tirana-shop-pavers-v1';
 m.onBeforeCompile=shader=>{
  const varying='varying vec2 vPaver; varying vec2 vFinish;\n';
  shader.vertexShader='attribute vec2 pavingFinish;\n'+varying+shader.vertexShader.replace('#include <uv_vertex>',
   '#include <uv_vertex>\nvPaver=uv;vFinish=pavingFinish;');
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <color_fragment>',`
   #include <color_fragment>
   // Cut limestone, narrow fired brick and square terrazzo, with a
   // transverse row of edging stones at the end of each paved strip.
   float style=vFinish.x;
   float brick=step(.5,style)*(1.-step(1.5,style));
   float terrazzo=step(1.5,style);
   float edgeDist=vFinish.y;
   float px=max(.001,fwidth(edgeDist));
   float band=1.-smoothstep(.142-px,.142+px,edgeDist);
   vec2 size=mix(vec2(.48,.28),vec2(.24,.125),brick);
   size=mix(size,vec2(.39),terrazzo);
   vec2 course=vPaver/size;
   vec2 aa=max(fwidth(course),vec2(.001));
   course.x+=.5*mod(floor(course.y),2.)*(1.-terrazzo);
   if(edgeDist<.142)course=vec2(vPaver.x/.21,edgeDist/.142);
   vec2 edge=.5-abs(fract(course)-.5);
   vec2 grout=smoothstep(vec2(.009,.014)-aa*.45,vec2(.009,.014)+aa*.45,edge);
   vec2 key=fract(floor(course)*vec2(.1031,.0973));
   key+=dot(key,key.yx+19.19);
   float fleck=fract(key.x*key.y);
   float detail=1.-smoothstep(.22,.89,max(aa.x,aa.y));
   float sill=1.-smoothstep(.11,.13,abs(vPaver.y-.065));
   vec3 base=mix(vec3(1.19,1.14,1.05),vec3(1.34,.83,.69),brick);
   base=mix(base,vec3(1.11,1.18,1.24),terrazzo);
   diffuseColor.rgb*=mix(base,vec3(.68,.66,.64),band);
   diffuseColor.rgb*=mix(1.,(.87+.26*fleck)*(.61+.39*grout.x*grout.y),detail);
   diffuseColor.rgb*=1.-.34*sill*detail;
   diffuseColor.rgb*=.72+.28*smoothstep(.05,.76,vPaver.y);
  `);
  if(weather)lightPavers(shader,weather);
 };
 return m;
}
export class ShopPavingLayer {
 private readonly geometry=new T.BufferGeometry();
 private readonly position=new T.BufferAttribute(new Float32Array(MAX_VERTICES*3),3).setUsage(T.DynamicDrawUsage);
 private readonly uv=new T.BufferAttribute(new Float32Array(MAX_VERTICES*2),2).setUsage(T.DynamicDrawUsage);
 private readonly finish=new T.BufferAttribute(new Float32Array(MAX_VERTICES*2),2).setUsage(T.DynamicDrawUsage);
 private readonly indices=new T.BufferAttribute(new Uint16Array(MAX_INDICES),1).setUsage(T.DynamicDrawUsage);
 readonly mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>;
 private readonly lamps?:ThresholdLamps;
 private readonly near:ReturnType<typeof nearbyIndex<Site>>;
 private readonly pots=new T.InstancedMesh(shopPlanterGeometry(),shopPlanterMaterial(),24);
 private readonly flowers:ShopPlanterFlowers;
 private readonly shape=new T.Object3D();
 private lastX=Infinity;
 private lastZ=Infinity;
 private battery=false;
 private disposed=false;
 constructor(blocked?:((x:number,z:number,pad?:number)=>boolean)|null,
    occupied?:(x:number,z:number)=>boolean,lighting?:ThresholdLighting){
  this.mesh=new T.Mesh(this.geometry,limestone(lighting?.weather));
  this.flowers=new ShopPlanterFlowers(this.mesh,this.pots);
  const owner=lighting&&thresholdOwners(lighting.fronts);
  if(lighting){
   this.lamps=new ThresholdLamps(MAX_VERTICES);
   this.geometry.setAttribute('shopLamp',this.lamps.field);
  }
  const pots=new Map<Joint,Planter>();
  for(const [x,z,yaw,index] of SHOP_PLANTERS){
   if(occupied?.(x,z))continue;
   const row=SHOP_LANDINGS[index];
   // Keep terracotta upright and seat its outer foot on the downslope
   // edge. The source landing is clipped, so use its rendered triangles.
   let y=Infinity;
   for(let i=0;i<planterFoot.sides;i++){
    const angle=yaw+2*i*Math.PI/planterFoot.sides;
    const h=surface(x+Math.sin(angle)*planterFoot.radius,z+Math.cos(angle)*planterFoot.radius,row);
    if(h>0)y=Math.min(y,h);
   }
   if(Number.isFinite(y))pots.set(row,{x,y,z,yaw});
  }
  this.pots.name='Tirana · Entrance planters';
  this.pots.receiveShadow=true;this.pots.visible=false;this.pots.count=0;
  this.pots.instanceMatrix.setUsage(T.DynamicDrawUsage);
  this.mesh.add(this.pots);
  const sites:Site[]=[];
  for(const row of allRows){
   const [x,z]=row;
   if(blocked){
    let radius=0;
    for(const [offsets] of row[6])for(let i=0;i<offsets.length;i+=2)
     radius=Math.max(radius,Math.hypot(offsets[i],offsets[i+1])*.001);
    if(blocked(x,z,radius+.05))continue;
   }
   // Adjacent shop bays share a street palette within a short block.
   const finish=BARRIKADA.includes(row)?0:Math.abs(Math.floor(x/52)+Math.floor(z/52)*7)%3;
   sites.push({x,z,row,finish,pot:pots.get(row),front:owner?.(row)});
  }
  this.near=nearbyIndex(sites);
  this.geometry.setAttribute('position',this.position);
  this.geometry.setAttribute('uv',this.uv);
  this.geometry.setAttribute('pavingFinish',this.finish);
  this.geometry.setIndex(this.indices);
  this.geometry.setDrawRange(0,0);
  this.mesh.name='Tirana · Shop thresholds';
  this.mesh.receiveShadow=true;
  this.mesh.frustumCulled=false;
  this.mesh.visible=false;
 }
 // A single level platform supports all chair feet. Use the highest
 // support under the actual footprint, never an unrelated nearby ramp.
 support(table:Table){
  const sites=this.near(table,16,48),s=Math.sin(table.yaw),c=Math.cos(table.yaw);
  let top=.125;
  for(const z of [-.55,0,.55])for(const x of [-.83,0,.83]){
   const a=table.x+c*x+s*z,b=table.z-s*x+c*z;
   top=Math.max(top,pavementHeight(a,b)+.007);
   for(const site of sites)if(site.row[5])top=Math.max(top,surface(a,b,site.row)+.007);
  }
  return top;
 }
 update(viewer:{x:number;z:number},battery:boolean,minute?:number,fraction=0){
  if(this.disposed)return;
  if(this.battery===battery&&Math.hypot(viewer.x-this.lastX,viewer.z-this.lastZ)<6){
   this.lamps?.update(minute,fraction);
   return;
  }
  this.lamps?.begin();
  this.lastX=viewer.x;this.lastZ=viewer.z;this.battery=battery;
  let count=0,vertices=0;
  this.pots.count=0;
  for(const {row,finish,pot,front} of this.near(viewer,battery?110:195,battery?46:124)){
   const [x,z,yaw,depth,slope,,patches]=row;
   const start=vertices,s=Math.sin(yaw),c=Math.cos(yaw);
   for(const [coords,holes,tris] of patches){
    const n=coords.length/2;
    if(vertices+2*n>MAX_VERTICES||count+tris.length+6*n>MAX_INDICES)continue;
    // Only a complete admitted landing may show its pot. Each landing
    // is a single connected patch, while road connections can have several.
    if(pot&&this.pots.count<(battery?8:24)&&Math.hypot(viewer.x-pot.x,viewer.z-pot.z)<(battery?35:75)){
     this.shape.position.set(pot.x,pot.y,pot.z);
     this.shape.rotation.y=pot.yaw;
     this.shape.scale.y=1+.13*Math.cos(pot.x*2+pot.z);
     this.shape.updateMatrix();
     this.pots.setMatrixAt(this.pots.count++,this.shape.matrix);
    }
    const base=vertices;
    for(let i=0;i<n;i++){
     const dx=coords[i*2]*.001,dz=coords[i*2+1]*.001;
     const u=dx*c-dz*s,v=dx*s+dz*c;
     const end=depth-u*slope-v;
     // Threshold at the shop's existing .12 datum. At the outer edge meet
     // either a low path or the raised sidewalk. Never cover the curb.
     const h=ramp(u,v,row);
     this.finish.setXY(base+i,finish,end);this.finish.setXY(base+n+i,finish,end);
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
   if(vertices>start)this.lamps?.append(start,vertices,front,c,s);
  }
  if(this.lamps){
   const attr=this.lamps.field;
   this.lamps.update(minute,fraction,true);
   attr.clearUpdateRanges();
   if(vertices){attr.addUpdateRange(0,vertices*4);attr.needsUpdate=true;}
  }
  this.pots.visible=this.pots.count>0;
  if(this.pots.visible){
   this.pots.instanceMatrix.needsUpdate=true;this.pots.computeBoundingSphere();
  }
  this.flowers.sync(battery);
  this.geometry.setDrawRange(0,count);this.mesh.visible=count>0;
  if(count)for(const a of [this.position,this.uv,this.finish,this.indices]){
   a.clearUpdateRanges();a.addUpdateRange(0,a===this.indices?count:vertices*a.itemSize);
   a.needsUpdate=true;
  }
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;this.mesh.removeFromParent();this.mesh.visible=false;
  this.flowers.dispose();
  this.pots.dispose();this.pots.geometry.dispose();this.pots.material.dispose();this.pots.removeFromParent();
  this.geometry.dispose();this.mesh.material.dispose();
 }
}
