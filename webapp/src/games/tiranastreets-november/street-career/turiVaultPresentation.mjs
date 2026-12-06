import { MathUtils, Quaternion, Vector3 } from 'three';
import { solveHumanoidLimb } from './humanoidRig.mjs';
import frames from './turiVaultSamples.mjs';

const smooth = x=>x*x*(3-2*x);
export function vaultPresentationWeight(action, time){
  if(action?.kind!=='vault'||!Number.isFinite(action.start)||!Number.isFinite(action.duration)||action.duration<=0||!Number.isFinite(time))return 0;
  const phase=(time-action.start)/action.duration;
  return smooth(MathUtils.clamp(Math.min(phase/.15,(1-phase)/.2),0,1))*.95;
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
    this.hipsPosition=new Vector3();this.from=new Vector3();this.target=new Vector3();
    this.parentRotation=new Quaternion();this.lean=new Quaternion();this.lateral=new Vector3(1,0,0);
  }
  update(action,time,handsFree=true){
    const weight=vaultPresentationWeight(action,time);
    const hips=this.bones.get('hips'),spine=this.bones.get('spine');
    if(weight===0||!hips||!spine?.parent)return false;
    const phase=(time-action.start)/action.duration;
    const root=this.root;
    // Move the shoulders with the climb. The body remains centered on its
    // simulation root, and the first-person camera does not inherit this lean.
    // Keep the donor’s change of torso pitch, but cap its deepest tuck to
    // fit the game’s low vault and Turi’s original body/camera clearance.
    const cursor=MathUtils.clamp(phase,0,1)*(frames.length-1),i=Math.floor(cursor);
    const pitch=MathUtils.lerp(frames[i][12],frames[Math.min(i+1,frames.length-1)][12],cursor-i)-frames[0][12];
    if(handsFree)spine.quaternion.premultiply(this.lean.setFromAxisAngle(
      this.lateral.set(1,0,0).applyQuaternion(root.getWorldQuaternion(this.parentRotation))
        .applyQuaternion(spine.parent.getWorldQuaternion(this.parentRotation).invert()),
      weight*MathUtils.clamp(pitch,0,.42)
    ));
    spine.updateWorldMatrix(false,true);
    root.worldToLocal(hips.getWorldPosition(this.hipsPosition));
    for(const leg of [false,true])for(const side of ['left','right']){
      if(!handsFree&&!leg)continue;
      const endpoint=this.bones.get(side+(leg?'foot':'hand'));
      if(!endpoint||!sampleVaultLimb(phase,side,leg,this.target))continue;
      // Root local +Z faces forward for both models. Use smaller wrist
      // offsets on Turi and keep the soles above the capsule’s ground plane.
      this.target.multiplyScalar(leg?.86:.8).add(this.hipsPosition);
      if(leg)this.target.y=Math.max(.11,this.target.y);
      endpoint.getWorldPosition(this.from);
      this.from.lerp(root.localToWorld(this.target),weight);
      solveHumanoidLimb(root,this.bones,side,this.from,leg);
    }
    return true;
  }
}
