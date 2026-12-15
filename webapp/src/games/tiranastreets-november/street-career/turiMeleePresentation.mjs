import {Quaternion,Vector3} from 'three';

// Derived samples: see TURI-MELEE-LICENSE.md. No runtime GLB/mesh download.
const jab=[[0.0946,-0.0353,0.274,-0.2469,-0.1362,0.1005],[0.0949,-0.0322,0.2645,-0.2474,-0.1363,0.1002],[0.0939,-0.0282,0.2502,-0.2498,-0.1366,0.0986],[0.0712,-0.0559,0.398,-0.2865,-0.144,0.0816],[0.0913,-0.0884,0.756,-0.3302,-0.1375,-0.0642],[0.0715,-0.0754,0.7609,-0.3257,-0.1335,-0.0893],[0.0745,-0.0856,0.7504,-0.3286,-0.1355,-0.0778],[0.0832,-0.09,0.7297,-0.331,-0.1359,-0.0695],[0.0931,-0.0914,0.6945,-0.3318,-0.1369,-0.0662],[0.1042,-0.1031,0.647,-0.3292,-0.1421,-0.0552],[0.1174,-0.1215,0.5733,-0.3187,-0.1543,-0.024],[0.1351,-0.1156,0.4728,-0.2993,-0.1661,0.0137],[0.1495,-0.0932,0.3811,-0.2796,-0.1717,0.044],[0.1475,-0.0764,0.3321,-0.2687,-0.1691,0.0612],[0.136,-0.0636,0.3056,-0.2614,-0.1621,0.0741],[0.1222,-0.0526,0.2891,-0.2554,-0.1535,0.0849],[0.109,-0.0437,0.2794,-0.2508,-0.1451,0.0933],[0.099,-0.0378,0.2753,-0.2481,-0.1389,0.0984],[0.0946,-0.0353,0.274,-0.2469,-0.1362,0.1005]];
const cross=[[0.0946,-0.0353,0.274,-0.2469,-0.1362,0.1005],[0.0946,-0.0353,0.274,-0.247,-0.1306,0.093],[0.0946,-0.0353,0.274,-0.247,-0.1235,0.0827],[0.0946,-0.0353,0.274,-0.2469,-0.1362,0.1005],[0.1874,-0.0938,0.268,-0.1937,-0.1159,0.5606],[0.225,-0.0907,0.2419,-0.1301,-0.1142,0.6672],[0.2238,-0.0859,0.2483,-0.1178,-0.0922,0.6661],[0.2178,-0.0847,0.2546,-0.1294,-0.0843,0.6624],[0.2212,-0.0822,0.2577,-0.1373,-0.0929,0.6603],[0.232,-0.0787,0.2581,-0.1323,-0.1227,0.6569],[0.242,-0.0737,0.2598,-0.1275,-0.1665,0.6415],[0.2426,-0.067,0.2677,-0.1367,-0.209,0.6056],[0.2271,-0.0585,0.282,-0.1648,-0.2355,0.5435],[0.1949,-0.0493,0.2974,-0.2033,-0.2373,0.457],[0.1563,-0.0411,0.3065,-0.2339,-0.218,0.3587],[0.1201,-0.0361,0.3065,-0.2517,-0.1881,0.2592],[0.1003,-0.0347,0.2956,-0.2539,-0.1605,0.1768],[0.0955,-0.0349,0.2813,-0.2492,-0.1427,0.1225],[0.0946,-0.0353,0.274,-0.2469,-0.1362,0.1005]];
const impact={left:5/18,right:5/18};
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const ease=(x)=>x*x*(3-2*x);

/** Retarget the supplied unarmed clip's two wrist paths to the existing body
 * IK. Sync presentation to the authoritative in-game contact time; never
 * modify gameplay range, damage, player movement or action state. */
export function sampleTuriPunch(phase,contact,useRight){
 if(!Number.isFinite(phase)||!Number.isFinite(contact)||contact<=0||contact>=1)return null;
 const p=clamp(phase,0,1);
 const sequence=useRight?cross:jab;
 const peak=useRight?impact.right:impact.left;
 const position=(p<=contact?p/contact*peak:peak+(1-peak)*(p-contact)/(1-contact))*(sequence.length-1);
 const n=Math.floor(position),mix=position-n,a=sequence[n],b=sequence[Math.min(n+1,sequence.length-1)];
 // The donor's approach spans just two distinct samples. Spread it across
 // the available frames while retaining the authored path and exact apex.
 const amount=ease(p<=contact?p/contact:(1-p)/(1-contact));
 const v=i=>{
  const clip=a[i]+(b[i]-a[i])*mix;
  const curve=sequence[0][i]+(sequence[5][i]-sequence[0][i])*amount;
  return clip+(curve-clip)*(p<contact ? .76 : .46);
 };
 // Donor +X is anatomical left; the camera basis is the opposite handedness.
 const wrist=k=>[-v(k)*.84,v(k+1)*.9-.065,clamp(v(k+2)*.84+.045,.105,.72)];
 return {left:wrist(0),right:wrist(3),weight:ease(clamp(Math.min(p/.09,(1-p)/.18),0,1))*.95};
}

const cache=new WeakMap(),identity=new Quaternion();
function workspace(bones){
 const legs=[];
 for(const side of ['left','right'])for(const segment of ['upleg','leg','foot']){
  const bone=bones.get(side+segment);
  if(!bone)return;
  legs.push({bone,clip:bone.quaternion.clone()});
 }
 return {legs,axis:new Vector3(),target:new Vector3(),point:new Vector3(),rotation:new Quaternion(),
  parent:new Quaternion(),world:new Quaternion(),facing:new Quaternion()};
}

// The default limb solver hard-clamps out-of-reach animation samples. Ease
// the last part of the visual arc to prevent an abrupt elbow lock instead.
export function easeTuriWristTarget(bones,side,target){
 const s=cache.get(bones),upper=bones.get(side+'arm'),lower=bones.get(side+'forearm'),wrist=bones.get(side+'hand');
 if(!s||!upper||!lower||!wrist)return;
 const origin=upper.getWorldPosition(s.axis);
 const elbow=lower.getWorldPosition(s.target);
 const length=origin.distanceTo(elbow)+elbow.distanceTo(wrist.getWorldPosition(s.point));
 if(length<1e-6)return;
 const reach=origin.distanceTo(target)/length;
 if(reach>.78)target.sub(origin).multiplyScalar((.78+.19*Math.tanh((reach-.78)/.19))/reach).add(origin);
}

// Swing a measured segment in world space. The endpoint can pass directly in
// front of the hip without the knee plane flipping when the leg straightens.
function swingSegment(s,bone,child,y,weight,z=1){
 child.getWorldPosition(s.axis).sub(bone.getWorldPosition(s.target)).normalize();
 s.target.set(0,y,z).normalize().applyQuaternion(s.facing);
 s.rotation.setFromUnitVectors(s.axis,s.target).slerp(identity,1-weight);
 bone.getWorldQuaternion(s.world).premultiply(s.rotation);
 bone.parent.getWorldQuaternion(s.parent).invert();
 bone.quaternion.copy(s.parent.multiply(s.world)).normalize();
}

/** Pose only the rendered skeleton. The live animation is the start and
 * end pose, including when the underlying walk or idle turns mid-action. */
export function poseTuriMelee(root,bones,kind,phase,contact,right,dt,posture){
 if(!Number.isFinite(phase)||!Number.isFinite(contact)||contact<=0||contact>=1)return null;
 let s=cache.get(bones);
 if(!s){
  s=workspace(bones);
  if(!s)return null;
  cache.set(bones,s);
 }
 // Three skips unchanged tracks while paused. Restore the pre-IK sample,
 // including the supporting leg, instead of accumulating the previous pose.
 for(const joint of s.legs){
  if(dt===0 && s.phase===phase)joint.bone.quaternion.copy(joint.clip);
  else joint.clip.copy(joint.bone.quaternion);
 }
 s.phase=phase;
 const p=clamp(phase,0,1);
 const progress=p<=contact?p/contact:(1-p)/(1-contact);
 const weight=ease(progress);
 if(!weight)return 0;
 posture?.steadyTorso(weight);
 const kick=kind==='kick',sign=right?1:-1;
 const spine=bones.get('spine');
 root.getWorldQuaternion(s.facing);
 if(spine?.parent){
  // A small weight shift from the lower spine keeps both the actor origin
  // and the supporting boot on the authored locomotion path.
  spine.parent.getWorldQuaternion(s.parent).invert();
  const angle=kick ? .22 : .14;
  s.axis.set(kick ? -.76 : 1,0,sign*(kick ? -.64 : .26)).normalize()
    .applyQuaternion(s.facing).applyQuaternion(s.parent);
  spine.quaternion.premultiply(s.rotation.setFromAxisAngle(s.axis,angle*weight));
 }
 if(!kick)return weight;

 // Lift before extending and fold back into the current stride. The
 // existing alternating animation channel selects the leg on this rig.
 const start=right?3:0;
 const thigh=s.legs[start].bone,shin=s.legs[start+1].bone,foot=s.legs[start+2].bone;
 const toe=bones.get((right?'right':'left')+'toebase');
 const lead=4*weight*(1-weight);
 swingSegment(s,thigh,shin,.10,weight+.20*lead);
 swingSegment(s,shin,foot,-.33-.72*lead,weight,1-1.45*lead);
 if(toe)swingSegment(s,foot,toe,.20,weight);
 return weight;
}
