import {Quaternion,Vector3,MathUtils} from 'three';
const radians=MathUtils.degToRad,clamp=MathUtils.clamp,EPS=1e-8;
const vec=a=>new Vector3(...a),finite=q=>[q.x,q.y,q.z,q.w].every(Number.isFinite);
const signed=a=>Math.atan2(Math.sin(a),Math.cos(a));
const normalize=q=>q.normalize();
function localWorldDirection(bone,v){const r=bone.bindWorldRotation;return new Vector3(r[0][0]*v.x+r[1][0]*v.y+r[2][0]*v.z,r[0][1]*v.x+r[1][1]*v.y+r[2][1]*v.z,r[0][2]*v.x+r[1][2]*v.y+r[2][2]*v.z);}
/** Conservative virtual-character animation limits, not clinical ranges. The imported bind pose is zero. */
function inferRules(semantic){
 if(/(?:4|_End)$/.test(semantic)||semantic==='headfront')return{kind:'locked'};
 if(semantic==='Hips')return{kind:'ball',swing:55,twist:55};
 if(/^Spine/.test(semantic))return{kind:'ball',swing:26,twist:22};
 if(semantic==='Neck'||semantic==='Head')return{kind:'ball',swing:38,twist:48};
 if(/Shoulder$/.test(semantic))return{kind:'ball',swing:34,twist:24};
 if(/ForeArm$/.test(semantic))return{kind:'hinge',min:-3,max:145,twist:74,spread:5,toward:'front'};
 if(/(?<!Up)Leg$/.test(semantic))return{kind:'hinge',min:0,max:145,twist:12,spread:3,toward:'back'};
 if(/Arm$/.test(semantic))return{kind:'ball',swing:128,twist:72};
 if(/UpLeg$/.test(semantic))return{kind:'ball',swing:100,twist:46};
 if(/Hand$/.test(semantic))return{kind:'ball',swing:58,twist:28};
 if(/Foot$/.test(semantic))return{kind:'ball',swing:45,twist:15};
 if(/ToeBase$/.test(semantic))return{kind:'ball',swing:48,twist:5};
 const digit=semantic.match(/^(Left|Right)Hand(Thumb|Index|Middle|Ring|Pinky)([123])$/);
 if(digit){const i=+digit[3],thumb=digit[2]==='Thumb';return{kind:'hinge',min:0,max:(thumb?[55,65,65]:[75,90,65])[i-1],twist:thumb&&i===1?12:3,spread:i===1?(thumb?35:20):2,toward:thumb?'thumb':'palm',side:digit[1]};}
 return{kind:'locked'};
}
/** Bind a profile to the exact decoded rig receipt, not guessed Mixamo/RPM Euler axes. */
export function createAnatomicalProfile(manifest){
 if(!manifest?.sha256||!Array.isArray(manifest.bones)||manifest.bones.length!==manifest.jointCount)throw Error('Unverified rig manifest');
 const source=new Map(manifest.bones.map(b=>[b.semantic,b]));if(source.size!==manifest.jointCount)throw Error('Duplicate semantic joints');
 const front=vec(manifest.bodyFrame.forward),up=vec(manifest.bodyFrame.up),right=vec(manifest.bodyFrame.right),palms={};
 for(const side of ['Left','Right']){const h=source.get(side+'Hand'),i=source.get(side+'HandIndex1'),m=source.get(side+'HandMiddle1'),p=source.get(side+'HandPinky1');if(!h||!i||!m||!p)throw Error('Incomplete hand');const forward=vec(m.bindWorldPosition).sub(vec(h.bindWorldPosition)).normalize(),radial=vec(i.bindWorldPosition).sub(vec(p.bindWorldPosition)).normalize(),inward=radial.clone().cross(forward).multiplyScalar(side==='Right'?1:-1).normalize();if(inward.lengthSq()<.5)throw Error('Degenerate palm');palms[side]={inward,radial};}
 const result=new Map();for(const b of manifest.bones){const rules=inferRules(b.semantic),bind=new Quaternion(...b.localRotation).normalize();if(!finite(bind))throw Error('Invalid bind');let primary=b.localPrimaryAxis?vec(b.localPrimaryAxis).normalize():new Vector3(0,1,0);
  if(rules.kind!=='locked'&&(!b.localPrimaryAxis||primary.lengthSq()<.5))throw Error('Missing primary axis: '+b.semantic);
  let hinge=null,spreadAxis=null;if(rules.kind==='hinge'){
   const toward=rules.toward==='front'?front:rules.toward==='back'?front.clone().negate():rules.toward==='thumb'?palms[rules.side].radial.clone().negate():palms[rules.side].inward;
   let target=localWorldDirection(b,toward).normalize();hinge=primary.clone().cross(target).normalize();if(hinge.lengthSq()<.5){target=localWorldDirection(b,Math.abs(primary.dot(localWorldDirection(b,up)))<.9?up:right).normalize();hinge=primary.clone().cross(target).normalize();}
   if(hinge.lengthSq()<.5)throw Error('Uncalibrated hinge');spreadAxis=primary.clone().cross(hinge).normalize();}
  result.set(b.semantic,{semantic:b.semantic,sourceName:b.sourceName,bind,primary,hinge,spreadAxis,rules:Object.fromEntries(Object.entries(rules).map(([k,v])=>[k,typeof v==='number'?radians(v):v]))});}
 return{assetSha:manifest.sha256,joints:result};
}
function twistAround(q,axis){const p=q.x*axis.x+q.y*axis.y+q.z*axis.z;const t=new Quaternion(axis.x*p,axis.y*p,axis.z*p,q.w);if(t.lengthSq()<EPS)return 0;normalize(t);return signed(2*Math.atan2(t.x*axis.x+t.y*axis.y+t.z*axis.z,t.w));}
/** Constrain a requested imported-bone local quaternion. Pure: no rig or model mutation.
 * Use inside IK optimization, not as a blind clamp on an already-solved contact pose. */
export function constrainLocalRotation(joint,requested){
 const {bind,primary,hinge,spreadAxis,rules:r}=joint;if(!finite(requested)||requested.lengthSq()<EPS||r.kind==='locked')return bind.clone();
 const relative=bind.clone().invert().multiply(requested).normalize();if(relative.w<0)relative.set(-relative.x,-relative.y,-relative.z,-relative.w);
 const twist=twistAround(relative,primary),limitTwist=clamp(twist,-r.twist,r.twist),pureTwist=new Quaternion().setFromAxisAngle(primary,twist),swing=relative.clone().multiply(pureTwist.invert()).normalize();
 let corrected;if(r.kind==='hinge'){
  const direction=primary.clone().applyQuaternion(swing).normalize();
  // Resolve signed flex and small ab/adduction in a calibrated local frame.
  const inPlane=direction.clone().addScaledVector(hinge,-direction.dot(hinge));let angle=0;if(inPlane.lengthSq()>EPS){inPlane.normalize();angle=Math.atan2(hinge.dot(primary.clone().cross(inPlane)),primary.dot(inPlane));}
  const f=clamp(angle,r.min,r.max),s=clamp(Math.asin(clamp(direction.dot(hinge),-1,1)),-r.spread,r.spread);
  const targetDir=primary.clone().applyAxisAngle(spreadAxis,s).applyAxisAngle(hinge,f).normalize();
  // Shortest swing has no longitudinal twist, making repeat projection stable.
  corrected=new Quaternion().setFromUnitVectors(primary,targetDir).multiply(new Quaternion().setFromAxisAngle(primary,limitTwist));
 }else{const angle=2*Math.acos(clamp(Math.abs(swing.w),0,1));const bounded=angle>r.swing?new Quaternion().slerp(swing,r.swing/angle):swing;corrected=bounded.multiply(new Quaternion().setFromAxisAngle(primary,limitTwist));}
 return bind.clone().multiply(corrected).normalize();
}
/** Exponential pose smoothing and an explicit maximum angular rate; valid previous pose only. */
export function smoothConstrainedRotation(joint,previous,requested,seconds,{response=14,maxRadiansPerSecond=8}={}){
 const p=constrainLocalRotation(joint,previous),t=constrainLocalRotation(joint,requested),dt=Number.isFinite(seconds)?clamp(seconds,0,.1):0;
 const cap=Math.max(0,maxRadiansPerSecond)*dt,alpha=1-Math.exp(-Math.max(0,response)*dt);if(!cap||!alpha)return p;
 const attempt=a=>constrainLocalRotation(joint,p.clone().slerp(t,a));let q=attempt(alpha);
 if(p.angleTo(q)<=cap+1e-8)return q;
 let lo=0,hi=alpha,best=p;for(let i=0;i<10;i++){const mid=(lo+hi)*.5,q2=attempt(mid);if(p.angleTo(q2)<=cap){lo=mid;best=q2;}else hi=mid;}return best;
}
