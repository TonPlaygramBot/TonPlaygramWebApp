import * as T from 'three';
import { fallPose } from '../../revolucion/arcadeGrip.mjs';
import { createArcadePose, type ArcadePose } from '../../revolucion/arcadePose';
import { visibleStride } from '../../revolucion/castTiming.mjs';
import type { CrowdAgent } from '../../revolucion/crowdSim.mjs';
import { sampleStreetPose, streetPose } from '../../revolucion/ensemblePose.mjs';

// Map the crowd's two balance states onto the same 1.3 s fall as dynamicCast.
// Both sides of the stateTime reset meet at the seated part of the pose.
function remainingFall(a:CrowdAgent){
  if(a.rescue || a.knockedOut)return a.duel?.fall || .8;
  if(a.slipAge>=0)return 1.3-a.slipAge;
  if(a.duel?.fall)return a.duel.fall;
  const t=a.stateTime;
  if(a.state==='stumble')return 1.3-.39*Math.min(1,t/.42)-.115*T.MathUtils.smoothstep(t,.42,.52);
  if(a.state==='recover')return .68*Math.max(0,1-Math.max(0,t-.08)/.74)+.115*(1-T.MathUtils.smoothstep(t,0,.08));
  return 0;
}

export function bindMarchReaction(root:T.Group,bones:Map<string,T.Bone>,height:number){
  // These skins have the hips/spine1/spine2 hierarchy used by the player
  // solver. Its targets face -Z and are in metres on a full-height rig.
  // Keep the +Z guest root for knee and elbow IK and scale only the targets.
  const local=(key:string)=>root.worldToLocal(bones.get(key)!.getWorldPosition(new T.Vector3()));
  const scale=Math.min(height/1.76,local('hips').y/.96);
  // The rear boot target is .25 m behind the solver origin. Anchor it
  // beneath the actual thigh and shorten the split so both knees clear
  // the street even on skins with a recessed pelvis.
  const split=.75*scale,seat=local('rightupleg').z+.25*split;
  const frame=new T.Group();
  frame.rotation.y=Math.PI;
  frame.scale.setScalar(scale);
  root.add(frame);
  const pose=createArcadePose(frame,root,'turi');
  const state:ArcadePose={};
  const care=streetPose(),seated=streetPose();
  seated.dropped=true;
  seated.collapsed=1;
  const response={activity:'',stride:0};
  let reduced=false,cue:ReturnType<typeof streetPose>|undefined;

  function sample(a:CrowdAgent,yaw:number,time:number,calm:boolean){
    const v=a.duel,patient=!!(a.rescue || a.knockedOut);
    const remaining=remainingFall(a);
    const down=patient || remaining>0 || a.state==='recover';
    const flinch=a.state==='react' ? .4*Math.max(0,1-a.stateTime/.31) : 0;
    reduced=calm;
    // Keep a patient seated in reduced motion without playing the impact.
    state.fall=calm ? (patient ? .8 : 0) : remaining;
    frame.position.z=state.fall ? seat : 0;
    frame.scale.z=state.fall ? split : scale;
    state.reaction=calm || down ? 0 : v?.reaction || flinch;
    state.stun=calm || down ? 0 : v?.stun;
    state.contactSpan=v?.contactSpan;
    state.contactZone=v?.contactZone;
    state.softContact=v?.softContact;
    // Contact vectors live in the district. Remove the guest heading here.
    // The solver removes the remaining half-turn of its own child frame.
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const dx=v?.dx??0,dz=v?.dz??0;
    state.dx=dz*s-dx*c;
    state.dz=-dx*s-dz*c;
    const hit=!!(v?.reaction || v?.stun || flinch);
    cue=calm&&patient ? seated : undefined;
    if(!down && !hit && a.condition?.remaining && !a.eyeSting){
      sampleStreetPose(care,a,undefined,undefined,time,0,calm);
      care.cycle=a.gait?.cycle??0;
      if(care.care)cue=care;
    }
    response.activity=down ? patient?'down':a.slipAge>=0?'slip':v?.fall?'fall':a.state :
      hit?'react':cue?'injury':'';
    response.stride=a.gait ? visibleStride(a.gait,calm)*(calm?.45:1)*(1-fallPose(remaining)) : 0;
    return response;
  }
  function apply(){
    if(response.activity)pose.arcade(state,reduced,undefined,-1,cue);
  }
  return {restore:pose.restore,sample,apply};
}
