import * as T from 'three';
import { LANDMARK_DATA } from './landmarkData.mjs';

const WATER_LEVEL = .22;
const COPING_HEIGHT = .36;
const FAN_SPAN=1.64, FAN_TURN=.37;

// The low, aerated fans in taivani-2014.jpg (Avi1111, 12 July 2014).
// Only the three jet anchors are mapped. Spread and height are estimates.
// Two vertices per sample share a ballistic centreline. Open each ribbon
// across the eye/tangent plane in the vertex shader, including overhead views.
function fountainFans(time:{value:number}){
 const positions:number[]=[],flow:number[]=[],uv:number[]=[],index:number[]=[];
 const segments=10;
 LANDMARK_DATA.fountain.jets.forEach(({p:[x,z]},j)=>{
  for(let i=0;i<11;i++){
   const core=i>=8;
   const a=(core?(i-8)/3:i/8)*Math.PI*2+j*FAN_TURN;
   const span=core?.28:FAN_SPAN;
   const dx=Math.cos(a)*span,dz=Math.sin(a)*span;
   const peak=(core?1.36:.71)*(j===0?1.23:1)*(1+.065*Math.sin(i*3.4+j));
   const rate=1/(.6*Math.sqrt(8*peak/9.81)); // basin clock runs at 0.6x
   for(let k=0;k<=segments;k++){
    const s=k/segments,start=positions.length/3;
    for(const side of [-1,1]){
     positions.push(x+dx*s,WATER_LEVEL+4*peak*s*(1-s),z+dz*s);
     flow.push(dx,4*peak*(1-2*s),dz,rate);
     uv.push(side,s);
    }
    if(k)index.push(start-2,start-1,start,start,start-1,start+1);
   }
  }
 });
 const geometry=new T.BufferGeometry();
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));
 geometry.setAttribute('jetFlow',new T.Float32BufferAttribute(flow,4));
 geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
 geometry.setIndex(index);
 geometry.computeBoundingSphere();
 geometry.boundingSphere!.radius+=.16;
 const material=new T.MeshBasicMaterial({color:0xdbf2fa,transparent:true,depthWrite:false,side:T.DoubleSide});
 material.forceSinglePass=true;
 material.customProgramCacheKey=()=> 'taivani-fans-v1';
 material.onBeforeCompile=shader=>{
  shader.uniforms.taivaniTime=time;
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>',`#include <common>
    uniform float taivaniTime;
    attribute vec4 jetFlow;
    varying vec3 vFan;`)
   .replace('#include <project_vertex>',`#include <project_vertex>
    vec3 across=cross(mat3(modelViewMatrix)*jetFlow.xyz,mvPosition.xyz);
    across*=inversesqrt(max(dot(across,across),.000001));
    float phase=uv.y-taivaniTime*jetFlow.w;
    float drift=dot(jetFlow.xz,vec2(3.3,5.1));
    float breakUp=sin(26.0*phase+drift);
    float width=.032+.045*uv.y+.064*smoothstep(.84,1.0,uv.y);
    mvPosition.xyz+=across*(width*uv.x+.014*breakUp*uv.y);
    gl_Position=projectionMatrix*mvPosition;
    vFan=vec3(uv,phase*53.0+drift);`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>',`#include <common>
    varying vec3 vFan;`)
   .replace('#include <color_fragment>',`#include <color_fragment>
    // Lose the fast glints before they shimmer at a distance.
    float detail=1.0-smoothstep(.7,2.8,fwidth(vFan.z));
    float glint=detail*sin(vFan.z+vFan.x*3.0);
    float edge=abs(vFan.x);
    float body=1.0-smoothstep(.12,1.0,edge);
    diffuseColor.a=body*(.77+vFan.y*(.23*glint-.21));
    diffuseColor.rgb*=1.03+.20*glint-.24*edge;`);
 };
 return new T.Mesh(geometry,material);
}

// Original optical response, using only the surveyed jet positions. The
// photo sets the direction for the colour; its pixels are not used.
function installBasinWater(material:T.MeshStandardMaterial,jets:T.Vector2[],time:{value:number},fans:boolean){
 const anchors={value:jets};
 const axes=fans?jets.map((_,i)=>new T.Vector2(Math.cos(i*FAN_TURN),Math.sin(i*FAN_TURN))):undefined;
 material.customProgramCacheKey=()=> fans?'taivani-water-fans-v1':'taivani-water-v2';
 material.onBeforeCompile=shader=>{
  shader.uniforms.taivaniTime=time;
  shader.uniforms.taivaniJets=anchors;
  if(axes)shader.uniforms.taivaniAxes={value:axes};
  shader.vertexShader=shader.vertexShader.replace('#include <common>','#include <common>\nvarying vec2 vTaivaniMetres;')
   .replace('#include <begin_vertex>','#include <begin_vertex>\nvTaivaniMetres=position.xz;');
  shader.fragmentShader=shader.fragmentShader.replace('#include <common>',`#include <common>
   varying vec2 vTaivaniMetres;
   uniform float taivaniTime;
   ${fans?'uniform vec2 taivaniAxes[3];':''}
   uniform vec2 taivaniJets[3];`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
   // Fade detail before the rings are too small for portrait pixels.
   float pixel = max(length(dFdx(vTaivaniMetres)),length(dFdy(vTaivaniMetres)));
   float detail = 1.0-smoothstep(.08,.44,pixel);
   float t = taivaniTime;
   vec2 breezeA = vec2(.8,.6), breezeB = vec2(-.44,.898);
   vec2 slope = .07*breezeA*cos(dot(vTaivaniMetres,breezeA)*3.2+t*.72)
               +.035*breezeB*cos(dot(vTaivaniMetres,breezeB)*5.6-t*.93);
   float surfaceLight=0.0;
   for(int i=0;i<3;i++){
    vec2 d = vTaivaniMetres-taivaniJets[i];
    float r = length(d);
    float envelope = smoothstep(.13,.65,r)*(1.0-smoothstep(1.75,5.7,r));
    float wave=cos(r*8.5-t*4.1);
    slope += .14*envelope*wave*d/max(.15,r);
    surfaceLight+=.041*envelope*wave+.048*(1.0-smoothstep(.2,.95,r));
    ${fans?`
    // Fold the fan into one octant. The nearest landing is either an axis
    // or a diagonal. Foam lives on the water itself, never a second plane.
    if(r<2.1){
     vec2 axis=taivaniAxes[i];
     vec2 q=abs(vec2(dot(axis,d),dot(vec2(-axis.y,axis.x),d)));
     float radial=max(max(q.x,q.y),.70710678*(q.x+q.y));
     float span=${FAN_SPAN};
     float contact=dot(d,d)+span*(span-2.0*radial);
     float foam=1.0-smoothstep(.006,.114,contact);
     foam+=.70*(1.0-smoothstep(.14,.52,r));
     surfaceLight+=foam*(.50+.13*wave);
    }`:''}
   }
   normal=normalize(normal + mat3(viewMatrix)*vec3(slope.x,0.0,slope.y)*detail);
   // Modest grazing sky response, with a dark, still-readable water base.
   float fresnel=pow(1.0-clamp(abs(dot(normal,normalize(vViewPosition))),0.0,1.0),5.0);
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.095,.135,.13),fresnel*.30);
   diffuseColor.rgb+=vec3(.47,.62,.55)*surfaceLight*detail;
   `);
 };
}

/** Mapped Taivani basin and jet locations. The hollow stone coping and water
 * depths are original render geometry, not measurements; no road/track or
 * walking collider is added. */
export class RiniaFountain {
 readonly group=new T.Group();
 private readonly water:T.Points|T.Mesh;
 private readonly basinTime={value:0};
 private lastPose=Number.NaN;
 private disposed=false;
 constructor(private readonly shadedWater=false,careerDetail=false){
  const source=LANDMARK_DATA.fountain;
  this.group.name='Parku Rinia · Taivani mapped fountain';
  this.group.userData={osm:source.id,jetSources:source.jets.map(j=>j.id)};
  const cx=source.p.reduce((a,p)=>a+p[0],0)/source.p.length;
  const cz=source.p.reduce((a,p)=>a+p[1],0)/source.p.length;
  const outline=source.p.map(p=>new T.Vector2(p[0],-p[1]));
  // The existing outline is the exterior rim, not the water surface. Inset
  // the inner face 2.2% toward the pond centre, keeping all 43 mapped perimeter points.
  const inner=source.p.map(p=>new T.Vector2(cx+(p[0]-cx)*.978,-(cz+(p[1]-cz)*.978)));
  const rimShape=new T.Shape(outline);
  rimShape.holes.push(new T.Path([...inner].reverse()));
  const basin=new T.Mesh(new T.ExtrudeGeometry(rimShape,{depth:COPING_HEIGHT,bevelEnabled:false}).rotateX(-Math.PI/2),new T.MeshStandardMaterial({color:0xa6a299,roughness:.89}));
  basin.name='Parku Rinia fountain basin';basin.receiveShadow=true;this.group.add(basin);
  const poolGeometry=new T.ShapeGeometry(new T.Shape(inner)).rotateX(-Math.PI/2);
  const positions=poolGeometry.getAttribute('position');
  const colors=new Float32Array(positions.count*3);
  const shallow=new T.Color(shadedWater?0x596443:0x6d928b),dark=new T.Color(shadedWater?0x303c2b:0x376364),color=new T.Color();
  for(let i=0;i<positions.count;i++){
   const x=positions.getX(i),z=positions.getZ(i);
   // Broad colour variation picks out the stone edge without a noisy
   // repeating texture or another render pass.
   const brightness=.55+.3*Math.sin(x*.13+z*.17);
   color.copy(dark).lerp(shallow,brightness).toArray(colors,i*3);
  }
  poolGeometry.setAttribute('color',new T.BufferAttribute(colors,3));
  const waterMaterial=new T.MeshStandardMaterial({vertexColors:true,roughness:shadedWater?.30:.29,metalness:shadedWater?.04:.13});
  if(shadedWater)installBasinWater(waterMaterial,source.jets.map(j=>new T.Vector2(j.p[0],j.p[1])),this.basinTime,careerDetail);
  const pool=new T.Mesh(poolGeometry,waterMaterial);
  pool.position.y=WATER_LEVEL;pool.name='Parku Rinia fountain water';this.group.add(pool);
  if(careerDetail&&shadedWater){
   this.water=fountainFans(this.basinTime);
   this.water.name='Parku Rinia animated fountain jets';
   this.group.add(this.water);
   return;
  }
  this.water=new T.Points(new T.BufferGeometry().setAttribute('position',new T.BufferAttribute(new Float32Array(source.jets.length*48*3),3).setUsage(T.DynamicDrawUsage)),new T.PointsMaterial({color:0xd5edf2,size:.19,transparent:true,opacity:.74,depthWrite:false}));
  const spray=this.water.material as T.PointsMaterial;
  if(shadedWater){
  spray.customProgramCacheKey=()=> 'taivani-round-spray-v1';
  spray.onBeforeCompile=shader=>{
   shader.fragmentShader=shader.fragmentShader.replace('#include <alphatest_fragment>',`
    vec2 mist=gl_PointCoord-.5;
    diffuseColor.a*=1.0-smoothstep(.14,.25,dot(mist,mist));
    #include <alphatest_fragment>`);
  };
  }
  this.water.name='Parku Rinia animated fountain jets';this.water.frustumCulled=false;this.group.add(this.water);
  this.update(0);
 }
 update(seconds:number,viewer?:{x:number;z:number},battery=false){
  if(this.disposed)return;
  const jets=LANDMARK_DATA.fountain.jets,centre=jets[0].p;
  this.group.visible=!viewer||Math.hypot(viewer.x-centre[0],viewer.z-centre[1])<(battery?180:450);
  if(!this.group.visible)return;
  // Freeze jets on Battery; the vertex buffer is written only on a pose change.
  const pose=battery?0:Number.isFinite(seconds)?seconds*.6:0;
  if(pose===this.lastPose)return;
  this.lastPose=pose;
  this.basinTime.value=pose;
  if(this.water instanceof T.Mesh)return;
  const p=this.water.geometry.getAttribute('position') as T.BufferAttribute;
  for(let j=0;j<jets.length;j++)for(let i=0;i<48;i++){
   const a=this.shadedWater?i*2.399963+j*.7:(i%8)*Math.PI/4;
   const phase=(Math.imul(i+1,0x45d9f3b)^Math.imul((i+1)*(i+1),0x119de1f3))>>>0;
   const t=((pose+(this.shadedWater?phase/4294967296:Math.floor(i/8)/6))%1+1)%1;
   p.setXYZ(j*48+i,jets[j].p[0]+Math.cos(a)*t*2,WATER_LEVEL+Math.sin(t*Math.PI)*(j===0?5.4:3.4),jets[j].p[1]+Math.sin(a)*t*2);
  }
  p.needsUpdate=true;
 }
 dispose(){
  if(this.disposed)return;this.disposed=true;
  this.group.removeFromParent();this.group.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Points){o.geometry.dispose();(o.material as T.Material).dispose();}});this.group.clear();
 }
}
