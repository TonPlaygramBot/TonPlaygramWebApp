import * as T from 'three';
import type {SnowRoute} from './contracts';
export interface SnowLaunchVisualState{armed:boolean;tension:number;dt:number}
const SEGMENTS=32,LANES=4,VERTS=(SEGMENTS+1)*LANES,RETRACT=.36;
const FRAC=[-1,-.75,.75,1],TINT=[0x18364a,0x47c7e6,0x47c7e6,0x18364a];
const ANCHOR_S=4.8,clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
const finite=(...x:number[])=>x.every(Number.isFinite);
const activeLimit=(width:number)=>Math.max(.12,width*.29-.28);
type Anchor={side:number;distance:number;lateral:number;base:T.Vector3;top:T.Vector3;worldDirection:T.Vector3};
export function planSnowLaunch(route:SnowRoute):readonly Anchor[]{
 if(!route.sampleWorld||!Number.isFinite(route.length)||route.length<10)throw Error('Launch presentation requires exact snow surface');
 const w=route.widthAt(ANCHOR_S),center=route.sample(ANCHOR_S,0),margin=activeLimit(w)+.55+.22+.20;
 if(!finite(w,center.x,center.y,center.z)||w<7.5||margin+.22>w*.5-.16)throw Error('Launch decorations have no validated shoulder clearance');
 // Original sport start furniture: non-blocking, beyond full player/AI swept envelope.
 // No road, terrain, collision, or real-world mechanical parameters are modified.
 return Object.freeze([-1,1].map(side=>{
  const lateral=side*margin,p=route.sample(ANCHOR_S,lateral);
  if(!finite(p.x,p.y,p.z,p.tangentX,p.tangentZ))throw Error('Invalid launch shoulder');
  const base=new T.Vector3(p.x,p.y-.018,p.z),top=new T.Vector3(p.x,Math.max(p.y+1.15,center.y+.31),p.z);
  if(top.y-base.y>3.5)throw Error('Launch decoration exceeds the approved visual envelope');
  return {side,distance:ANCHOR_S,lateral,base,top,worldDirection:new T.Vector3(p.tangentX,0,p.tangentZ).normalize()};
 }));
}
// Virtual race decorations only. Rear graphic is deliberately outside the
// playable snow ribbon. The route cap provides the authored visual reference;
// nothing here extends the physics/collision surface or models a real device.
const REAR_VIEW=-1.18;
type RibbonPoint={position:T.Vector3;floor:number;clearance:number};
function displayPoint(route:SnowRoute,distance:number,lateral:number){
 const p=route.sample(Math.max(0,distance),lateral),tail=Math.min(0,distance);
 return {position:new T.Vector3(p.x+p.tangentX*tail,p.y,p.z+p.tangentZ*tail),floor:p.y};
}
function rearBand(route:SnowRoute,anchor:Anchor,sideProgress:number,rearProgress:number,tension:number):RibbonPoint[]|null{
 const points:RibbonPoint[]=[];
 // U-shaped stage dressing: each side stays outside the racer lane until
 // it joins its half of the rear stripe. At GO the stripe vanishes back
 // toward the shoulders before the side decoration shrinks away.
 const lateral=anchor.lateral;
 const endDistance=REAR_VIEW+(anchor.distance-REAR_VIEW)*sideProgress;
 const centerLateral=lateral*rearProgress;
 for(let i=0;i<=SEGMENTS;i++){
  const t=i/SEGMENTS;
  let distance:number,lat:number;
  if(t<=.50){distance=anchor.distance+(endDistance-anchor.distance)*(t*2);lat=lateral;}
  else{distance=endDistance;lat=lateral+(centerLateral-lateral)*((t-.5)*2);}
  const d=displayPoint(route,distance,lat),p=d.position;
  p.y+=.24+.06*tension;
  if(i===0)p.copy(anchor.top);
  else if(distance>=0){
    const sample=route.sampleWorld?.(p.x,p.z);
    if(!sample)return null;
    p.y=Math.max(p.y,sample.y+.095);
  }
  if(!finite(p.x,p.y,p.z)||p.y-d.floor<.065)return null;
  points.push({position:p,floor:d.floor,clearance:p.y-d.floor});
 }
 // Validate centre and both ribbon edges against exact visible sports
 // terrain where present. Behind the cap the graphic remains above the cap
 // top reference. This is not a collision surface or a simulated mechanism.
 const constraints:{i:number;t:number;floor:number}[]=[];
 for(let i=0;i<SEGMENTS;i++){
  const a=points[i].position,b=points[i+1].position;
  const tangent=new T.Vector3().subVectors(b,a);tangent.y=0;
  if(tangent.lengthSq()<1e-10)continue;
  tangent.normalize();const side=new T.Vector3(tangent.z,0,-tangent.x);
  for(const t of [.25,.5,.75]){
   let floor=-Infinity;
   for(const off of [-.052,0,.052]){
    const p=a.clone().lerp(b,t).addScaledVector(side,off);
    const ground=route.sampleWorld?.(p.x,p.z);
    if(ground)floor=Math.max(floor,ground.y);
   }
   if(Number.isFinite(floor))constraints.push({i,t,floor});
  }
 }
 for(let pass=0;pass<3;pass++)for(const {i,t,floor} of constraints){
  const a=points[i].position,b=points[i+1].position,delta=floor+.042-(a.y+(b.y-a.y)*t);
  if(delta>0){if(i===0)b.y+=delta/t;else{a.y+=delta;b.y+=delta;}}
 }
 for(const {i,t,floor} of constraints){
  const a=points[i].position,b=points[i+1].position;
  if(a.y+(b.y-a.y)*t-floor<.012)return null;
 }
 for(const p of points)p.clearance=p.position.y-p.floor;
 return points;
}
function latheProfile(rows:[number,number][]) {return new T.LatheGeometry(rows.map(([r,y])=>new T.Vector2(r,y)),14);}
function disposeMesh(mesh:T.InstancedMesh){mesh.dispose();}
export function createSnowLaunchVisual(route:SnowRoute,sled:T.Object3D){
 const anchors=planSnowLaunch(route),group=new T.Group();
 if(!sled||!sled.isObject3D)throw Error('Verified sports sled presentation unavailable');group.name='Winter sport · launch ribbon presentation';
 const ownedResources:{dispose():void}[]=[],own=<M extends {dispose():void}>(m:M)=>{ownedResources.push(m);return m};
 const matrix=new T.Matrix4(),quat=new T.Quaternion(),tmp=new T.Vector3(),size=new T.Vector3(),instanced:T.InstancedMesh[]=[];
 try{
  // Closed pylon silhouette with rounded feet and integrated decorative bands.
  // Original game prop, no replica of a functional real-world device.
  const body=own(latheProfile([[0,0],[.10,0],[.15,.015],[.16,.045],[.13,.075],[.075,.10],[.062,.17],[.065,.83],[.092,.91],[.092,.96],[.06,1],[0,1]]));
  const bodyMat=own(new T.MeshStandardMaterial({color:0x193347,roughness:.43,metalness:.38}));
  const pillars=new T.InstancedMesh(body,bodyMat,anchors.length);pillars.name='Decorative sport launch pylons';instanced.push(pillars);
  const cap=own(latheProfile([[0,0],[.074,0],[.085,.12],[.085,.7],[.07,1],[0,1]]));
  const capMat=own(new T.MeshStandardMaterial({color:0xc3eaf2,roughness:.34,metalness:.66}));
  const collars=new T.InstancedMesh(cap,capMat,anchors.length);collars.name='Brushed alloy pylon collars';instanced.push(collars);
  const accent=own(latheProfile([[0,0],[.088,0],[.095,.12],[.095,.80],[.088,1],[0,1]]));
  const accentMat=own(new T.MeshStandardMaterial({color:0x45c9e6,roughness:.58,metalness:.06,emissive:0x236775,emissiveIntensity:.12}));
  const bands=new T.InstancedMesh(accent,accentMat,anchors.length);bands.name='Ice blue launch accents';instanced.push(bands);
  for(const [i,a] of anchors.entries()){
   const height=a.top.y-a.base.y;matrix.compose(a.base,quat,size.set(1,height,1));pillars.setMatrixAt(i,matrix);
   matrix.compose(tmp.copy(a.top).add(new T.Vector3(0,-.14,0)),quat,size.set(1,.145,1));collars.setMatrixAt(i,matrix);
   matrix.compose(tmp.copy(a.top).add(new T.Vector3(0,-.32,0)),quat,size.set(1,.12,1));bands.setMatrixAt(i,matrix);
  }
  for(const m of instanced){m.instanceMatrix.needsUpdate=true;m.computeBoundingSphere();group.add(m);}
  const pos=new Float32Array(2*VERTS*3),norm=new Float32Array(pos.length),colors=new Float32Array(pos.length),indices=new Uint16Array(SEGMENTS*3*6*2);let ix=0;
  const color=new T.Color();for(let s=0;s<2;s++)for(let i=0;i<=SEGMENTS;i++)for(let j=0;j<LANES;j++){color.set(TINT[j]);const k=(s*VERTS+i*LANES+j)*3;colors.set([color.r,color.g,color.b],k);if(i<SEGMENTS&&j<LANES-1){const a=s*VERTS+i*LANES+j,b=a+LANES;indices.set([a,b,a+1,a+1,b,b+1],ix);ix+=6;}}
  const geo=own(new T.BufferGeometry());geo.setAttribute('position',new T.BufferAttribute(pos,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('normal',new T.BufferAttribute(norm,3).setUsage(T.DynamicDrawUsage));geo.setAttribute('color',new T.BufferAttribute(colors,3));geo.setIndex(new T.BufferAttribute(indices,1));geo.setDrawRange(0,0);
  const ribbonMat=own(new T.MeshStandardMaterial({vertexColors:true,roughness:.72,metalness:0,side:T.DoubleSide}));const ribbons=new T.Mesh(geo,ribbonMat);ribbons.name='Soft decorative start ribbons';ribbons.frustumCulled=false;ribbons.visible=false;group.add(ribbons);
  // Two stylized rear catch indicators. These are animated symbols, not
  // real clamps or a physical launching mechanism.
  const catchGeo=own(new T.BoxGeometry(.22,.13,.08));
  const catchMat=own(new T.MeshStandardMaterial({color:0x1d4355,roughness:.4,metalness:.3,emissive:0x257e92,emissiveIntensity:.35}));
  const catchMesh=new T.InstancedMesh(catchGeo,catchMat,2);catchMesh.name='Virtual rear release indicators';catchMesh.frustumCulled=false;catchMesh.visible=false;group.add(catchMesh);instanced.push(catchMesh);
  let dead=false,wasArmed=false,retract=0,previousTension=0,valid=false,paths:RibbonPoint[][]=[],ends:T.Vector3[]=[],catchOpen=false;
  function hide(){ribbons.visible=false;catchMesh.visible=false;geo.setDrawRange(0,0);paths=[];}
  function reset(){if(dead)return;wasArmed=false;retract=0;previousTension=0;valid=false;paths=[];ends=[];catchOpen=false;hide();}
  function updateCatch(progress:number){
   const p=route.sample(0,0);const yaw=Math.atan2(p.tangentX,p.tangentZ),up=new T.Vector3(0,1,0);
   for(const [i,side] of [-1,1].entries()){
    const d=displayPoint(route,REAR_VIEW,side*(.17+progress*.42));
    d.position.y+=.19;
    quat.setFromAxisAngle(up,yaw+side*progress*.7);
    matrix.compose(d.position,quat,size.set(1,1,1));catchMesh.setMatrixAt(i,matrix);
   }
   catchMesh.instanceMatrix.needsUpdate=true;catchMesh.visible=true;catchOpen=progress>0;
  }
  function update(state:SnowLaunchVisualState){
   if(dead)return;if(!finite(state.tension,state.dt)||state.dt<0){valid=false;hide();return;}
   const tension=clamp(state.tension,0,1),dt=clamp(state.dt,0,.1);
   if(state.armed){
    wasArmed=true;retract=0;previousTension=tension;updateCatch(0);
   }else{
    if(wasArmed){wasArmed=false;retract=Number.EPSILON;updateCatch(.01);}
    if(retract===0||retract>=1){hide();return;}
    retract=Math.min(1,retract+dt/RETRACT);
    if(retract>=1){hide();valid=true;return;}
    updateCatch(Math.min(1,retract*4));
   }
   const drawTension=state.armed?tension:previousTension*(1-retract),width=.047-.012*drawTension;
   const rearProgress=state.armed?0:Math.min(1,retract*2);
   const sideProgress=state.armed?0:Math.max(0,retract*2-1);
   paths=anchors.map(a=>rearBand(route,a,sideProgress,rearProgress,drawTension)).filter((x):x is RibbonPoint[]=>x!==null);
   ends=paths.map(p=>p.at(-1)!.position.clone());
   if(paths.length!==2){valid=false;hide();return;}
   const tangent=new T.Vector3(),side=new T.Vector3(),normal=new T.Vector3(),worldUp=new T.Vector3(0,1,0);
   for(let s=0;s<2;s++)for(let i=0;i<=SEGMENTS;i++){
    const path=paths[s],p=path[i].position;
    tangent.subVectors(path[Math.min(SEGMENTS,i+1)].position,path[Math.max(0,i-1)].position).normalize();
    side.crossVectors(worldUp,tangent).normalize();if(side.lengthSq()<.5)side.set(1,0,0);normal.crossVectors(tangent,side).normalize();
    for(let j=0;j<LANES;j++){const k=(s*VERTS+i*LANES+j)*3,point=p.clone().addScaledVector(side,width*FRAC[j]);pos.set([point.x,point.y,point.z],k);norm.set([normal.x,normal.y,normal.z],k);}
   }
   geo.attributes.position.needsUpdate=true;geo.attributes.normal.needsUpdate=true;geo.setDrawRange(0,indices.length);ribbons.visible=true;valid=true;
  }
  function inspect(){return {armed:wasArmed,retract,valid,visible:ribbons.visible,anchors,paths:paths.map(p=>p.map(v=>({position:v.position.clone(),floor:v.floor,clearance:v.clearance}))),endpoints:ends.map(v=>v.clone()),catchVisible:catchMesh.visible,catchOpen,geometryCount:5,drawGroups:(ribbons.visible?4:3)+(catchMesh.visible?1:0)};}
  function dispose(){if(dead)return;reset();dead=true;group.removeFromParent();group.clear();for(const m of instanced)disposeMesh(m);for(const m of ownedResources)m.dispose();}
  return {group,update,reset,dispose,inspect};
 }catch(error){group.clear();for(const m of instanced)disposeMesh(m);for(const m of ownedResources)m.dispose();throw error;}
}
