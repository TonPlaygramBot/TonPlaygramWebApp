import { MathUtils, Quaternion, Vector3 } from 'three';
import { approachRun, TuriTraversalPose } from './turiTraversalPose.mjs';
import frames from './turiVaultSamples.mjs';

const smooth = x=>x*x*(3-2*x);
export function vaultPresentationWeight(action,time,speed=0){
  if(action?.kind!=='vault'||!Number.isFinite(action.start)||!Number.isFinite(action.duration)||action.duration<=0||!Number.isFinite(time))return 0;
  const phase=(time-action.start)/action.duration;
  const run=approachRun(speed);
  return smooth(MathUtils.clamp(Math.min(phase/(.29-.04*run),(1-phase)/(.27+.05*run)),0,1))*.95;
}

export function sampleVaultLimb(phase,side,leg,out){
  if(!Number.isFinite(phase))return false;
  const cursor=MathUtils.clamp(phase,0,1)*(frames.length-1),i=Math.floor(cursor);
  const a=frames[i],b=frames[Math.min(i+1,frames.length-1)],k=(leg?6:0)+(side==='left'?0:3);
  const value=offset=>MathUtils.lerp(a[k+offset],b[k+offset],cursor-i);
  out.set(value(0),value(1),value(2));
  return true;
}

/** Cosmetic retarget of a ready-made climb clip onto the existing low vault.
 * Only the fixed-step motor owns position, clearance, and completion. */
export class TuriVaultPresentation{
  constructor(root,bones){
    this.root=root;this.bones=bones;
    this.pose=new TuriTraversalPose(root,bones);
    this.hipsPosition=new Vector3();this.target=new Vector3();
    this.grip=new Vector3();
    this.parentRotation=new Quaternion();this.lean=new Quaternion();this.lateral=new Vector3(1,0,0);
  }
  update(action,time,handsFree=true,speed=0){
    const root=this.root;
    if(action?.kind!=='vault')return false;
    if(this.start!==action.start){
      this.start=action.start;
      this.speed=speed;
      this.mirror=this.pose.leadingFoot()==='left';
    }
    const weight=vaultPresentationWeight(action,time,this.speed);
    const hips=this.bones.get('hips'),spine=this.bones.get('spine');
    if(weight===0||!hips||!spine?.parent)return false;
    const run=approachRun(this.speed);
    const progress=(time-action.start)/action.duration;
    // The donor loops back to its climbing start. Stay inside its clearance
    // and descent frames so the trailing leg never rewinds before touchdown.
    // A running approach clears the lip earlier and releases into the stride.
    const phase=.10+.72*progress+.085*run*Math.sin(Math.PI*progress);
    // Move the shoulders with the climb. The body remains centered on its
    // simulation root, and the first-person camera does not inherit this lean.
    // Keep the donor’s change of torso pitch, but cap its deepest tuck to
    // fit the game’s low vault and Turi’s original body/camera clearance.
    const cursor=MathUtils.clamp(phase,0,1)*(frames.length-1),i=Math.floor(cursor);
    const pitch=MathUtils.lerp(frames[i][12],frames[Math.min(i+1,frames.length-1)][12],cursor-i)-frames[0][12];
    if(handsFree)spine.quaternion.premultiply(this.lean.setFromAxisAngle(
      this.lateral.set(1,0,0).applyQuaternion(root.getWorldQuaternion(this.parentRotation))
        .applyQuaternion(spine.parent.getWorldQuaternion(this.parentRotation).invert()),
      weight*MathUtils.clamp(pitch,0,.30+.12*run)
    ));
    spine.updateWorldMatrix(false,true);
    root.worldToLocal(hips.getWorldPosition(this.hipsPosition));
    // During a high climb the hands track the contact at the top edge,
    // even as the motor raises Turi. Release before the legs cross the wall.
    const brace=action.climb&&action.lip&&Number.isFinite(action.top)
      ? smooth(MathUtils.clamp(Math.min(progress/.12,(.38-progress)/.16),0,1)):0;
    if(brace)root.worldToLocal(this.grip.set(action.lip.x,action.top+.035,action.lip.z));
    for(const leg of [false,true])for(const side of ['left','right']){
      if(!handsFree&&!leg)continue;
      const source=this.mirror?(side==='left'?'right':'left'):side;
      if(!sampleVaultLimb(phase,source,leg,this.target))continue;
      if(this.mirror)this.target.x*=-1;
      // Root local +Z faces forward for both models. Use smaller wrist
      // offsets on Turi and keep the soles above the capsule’s ground plane.
      this.target.multiplyScalar(leg ? .86 : .8);
      this.target.z*=.86+.26*run;
      this.target.add(this.hipsPosition);
      // The vault motor already supplies the rise. Only part of the donor's
      // full metre climb is needed to fold the legs over a low obstacle.
      if(leg)this.target.y=MathUtils.lerp(.15,Math.max(.15,this.target.y),.63+.09*run);
      if(!leg && brace){
        this.target.lerp(this.grip,brace);
        this.target.x+=brace*(side==='left' ? .19 : -.19);
      }
      this.pose.solve(side,leg,this.target,Math.max(weight,leg?0:brace),.36*Math.sin(Math.PI*progress));
    }
    return true;
  }
}
