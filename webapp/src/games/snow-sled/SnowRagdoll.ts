import * as T from 'three';
import * as C from 'cannon-es';
import {measureWinterSignedHinge,computeWinterSignedStop} from './winterSignedHinge.mjs';

/** Reversible snow-sports crash sequence; physics proxies do not represent injury. */
export type Vector={x:number;y:number;z:number};
export type SnowCrashReason='obstacle'|'racer-contact'|'boundary'|'hard-landing'|'balance'|'overturn';
export interface CrashTelemetry {speed:number;boundaryImpact?:number;lateralAcceleration?:number;landingSpeed?:number;yawRate?:number;grounded?:boolean;}
export interface CrashContact {kind:'obstacle'|'racer-contact';relativeNormalSpeed:number;}
export interface CrashObservation {contact?:CrashContact; overturnRadians?:number;}
export function evaluateSnowCrash(frame:CrashTelemetry,observation:CrashObservation={}):SnowCrashReason|null {
 const finite=(x:number|undefined)=>Number.isFinite(x)?x!:0;
 const speed=Math.max(0,finite(frame.speed));
 if(speed<2.5)return null;
 if(observation.contact&&speed>4.8&&finite(observation.contact.relativeNormalSpeed)>4.0)return observation.contact.kind;
 if(speed>5.5&&finite(frame.boundaryImpact)>2.9)return 'boundary';
 if(frame.grounded!==false&&finite(frame.landingSpeed)>4.5&&speed>4.5)return 'hard-landing';
 if(Math.abs(finite(observation.overturnRadians))>1.12)return 'overturn';
 if(speed>5.5&&Math.abs(finite(frame.lateralAcceleration))>9.5&&Math.abs(finite(frame.yawRate))>.32)return 'balance';
 // Corner-cutting instability has a measured lateral acceleration; no random crash.
 return null;
}
export interface CrashRoute {sampleWorld?(x:number,z:number):{y:number}|null;geometry:{positions:ArrayLike<number>;indices:ArrayLike<number>};sample(s:number,lateral:number):{x:number;y:number;z:number;tangentX:number;tangentZ:number;slope:number;width:number};}
export function snowCrashLaunchVelocity(route:CrashRoute,frame:{distance:number;lateral:number;speed:number;lateralSpeed:number}):Vector {
 const p=route.sample(frame.distance,frame.lateral),w=Math.max(.01,p.width/2),a=route.sample(frame.distance,T.MathUtils.clamp(frame.lateral-.05,-w,w)),b=route.sample(frame.distance,T.MathUtils.clamp(frame.lateral+.05,-w,w));
 const grade=(b.y-a.y)/Math.max(.001,Math.hypot(b.x-a.x,b.z-a.z));
 const t=Math.hypot(p.tangentX,p.tangentZ); if(t<1e-8)throw new Error('Invalid crash route direction');
 const tx=p.tangentX/t,tz=p.tangentZ/t;
 return {x:tx*frame.speed-tz*frame.lateralSpeed,y:p.slope*frame.speed+grade*frame.lateralSpeed,z:tz*frame.speed+tx*frame.lateralSpeed};
}
export interface CollisionBox {center:Vector;halfExtents:Vector;yaw?:number;}
export interface WinterSignedJoint {name:string;parent:string;bind:T.Quaternion;primary:T.Vector3;hinge:T.Vector3;minFlex:number;maxFlex:number;maxSpread:number;maxTwist:number;maxAxisDeviation:number;}
export interface SnowCrashOptions {signedHinges?:ReadonlyMap<string,WinterSignedJoint>;rider:T.Object3D;sled:T.Object3D;route:CrashRoute;/** Actual, reviewed map solids only. */collisionBoxes?:readonly CollisionBox[];/** Exact datum only if verified on this route. */baseGroundY?:number;}
export interface SnowCrashBegin {linearVelocity:Vector;angularVelocity?:Vector;/** Optional external impulse, e.g. an impact explicitly resolved outside this world. Do not apply the same collision twice. */sledImpulse?:Vector;}
export interface SnowCrashContact {x:number;y:number;z:number;relativeSpeed:number;kind:'rider'|'sled';effect:'impact'|'slide';}
type Saved={object:T.Object3D;p:T.Vector3;q:T.Quaternion;s:T.Vector3};
type SphereFit={offset:T.Vector3;radius:number};
type PartTemplate={name:string;bone:T.Bone;parent?:string;mass:number;shapes:SphereFit[];com:T.Vector3;angle:number};
type Part={template:PartTemplate;body:C.Body;localAnchor:C.Vec3};
const STEP=1/120,MAX_SECONDS=6,STATIC=1,RIDER=2,SLED=4;
const PREFIX='mixamorig';
const cv=(x:Vector)=>new C.Vec3(x.x,x.y,x.z);
const tv=(x:Vector)=>new T.Vector3(x.x,x.y,x.z);
const cq=(x:T.Quaternion)=>new C.Quaternion(x.x,x.y,x.z,x.w);
const tq=(x:C.Quaternion)=>new T.Quaternion(x.x,x.y,x.z,x.w);
const numeric=(v:Vector)=>[v.x,v.y,v.z].every(Number.isFinite);
const save=(o:T.Object3D):Saved=>({object:o,p:o.position.clone(),q:o.quaternion.clone(),s:o.scale.clone()});
const restore=(s:Saved)=>{s.object.position.copy(s.p);s.object.quaternion.copy(s.q);s.object.scale.copy(s.s);};
const point=(b:T.Bone)=>b.getWorldPosition(new T.Vector3());
function partName(name:string){
 const s=name.replace(PREFIX,'');
 for(const side of ['Left','Right']) {
  if(s.startsWith(side+'Hand'))return side+'Hand';
  if(s===side+'ToeBase')return side+'Foot';
  if(s===side+'Shoulder')return 'Spine2';
 }
 if(s==='Spine1')return 'Spine';
 if(s==='Neck')return 'Spine2';
 return s;
}
const specs:[string,string|undefined,number,number][]=[['Hips',undefined,8,0],['Spine','Hips',9,.38],['Spine2','Spine',16,.48],['Head','Spine2',5,.57]];
for(const side of ['Left','Right'])specs.push([side+'Arm','Spine2',2.2,1.10],[side+'ForeArm',side+'Arm',1.5,.85],[side+'Hand',side+'ForeArm',.6,.55],[side+'UpLeg','Hips',9,1.05],[side+'Leg',side+'UpLeg',4,.78],[side+'Foot',side+'Leg',1.2,.48]);
/** Fit a bounded compound of spheres to the visible, actual skinned clothing
 * cluster, using the exact source bone inverse. No separate mannequin. */
function fitPart(points:T.Vector3[],count:number):SphereFit[]{
 if(points.length<10)throw Error('Unverified crash body geometry');
 const mean=new T.Vector3();for(const p of points)mean.add(p);mean.divideScalar(points.length);
 let axis=new T.Vector3(0,1,0);
 // Covariance power iteration; if starting axis is coincident with a zero mode, use X.
 for(let i=0;i<9;i++){const n=new T.Vector3();for(const p of points){const d=p.clone().sub(mean);n.addScaledVector(d,d.dot(axis));}if(n.lengthSq()<1e-13){axis.set(1,0,0);continue;}axis.copy(n.normalize());}
 const projections=points.map(p=>p.clone().sub(mean).dot(axis));
 const min=Math.min(...projections),max=Math.max(...projections),range=Math.max(.0001,max-min);
 const bins=Array.from({length:count},()=>[] as T.Vector3[]);
 for(let k=0;k<points.length;k++)bins[Math.min(count-1,Math.floor((projections[k]-min)/range*count))].push(points[k]);
 const result:SphereFit[]=[];
 for(const bin of bins){if(!bin.length)continue;const centre=new T.Vector3();for(const p of bin)centre.add(p);centre.divideScalar(bin.length);
   const distances=bin.map(p=>p.distanceTo(centre)).sort((a,b)=>a-b);
   // Bounded collision-fitting percentile rejects isolated blend-joint spurs.
   const radius=T.MathUtils.clamp(distances[distances.length-1]+.008,.025,.24);
   result.push({offset:centre,radius});
 }
 return result;
}
function createTemplates(rider:T.Object3D):PartTemplate[]{
 rider.updateWorldMatrix(true,true);rider.updateMatrixWorld(true);
 const bones=new Map<string,T.Bone>();rider.traverse(o=>{if((o as T.Bone).isBone)bones.set(o.name,o as T.Bone);});
 if(bones.size!==52||specs.some(([n])=>!bones.has(PREFIX+n)))throw Error('Unexpected winter rider rig');
 const vertices=new Map(specs.map(([n])=>[n,[] as T.Vector3[]]));
 const inverses=new Map(specs.map(([n])=>[n,bones.get(PREFIX+n)!.matrixWorld.clone().invert()]));
 let meshes=0;
 rider.traverse(o=>{const m=o as T.SkinnedMesh;if(!m.isSkinnedMesh)return;meshes++;m.skeleton.update();const a=m.geometry.attributes;
 for(let i=0;i<a.position.count;i++){let k=0;for(let j=1;j<4;j++)if(a.skinWeight.array[i*4+j]>a.skinWeight.array[i*4+k])k=j;
  const b=m.skeleton.bones[a.skinIndex.array[i*4+k]],n=partName(b.name),list=vertices.get(n);if(!list)continue;
  list.push(m.getVertexPosition(i,new T.Vector3()).applyMatrix4(m.matrixWorld).applyMatrix4(inverses.get(n)!));
 }
 });
 if(!meshes)throw Error('Missing winter rider skin');
 return specs.map(([name,parent,mass,angle])=>{
  const shapes=fitPart(vertices.get(name)!,/Leg|Arm/.test(name)?4:3),com=new T.Vector3();for(const s of shapes)com.add(s.offset);com.divideScalar(shapes.length);
  return {name,bone:bones.get(PREFIX+name)!,parent,mass,shapes,com,angle};
 });
}
function setWorldRotation(o:T.Object3D,q:T.Quaternion){o.parent?.updateWorldMatrix(true,false);const inv=o.parent?o.parent.getWorldQuaternion(new T.Quaternion()).invert():new T.Quaternion();o.quaternion.copy(inv.multiply(q));o.updateWorldMatrix(false,true);}
function setWorldPosition(o:T.Object3D,p:T.Vector3){o.parent?.updateWorldMatrix(true,false);o.position.copy(o.parent?o.parent.worldToLocal(p.clone()):p);o.updateWorldMatrix(false,true);}
function createTerrain(route:CrashRoute){
 const positions=Array.from(route.geometry.positions),indices=Array.from(route.geometry.indices);
 if(!positions.length||positions.length%3||!indices.length||indices.length%3||positions.length>300000||indices.length>300000||positions.some(x=>!Number.isFinite(x))||indices.some(x=>!Number.isSafeInteger(x)||x<0||x>=positions.length/3))throw Error('Unvalidated crash terrain');
 // Split exact source triangles by centroid into bounded broadphase tiles.
 const tiles=new Map<string,{verts:number[];indices:number[];map:Map<number,number>;origin:C.Vec3}>();
 for(let i=0;i<indices.length;i+=3){const a=indices[i]*3,b=indices[i+1]*3,c=indices[i+2]*3,x=Math.floor((positions[a]+positions[b]+positions[c])/12),z=Math.floor((positions[a+2]+positions[b+2]+positions[c+2])/12),key=x+':'+z;
  let tile=tiles.get(key);if(!tile){tile={verts:[],indices:[],map:new Map(),origin:new C.Vec3(x*4,0,z*4)};tiles.set(key,tile);}
  for(const id of [indices[i],indices[i+1],indices[i+2]]){let dst=tile.map.get(id);if(dst===undefined){dst=tile.verts.length/3;tile.map.set(id,dst);tile.verts.push(positions[id*3]-tile.origin.x,positions[id*3+1],positions[id*3+2]-tile.origin.z);}tile.indices.push(dst);}
 }
 return [...tiles.values()].map(t=>({shape:new C.Trimesh(t.verts,t.indices),origin:t.origin}));
}
/** Physics is activated only after a host trigger; the ordinary sled race
 * stays on its existing fixed-step controller. Neither asset is cloned. */
export function createSnowRagdoll(o:SnowCrashOptions){
 const rider=o.rider,sled=o.sled;if(rider===sled||!rider.parent||!sled.parent)throw Error('Mount approved rider and sled separately first');
 const templates=createTemplates(rider),terrainShape=createTerrain(o.route);
 if(o.baseGroundY!==undefined&&!Number.isFinite(o.baseGroundY))throw Error('Invalid verified route datum');
 if((o.collisionBoxes?.length??0)>128)throw Error('Too many crash colliders');
 const boxes=(o.collisionBoxes??[]).map(b=>{if(!numeric(b.center)||!numeric(b.halfExtents)||Math.min(b.halfExtents.x,b.halfExtents.y,b.halfExtents.z)<=0||!Number.isFinite(b.yaw??0))throw Error('Invalid map crash collider');return b;});
 let world:C.World|null=null,parts:Part[]=[],sledBody:C.Body|null=null,sledOffset=new C.Vec3(),saved:Saved[]=[],carry=0,elapsed=0,rest=0,done=false,dead=false;
 const adjusted:Map<C.Body,Map<number,number>>=new Map();
 let contacts:SnowCrashContact[]=[],initialMomentum=new C.Vec3(),expectedMomentum=new C.Vec3();
 const pivotConstraints:C.PointToPointConstraint[]=[];
 const signedStops:{joint:WinterSignedJoint;parent:C.Body;child:C.Body}[]=[];
 let terrainSet=new Set<C.Body>();const lastSlide=new Map<C.Body,{point:C.Vec3;time:number}>();
 function removePhysics(){world=null;parts=[];sledBody=null;pivotConstraints.length=0;signedStops.length=0;adjusted.clear();contacts=[];terrainSet.clear();lastSlide.clear();carry=0;elapsed=0;rest=0;done=false;}
 function reset(){if(dead)return;for(const state of saved)restore(state);rider.updateWorldMatrix(true,true);sled.updateWorldMatrix(true,true);saved=[];removePhysics();}
 function begin(input:SnowCrashBegin){
  if(dead||world)return false;
  if(!numeric(input.linearVelocity)||!numeric(input.angularVelocity??{x:0,y:0,z:0})||!numeric(input.sledImpulse??{x:0,y:0,z:0}))throw Error('Invalid crash launch');
  const linear=cv(input.linearVelocity),omega=cv(input.angularVelocity??{x:0,y:0,z:0});
  if(linear.length()>50||omega.length()>16||cv(input.sledImpulse??{x:0,y:0,z:0}).length()>1660)throw Error('Out-of-range crash launch');
  saved=[save(rider),save(sled)];rider.traverse(x=>{if((x as T.Bone).isBone)saved.push(save(x));});
  rider.updateWorldMatrix(true,true);sled.updateWorldMatrix(true,true);
  const w=new C.World({gravity:new C.Vec3(0,-9.81,0),allowSleep:true});world=w;
  w.broadphase=new C.SAPBroadphase(w);const solver=w.solver as C.GSSolver;solver.iterations=28;solver.tolerance=1e-7;
  const snowMaterial=new C.Material('verified snow'),wear=new C.Material('winter clothing'),metal=new C.Material('sled');
  w.defaultContactMaterial.friction=.26;w.defaultContactMaterial.restitution=.015;
  w.addContactMaterial(new C.ContactMaterial(snowMaterial,wear,{friction:.48,restitution:.02,contactEquationStiffness:1e7,contactEquationRelaxation:3}));
  w.addContactMaterial(new C.ContactMaterial(snowMaterial,metal,{friction:.09,restitution:.04,contactEquationStiffness:1e7,contactEquationRelaxation:3}));
  terrainSet=new Set<C.Body>();for(const tile of terrainShape){const terrain=new C.Body({mass:0,shape:tile.shape,position:tile.origin,material:snowMaterial,collisionFilterGroup:STATIC,collisionFilterMask:RIDER|SLED});w.addBody(terrain);terrainSet.add(terrain);}
  if(o.baseGroundY!==undefined){if(!Number.isFinite(o.baseGroundY))throw Error('Invalid verified route datum');const ground=new C.Body({mass:0,shape:new C.Plane(),position:new C.Vec3(0,o.baseGroundY,0),material:snowMaterial,collisionFilterGroup:STATIC,collisionFilterMask:RIDER|SLED});ground.quaternion.setFromAxisAngle(new C.Vec3(1,0,0),-Math.PI/2);w.addBody(ground);terrainSet.add(ground);}
  for(const data of boxes){const b=new C.Body({mass:0,shape:new C.Box(cv(data.halfExtents)),position:cv(data.center),collisionFilterGroup:STATIC,collisionFilterMask:RIDER|SLED,material:snowMaterial});b.quaternion.setFromAxisAngle(new C.Vec3(0,1,0),data.yaw??0);w.addBody(b);}
  for(const t of templates){const bone=t.bone,q=bone.getWorldQuaternion(new T.Quaternion()),anchor=point(bone),center=t.com.clone().applyQuaternion(q).add(anchor);const b=new C.Body({mass:t.mass,position:cv(center),quaternion:cq(q),material:wear,linearDamping:.045,angularDamping:.18,allowSleep:true,sleepSpeedLimit:.18,sleepTimeLimit:.55,collisionFilterGroup:RIDER,collisionFilterMask:STATIC|SLED});
   for(const s of t.shapes)b.addShape(new C.Sphere(s.radius),cv(s.offset.clone().sub(t.com)));w.addBody(b);parts.push({template:t,body:b,localAnchor:cv(t.com.clone().negate())});
  }
  const sledQ=sled.getWorldQuaternion(new T.Quaternion()),sledP=sled.getWorldPosition(new T.Vector3()),com=new T.Vector3(0,.115,-.035);sledOffset=cv(com.clone().negate());
  const sb=new C.Body({mass:8,position:cv(com.clone().applyQuaternion(sledQ).add(sledP)),quaternion:cq(sledQ),material:metal,collisionFilterGroup:SLED,collisionFilterMask:STATIC|RIDER,linearDamping:.02,angularDamping:.12,allowSleep:true,sleepSpeedLimit:.18,sleepTimeLimit:.55});sledBody=sb;
  // Actual 0.604×0.280×1.287m sled: spheres approximate rounded runner/tread/seat contact.
  for(const x of [-.22,.22])for(const z of [-.48,-.24,0,.24,.48])sb.addShape(new C.Sphere(.052),cv(new T.Vector3(x,.055,z).sub(com)));
  for(const z of [-.41,-.21,.04,.26])sb.addShape(new C.Sphere(.080),cv(new T.Vector3(0,.16,z).sub(com)));
  for(const x of [-.22,.22])for(const z of [-.33,-.09])sb.addShape(new C.Sphere(.043),cv(new T.Vector3(x,.19,z).sub(com)));
  w.addBody(sb);
  const by=new Map(parts.map(p=>[p.template.name,p]));
  for(const part of parts){if(!part.template.parent)continue;const parent=by.get(part.template.parent)!,joint=cv(point(part.template.bone)),pa=new C.Vec3(),pb=new C.Vec3();
   parent.body.pointToLocalFrame(joint,pa);part.body.pointToLocalFrame(joint,pb);
   // Both initial cone axes agree in WORLD space, so switching from pose has no snap.
   const axis=new C.Vec3();part.body.position.vsub(joint,axis);if(axis.length()<.02)axis.set(0,1,0);axis.normalize();
   const aa=new C.Vec3(),ab=new C.Vec3();parent.body.vectorToLocalFrame(axis,aa);part.body.vectorToLocalFrame(axis,ab);
   const j=o.signedHinges?.get(part.template.name);const c=j?new C.HingeConstraint(parent.body,part.body,{pivotA:pa,pivotB:pb,axisA:cv(j.hinge.clone().applyQuaternion(j.bind)),axisB:cv(j.hinge),maxForce:80000,collideConnected:false}):new C.ConeTwistConstraint(parent.body,part.body,{pivotA:pa,pivotB:pb,axisA:aa,axisB:ab,angle:part.template.angle,twistAngle:Math.PI*.92,maxForce:8e4,collideConnected:false});
   if(j)addSignedLimitEquations(c as C.HingeConstraint,j);w.addConstraint(c);pivotConstraints.push(c);
   const signedJoint=o.signedHinges?.get(part.template.name);if(signedJoint){if(signedJoint.parent!==parent.template.name)throw Error('Signed sports hinge hierarchy mismatch');signedStops.push({joint:signedJoint,parent:parent.body,child:part.body});}
  }
  const dynamic=[...parts.map(p=>p.body),sb];let mass=0;const centre=new C.Vec3();for(const body of dynamic){mass+=body.mass;centre.vadd(body.position.scale(body.mass),centre);}centre.scale(1/mass,centre);
  initialMomentum.setZero();
  for(const body of dynamic){const radial=body.position.vsub(centre),rotational=omega.cross(radial);body.velocity.copy(linear.vadd(rotational));body.angularVelocity.copy(omega);initialMomentum.vadd(body.velocity.scale(body.mass),initialMomentum);}
  expectedMomentum=linear.scale(mass);
  if(input.sledImpulse){const impulse=cv(input.sledImpulse);sb.applyImpulse(impulse);expectedMomentum.vadd(impulse,expectedMomentum);initialMomentum.vadd(impulse,initialMomentum);}
  // Conservative fitted proxies can overlap the seated sled. Remove only these
  // proxy overlaps by shrinking the sled-facing sphere radius slightly, not the actual skin.
  // Remaining true contacts are solved as independent bodies.
  let overlapCount=0;
  for(const part of parts){const b=part.body;for(let i=0;i<b.shapes.length;i++){
   const a=b.shapes[i] as C.Sphere,ap=b.pointToWorldFrame(b.shapeOffsets[i]);let allowed=a.radius;
   for(let j=0;j<sb.shapes.length;j++){const p=sb.shapes[j] as C.Sphere,bp=sb.pointToWorldFrame(sb.shapeOffsets[j]);const distance=ap.distanceTo(bp);allowed=Math.min(allowed,distance-p.radius+.004);}
   if(allowed<a.radius){overlapCount++;let row=adjusted.get(b);if(!row){row=new Map();adjusted.set(b,row);}row.set(i,a.radius);a.radius=Math.max(a.radius*.64,allowed);a.updateBoundingSphereRadius();}
  }b.updateBoundingRadius();b.updateMassProperties();b.aabbNeedsUpdate=true;}
  // Contact observations are bounded and only static-snow contacts are emitted
  // to the host's snow spray/trail system; never emit graphic injury effects.
  for(const body of dynamic)body.addEventListener('collide',e=>{const c=e.contact as C.ContactEquation;if(!c||!terrainSet.has(e.body)||contacts.length>=32)return;
   const speed=Math.abs(c.getImpactVelocityAlongNormal());if(!Number.isFinite(speed)||speed<.15)return;
   const p=c.bi===body?c.bi.position.vadd(c.ri):c.bj.position.vadd(c.rj);contacts.push({x:p.x,y:p.y,z:p.z,relativeSpeed:Math.min(20,speed),kind:body===sb?'sled':'rider',effect:'impact'});
  });
  return {bodies:dynamic.length,joints:pivotConstraints.length,mass,overlapProxyAdjustments:overlapCount,initialMomentum:{x:initialMomentum.x,y:initialMomentum.y,z:initialMomentum.z},expectedMomentum:{x:expectedMomentum.x,y:expectedMomentum.y,z:expectedMomentum.z}};
 }
 function sync(){
  if(!world||!sledBody)return;
  const hips=parts[0],desired=tv(hips.body.pointToWorldFrame(hips.localAnchor));
  // Hips position is preserved relative to the authored hierarchy; move the
  // entire rider root so the physical hip pivot and animated skeleton agree.
  setWorldPosition(rider,rider.getWorldPosition(new T.Vector3()).add(desired.sub(point(hips.template.bone))));
  // Source hierarchy order: parent before child, with local authored
  // translation and finger transforms unchanged throughout.
  for(const p of parts)setWorldRotation(p.template.bone,tq(p.body.quaternion));
  setWorldRotation(sled,tq(sledBody.quaternion));
  setWorldPosition(sled,tv(sledBody.pointToWorldFrame(sledOffset)));
  // Attached skinned meshes update their bindMatrixInverse in updateMatrixWorld,
  // not in the generic Object3D.updateWorldMatrix traversal.
  rider.updateMatrixWorld(true);sled.updateMatrixWorld(true);
 }
 function applySignedStops(){
  for(const {joint,parent,child} of signedStops){
   // Physics bodies carry source bone world quaternions. The measured
   // calibrated flex lives in exact bind-local coordinates.
   const parentQ=tq(parent.quaternion),local=parentQ.clone().invert().multiply(tq(child.quaternion)).normalize();
   const {flex}=measureWinterSignedHinge(joint,local);
   const axis=joint.hinge.clone().applyQuaternion(joint.bind).applyQuaternion(parentQ).normalize();
   const relative=tv(child.angularVelocity).sub(tv(parent.angularVelocity));
   const correction=computeWinterSignedStop(joint,flex,relative.dot(axis));
   if(correction===0)continue;
   // Internal equal and opposite torques: no forced pose, no artificial
   // linear impulse. Existing collision solver remains authoritative.
   const torque=cv(axis.multiplyScalar(correction));child.wakeUp();parent.wakeUp();child.applyTorque(torque);parent.applyTorque(torque.negate());
  }
 }
 function addSignedLimitEquations(hinge:C.HingeConstraint,joint:WinterSignedJoint){
 for(const lower of [true,false]){
  const eq=new C.Equation(hinge.bodyA,hinge.bodyB,0,5000);
  eq.setSpookParams(10000000,4,STEP);
  eq.computeB=function(h:number){
   const p=tq(this.bi.quaternion),local=p.clone().invert().multiply(tq(this.bj.quaternion)).normalize();
   const {flex}=measureWinterSignedHinge(joint,local),axis=cv(joint.hinge.clone().applyQuaternion(joint.bind).applyQuaternion(p).normalize());
   const sign=lower?1:-1,g=lower?flex-joint.minFlex:joint.maxFlex-flex;
   this.jacobianElementA.rotational.copy(axis.scale(-sign));this.jacobianElementB.rotational.copy(axis.scale(sign));
   this.jacobianElementA.spatial.setZero();this.jacobianElementB.spatial.setZero();
   return -g*this.a-this.computeGW()*this.b-h*this.computeGiMf();
  };hinge.equations.push(eq);
 }
}
 function advance(seconds:number){
  if(!world||!sledBody||dead)return null;
  if(!done&&Number.isFinite(seconds)&&seconds>0){carry+=Math.min(.125,seconds);while(carry+1e-12>=STEP&&!done){world.step(STEP);
   // Continuous bounded surface stamps supplement collision-onset spray.
   for(const c of world.contacts){const b=terrainSet.has(c.bi)?c.bj:terrainSet.has(c.bj)?c.bi:null;if(!b||!c.enabled||contacts.length>=32)continue;
    const p=terrainSet.has(c.bi)?c.bi.position.vadd(c.ri):c.bj.position.vadd(c.rj),v=b.getVelocityAtWorldPoint(p,new C.Vec3()),speed=Math.hypot(v.x,v.z),old=lastSlide.get(b);if(speed<.45||!numeric(p)||old&&(p.distanceTo(old.point)<.12||elapsed-old.time<.04))continue;
    lastSlide.set(b,{point:p.clone(),time:elapsed});contacts.push({x:p.x,y:p.y,z:p.z,relativeSpeed:Math.min(20,speed),kind:b===sledBody?'sled':'rider',effect:'slide'});
   }
   // Restore original skin-fit proxy radii once clear of the independent sled.
   for(const [body,row] of adjusted){let changed=false;for(const [i,r] of row){const p=body.pointToWorldFrame(body.shapeOffsets[i]);let clear=true;for(let j=0;j<sledBody.shapes.length;j++){const s=sledBody.shapes[j] as C.Sphere;if(p.distanceTo(sledBody.pointToWorldFrame(sledBody.shapeOffsets[j]))<r+s.radius+.008){clear=false;break;}}
      if(clear){const shape=body.shapes[i] as C.Sphere;shape.radius=r;shape.updateBoundingSphereRadius();row.delete(i);changed=true;}
   }if(changed){body.updateBoundingRadius();body.updateMassProperties();body.aabbNeedsUpdate=true;}if(!row.size)adjusted.delete(body);}
   carry=Math.max(0,carry-STEP);elapsed+=STEP;
   const bodies=[...parts.map(x=>x.body),sledBody];if(bodies.some(b=>!numeric(b.position)||!numeric(b.velocity)||b.position.y<-20||b.velocity.length()>60)){reset();throw Error('Invalid crash simulation state; restored rider and sled');}
   const maxSpeed=Math.max(...bodies.map(b=>b.velocity.length()));rest=maxSpeed<.35?rest+STEP:0;
   if(rest>.7||elapsed>=MAX_SECONDS)done=true;
  }sync();}
  const p=parts[0].body;const frame={elapsed,done,riderPosition:tv(p.position),sledPosition:tv(sledBody.position),riderVelocity:tv(p.velocity),sledVelocity:tv(sledBody.velocity),contacts:contacts.slice()};
  contacts=[];return frame;
 }
 function inspect(){if(!world||!sledBody)return null;const dynamic=[...parts.map(p=>p.body),sledBody];
  let momentum=new C.Vec3(),maxPivotError=0,maxBoneError=0;
  for(const b of dynamic)momentum.vadd(b.velocity.scale(b.mass),momentum);
  for(const c of pivotConstraints)maxPivotError=Math.max(maxPivotError,c.bodyA.pointToWorldFrame(c.pivotA).distanceTo(c.bodyB.pointToWorldFrame(c.pivotB)));
  for(const p of parts)maxBoneError=Math.max(maxBoneError,point(p.template.bone).distanceTo(tv(p.body.pointToWorldFrame(p.localAnchor))));
  return {bodyCount:dynamic.length,jointCount:pivotConstraints.length,elapsed,maxPivotError,maxBoneError,momentum,proxies:parts.map(({body,template})=>({name:template.name,spheres:body.shapes.map((q,i)=>({r:(q as C.Sphere).radius,p:body.pointToWorldFrame(body.shapeOffsets[i]).toArray()}))})),positions:dynamic.map(b=>b.position.toArray()),velocities:dynamic.map(b=>b.velocity.toArray())};
 }
 /** Only the actual settled world origins, never centres or timeout-only done. */
 function observeResting(){
  if(!world||!sledBody||!done||rest<=.7||dead)return null;
  const dynamic=[...parts.map(p=>p.body),sledBody];
  if(dynamic.some(b=>!numeric(b.position)||!numeric(b.velocity)||b.velocity.length()>.35))return null;
  const p=rider.getWorldPosition(new T.Vector3()),s=sled.getWorldPosition(new T.Vector3());
  // Ragdoll's translated model origin is not a ground datum once hips rotate.
  // Support comes only from actual rider collision proxy surface over the exact
  // triangle ribbon; no transforms or velocities are edited to pass this gate.
  let support:{x:number;y:number;z:number}|undefined,best=Infinity;
  if(o.route.sampleWorld)for(const part of parts){for(let i=0;i<part.body.shapes.length;i++){
   const shape=part.body.shapes[i];if(!(shape instanceof C.Sphere))continue;
   const c=part.body.pointToWorldFrame(part.body.shapeOffsets[i]),surface=o.route.sampleWorld(c.x,c.z),bottom=c.y-shape.radius;
   if(!surface||!Number.isFinite(surface.y)||Math.hypot(c.x-p.x,c.z-p.z)>1.65)continue;
   const gap=Math.abs(bottom-surface.y);if(gap<=.04&&gap<best){best=gap;support={x:c.x,y:bottom,z:c.z};}
  }}
  // Fail closed in the exact ribbon host: no valid physical support means no handoff.
  if(o.route.sampleWorld&&!support)return null;
  return {riderSupport:support,rider:{x:p.x,y:p.y,z:p.z},sled:{x:s.x,y:s.y,z:s.z},riderSpeed:Math.max(...parts.map(p=>p.body.velocity.length())),sledSpeed:sledBody.velocity.length()};
 }
 /** Host first validates this exact observation against its current route. Then
  * release only solver resources. Keep all physical world positions/quaternions
  * and original bone translations instead of restoring the pre-crash pose. */
 function releaseResting(){
  const observed=observeResting();if(!observed)return null;
  saved=[];removePhysics();return observed;
 }
 function restStatus(){const bodies=[...parts.map(x=>x.body),...(sledBody?[sledBody]:[])];return {active:!!world,elapsed,done,restSeconds:rest,maxSpeed:bodies.length?Math.max(...bodies.map(b=>b.velocity.length())):null};}
 function dispose(){if(dead)return;reset();dead=true;}
 return {begin,advance,reset,dispose,inspect,observeResting,releaseResting,restStatus,active:()=>world!==null};
}

