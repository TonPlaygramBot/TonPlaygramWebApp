import {MathUtils,Object3D,Quaternion,Vector3} from 'three';
import {solveHumanoidLimb} from '../street-career/humanoidRig.mjs';
import {ROYALE_CROUCH_DEPTH} from './royaleGroundMotion.mjs';

const clamp=MathUtils.clamp;
const tau=2*Math.PI;
const smooth=MathUtils.smoothstep;

// Normalized forward displacement for a single shoe. The supporting foot
// travels back at the root's speed. Only the free foot eases forward.
export function groundedStep(phase,stance) {
  return phase<=stance ? .5*stance-phase : stance*(smooth(phase,stance,1)-.5);
}

// Motion belongs to an instance, not a model template. Distances and turns
// come from the interpolation actually presented to the camera.
export class RoyalePresence {
  constructor(seed) {
    this.seed=(seed%997)/997;
    this.lead=this.seed<.5?1:-1;
    this.phase=this.seed*tau;
    this.distance=0;
    this.side=0;this.forward=1;this.gaze=0;this.fatigue=0;this.strength=0;
    this.breath=this.phase;this.turn=0;
    this.pivot=0;this.shift=0;this.previousSpeed=undefined;
    this.brake=0;this.push=0;this.yield=0;this.pivotPhase=this.phase;
    this.brace=0;this.nod=0;this.relief=0;
    this.health=undefined;this.hitAt=-Infinity;this.downAt=undefined;
    this.impact=0;this.catch=0;this.drop=0;this.settle=0;
    this.leanSide=seed%2?1:-1;
    this.pending=false;
  }

  // Observe even frames that skip an expensive skeleton update. Royale's
  // movement state can replace "hit" before the next rendered frame.
  response(n,time,snap=false,calm=false) {
    this.calm=calm;
    const reset=snap||this.health===undefined||time<this.sampleTime;
    const out=n.health<=0;
    const returning=!out && this.downAt!==undefined;
    if(reset||returning) {
      this.hitAt=-Infinity;
      this.downAt=out?time-1:undefined;
      this.pending=true;
    } else if(out) {
      this.downAt??=time;
    } else if(this.health-n.health>=1 && time-this.hitAt>=.16) {
      this.hitAt=time;
      this.leanSide*=-1;
    }
    this.sampleTime=time;
    this.health=n.health;
    const age=out?time-this.downAt:time-this.hitAt;
    this.active=age<(out?.86:.54);
    const scale=calm?(out?0:.22):1;
    this.impact=scale*smooth(age,0,.085)*(1-smooth(age,.085,.32));
    this.catch=scale*smooth(age,.055,.23)*(1-smooth(age,.23,.54));
    this.drop=out?(calm?1:smooth(age,.07,.57)):0;
    this.settle=out?(calm?1:smooth(age,.30,.86)):0;
    // Sample a single terminal frame, even if the camera was elsewhere
    // when the motion ended. A settled actor needs no more mixer ticks.
    this.pending ||= this.active;
    return this.pending;
  }

  travel(dx,dz,heading,dt,snap) {
    const length=Math.hypot(dx,dz);
    const blend=1-Math.exp(-dt*16);
    if(snap) {
      this.distance=0;
      this.side=0;this.forward=1;this.turn=0;
      this.previousSpeed=undefined;this.pace=undefined;this.pivot=0;this.shift=0;
      this.brace=0;this.nod=0;this.relief=0;
      this.brake=0;this.push=0;this.yield=0;this.strength=0;this.gaze=0;
    } else if(length>.0001) {
      // The renderer may advance the root several times between rig
      // samples. Count each segment once, even when it rounds a corner.
      if(dt>0)this.distance+=length;
      const x=dx/length,z=dz/length;
      const s=Math.sin(heading),c=Math.cos(heading);
      this.side+=(x*c-z*s-this.side)*blend;
      this.forward+=(x*s+z*c-this.forward)*blend;
    }
    const angle=heading-(this.heading??heading);
    const yaw=dt>0&&!snap?clamp(Math.atan2(Math.sin(angle),Math.cos(angle))/dt,-4,4):0;
    this.turn+=(yaw-this.turn)*blend;
    this.heading=heading;
  }

  step(n,speed,time,dt,low) {
    // Match decisions arrive several render frames apart. The display
    // root catches up quickly, then slows until the next decision. Use the
    // completed simulation stride for gait and acceleration, otherwise a
    // constant run produces a false brake and push on every decision.
    const gait=n.health<=0?0:Number.isFinite(n.speed)?clamp(n.speed,0,10):speed;
    const change=dt>0?gait-(this.previousSpeed??gait):0;
    if(dt>0)this.previousSpeed=gait;
    this.brake=clamp(this.brake*Math.exp(-dt*7)-change*.23,0,1);
    this.push=clamp(this.push*Math.exp(-dt*6)+change*.19,0,1);
    // Brace while waiting for the shared hold. On the single reward,
    // release the shoulders and acknowledge the partner with a short nod.
    // Use the match countdown so a paused round cannot repeat the gesture.
    const available=n.health!==0&&n.anim!=='aim'&&n.anim!=='hit';
    const still=available?(1-low)*clamp(1-speed/1.6,0,1):0;
    const remaining=available?clamp(n.royalePulse??0,0,1):0;
    const ready=n.royaleAid==='sharing'?1:n.royaleAid==='ready'?.5:0;
    this.brace=MathUtils.damp(this.brace,remaining?0:ready*still,11,dt);
    this.nod=MathUtils.damp(this.nod,Math.sin(Math.PI*clamp((1-remaining)*1.58,0,1))*still,14,dt);
    this.relief=MathUtils.damp(this.relief,Math.sin(Math.PI*remaining)*still,8,dt);
    this.acknowledge=this.calm?0:smooth(this.nod,.05,.78);
    const navigating=n.royaleNavigation;
    this.yield=MathUtils.damp(this.yield,navigating==='yield'?1:navigating==='pass'?.6:0,10,dt);
    const pivoting=navigating==='pivot'?1:clamp((Math.abs(this.turn)-.7)*.38,0,1);
    this.pivot=MathUtils.damp(this.pivot,pivoting*(1-clamp(speed/1.7,0,1))*(1-low),12,dt);
    this.pivotPhase=(this.pivotPhase+dt*(7+Math.abs(this.turn))*this.pivot)%tau;
    this.shift=Math.cos(this.pivotPhase)*this.pivot;
    const tired=n.royaleExertion==='recover'||n.royaleIntent==='recover'
      ?1:Number.isFinite(n.royaleStamina)?clamp((48-n.royaleStamina)/50,0,.82):0;
    this.fatigue=MathUtils.damp(this.fatigue,tired,4.8,dt);
    this.strength=MathUtils.damp(this.strength,this.distance>0?clamp(gait/.85,0,1):0,14,dt);
    // Let the last swing settle instead of halving its reach on the
    // first stationary decision. A newly placed rig has no previous gait.
    const target=clamp(gait/5.2,0,1);
    const exert=this.pace===undefined?target:MathUtils.damp(this.pace,target,14,dt);
    this.pace=exert;
    // One full cycle is two steps. Shorten it for a low stance and allow
    // a small, stable variation between people travelling in a group.
    this.stride=(1.1+1.13*exert)*(.96+.08*this.seed)*(1-.24*low);
    this.stance=.51-.145*exert;
    // Every displayed centimetre counts once. A per-pose cadence cap lost
    // the fast part of each interpolation and changed the gait across LODs.
    // Placement and resume clear the distance in travel().
    if(dt>0) {
      this.phase=(this.phase+tau*this.distance/this.stride)%tau;
      this.distance=0;
    }
    this.breath=(this.breath+dt*(1.85+.7*this.seed+exert*1.65+this.fatigue*2.55))%tau;
    this.inhale=Math.sin(this.breath);
    const scan=n.royaleIntent==='search' ? .5 : n.royaleIntent==='regroup' ? .34 : .21;
    const idle=Math.sin(time*1.48+this.seed*24)*scan*(1-.77*this.strength);
    const glance=Number.isFinite(n.royaleGlance)?clamp(n.royaleGlance,-.65,.65):0;
    const look=n.anim==='aim'?0:clamp(idle+this.turn*.077+this.side*this.strength*.12+glance,-.67,.67);
    this.gaze=MathUtils.damp(this.gaze,look,7,dt);
    this.low=low;
  }
}

// Different imports have different bone axes. Cache the anatomical axes in
// the joint's local rest frame once, retaining every imported bind rotation.
function joint(root,bone) {
  if(!bone)return;
  const q=bone.getWorldQuaternion(new Quaternion()).invert().multiply(root.getWorldQuaternion(new Quaternion()));
  return {bone,pitch:new Vector3(1,0,0).applyQuaternion(q),yaw:new Vector3(0,1,0).applyQuaternion(q),
    roll:new Vector3(0,0,1).applyQuaternion(q)};
}

export class RoyalePose {
  constructor(root,rig) {
    this.root=root;
    this.rig=rig;
    const b=rig.bones;
    this.head=joint(root,b.get('head'));
    this.spine=joint(root,b.get('spine1')??b.get('torso')??b.get('spine'));
    // The Operator and Polish assets branch into legs and torso above the
    // named hips bone. Move their common parent or half the body stays up.
    this.hips=joint(root,b.get('body')??b.get('polishbone0')??b.get('hips'));
    this.legAxes=new Object3D();
    this.hipCenter=new Vector3();
    this.rightHip=new Vector3();
    this.tmp=new Quaternion();this.position=new Vector3();
    this.ankles=new Map();
    for(const side of ['left','right']) {
      const bone=b.get(side+'foot'),shin=b.get(side+'leg');
      if(!bone||!shin)continue;
      const rest=bone.getWorldQuaternion(new Quaternion()).premultiply(root.getWorldQuaternion(new Quaternion()).invert());
      let chain=b;
      // The Operator's animated shoe is an independent IK control outside
      // its shin chain. Solve using a private endpoint, then place the shoe.
      // Some skins add twist joints between calf and foot. Those shoes
      // already follow the shin and must keep their authored translation.
      if(!shin.getObjectById(bone.id)) {
        const end=bone.clone(false);
        end.position.copy(shin.worldToLocal(bone.getWorldPosition(this.position)));
        end.name='Royale · ankle endpoint';
        shin.add(end);
        chain=new Map(b);chain.set(side+'foot',end);
      }
      this.ankles.set(side,{bone,rest,chain,axis:joint(root,bone).pitch,
        target:new Vector3(),rotation:new Quaternion()});
    }
  }

  // Apply after the walk and idle clips. The hips take the weight before
  // the torso settles back. Both shoes stay in the character's local lane,
  // independent of world heading and the model's authored joint axes.
  response(m) {
    const {impact,drop,settle,leanSide:side}=m;
    if(!this.hips||!(impact||m.catch||drop))return;
    const root=this.root,rig=this.rig;
    const clearance=ROYALE_CROUCH_DEPTH*m.low;
    for(const [key,{bone,target,rotation}] of this.ankles) {
      root.worldToLocal(bone.getWorldPosition(target));
      bone.getWorldQuaternion(rotation);
      const sign=key==='left'?1:-1;
      target.lerp(this.position.set(sign*.19,rig.feet.get(key).y+clearance,.42+.09*sign*side),drop);
    }
    this.twist(this.hips,-.87*settle,.08*drop*side,.045*m.catch*side);
    const hip=this.hips.bone;
    const p=root.worldToLocal(hip.getWorldPosition(this.position));
    p.y-=.072*m.catch;
    p.x+=side*.036*m.catch;
    if(drop) {
      // The exported pivot can be well behind the pelvis. Place the
      // midpoint of the two thigh joints instead of the model's pivot.
      const left=rig.bones.get('leftupleg'),right=rig.bones.get('rightupleg');
      const center=left&&right?root.worldToLocal(left.getWorldPosition(this.hipCenter)
        .lerp(right.getWorldPosition(this.rightHip),.5)):p;
      p.y+=(.19+clearance-center.y)*drop;
      p.x+=(side*.04-center.x)*drop;
      p.z+=(-.24-center.z)*drop;
      // Bend toward the ceiling as the legs extend along the pavement.
      root.getWorldQuaternion(this.legAxes.quaternion);
      this.legAxes.rotateX(-1.45*drop);
    }
    hip.position.copy(hip.parent.worldToLocal(root.localToWorld(p)));
    this.twist(this.spine,-.22*impact+.21*m.catch-.64*settle,
      .22*side*impact,side*(.12*impact-.08*m.catch+.14*settle));
    this.twist(this.head,.15*impact-.075*m.catch+.24*settle,-.12*side*m.catch,0);
    for(const [key,{bone,target,chain,rest,rotation}] of this.ankles) {
      solveHumanoidLimb(drop?this.legAxes:root,chain,key,root.localToWorld(target),true);
      const end=chain.get(key+'foot');
      if(end!==bone)bone.position.copy(bone.parent.worldToLocal(end.getWorldPosition(this.position)));
      rotation.slerp(root.getWorldQuaternion(this.tmp).multiply(rest),drop);
      bone.quaternion.copy(bone.parent.getWorldQuaternion(this.tmp).invert().multiply(rotation));
      const hand=rig.bones.get(key+'hand');
      if(!hand||!drop)continue;
      const sign=key==='left'?1:-1;
      root.worldToLocal(hand.getWorldPosition(target));
      target.lerp(this.position.set(sign*(.34+.09*settle),.12+clearance,-.10-.37*settle),drop);
      solveHumanoidLimb(root,rig.bones,key,root.localToWorld(target));
    }
  }

  twist(joint,x,y,z) {
    if(!joint)return;
    const q=joint.bone.quaternion;
    q.multiply(this.tmp.setFromAxisAngle(joint.pitch,x));
    q.multiply(this.tmp.setFromAxisAngle(joint.yaw,y));
    q.multiply(this.tmp.setFromAxisAngle(joint.roll,z)).normalize();
  }

  upper(m,native,weapon) {
    const drive=m.strength*(native ? .37 : 1),stride=Math.cos(m.phase)*drive;
    const heave=m.inhale*(.013+m.fatigue*.035);
    const lean=.23*m.fatigue+.14*m.low+.09*m.pace-.10*m.brake+.09*m.push+.08*m.yield+.19*m.brace-.085*m.relief;
    const swivel=m.pivot*clamp(m.turn*.057,-.18,.18);
    // Lead with one shoulder during the hold, then open back out with the
    // nod. Keep the gaze on the partner as the chest turns independently.
    const reach=m.lead*(.19*m.brace-.11*m.acknowledge);
    this.twist(this.hips,0,-.117*stride-swivel,.034*stride+.04*m.shift+.046*m.brace*m.lead);
    this.twist(this.spine,lean+heave,.275*stride+m.gaze*.28+swivel*.65-reach,-.052*stride-.022*m.turn-.055*m.shift-.38*reach);
    this.twist(this.head,-lean*.55-heave*.73+.12*m.fatigue+.18*m.brace+.28*m.nod,m.gaze-.126*stride+.8*reach,.009*m.turn);
    if(weapon) {
      // Let the shoulders absorb the same impulse as the prop. The eyes
      // dip during the handoff, then lead the return to the ready pose.
      const {aim,reload,kick,guard}=weapon;
      this.twist(this.spine,.073*aim+.08*guard+.09*reload-.085*kick,
        .15*aim-.115*reload,.055*guard-.075*reload);
      this.twist(this.head,-.06*aim+.17*reload+.033*kick,-.13*aim+.08*reload,-.032*guard);
    }
    if(this.hips&&!native) {
      const hip=this.hips.bone;
      const p=this.root.worldToLocal(hip.getWorldPosition(this.position));
      p.x+=.018*stride-.032*m.shift+.038*m.brace*m.lead;
      p.z-=.048*m.brake;
      p.y-=.067*m.brake+.033*m.push+.044*m.pivot+.042*m.yield+.074*m.brace;
      p.y+=.006*m.inhale-.035*m.fatigue-(.041+.028*Math.cos(m.phase*2)+.025*m.pace)*drive;
      hip.position.copy(hip.parent.worldToLocal(this.root.localToWorld(p)));
    }
  }

  // Separate stepping lanes avoid ankle crossing on sideways or reverse travel.
  foot(m,side,rest,foot,clearance) {
    const ankle=this.ankles.get(side);if(!ankle)return;
    const sign=side==='left'?1:-1;
    const phase=(m.phase/tau+(sign<0?.5:0))%1;
    const air=Math.max(0,(phase-m.stance)/(1-m.stance));
    const swing=groundedStep(phase,m.stance)*m.stride*m.strength;
    const lift=Math.sin(Math.PI*air)**2*m.strength;
    const step=Math.max(0,sign*m.shift);
    foot.copy(rest);
    foot.x=sign*Math.max(.055,Math.abs(rest.x)+.034*m.low+sign*swing*m.side*.60);
    foot.z+=swing*m.forward+.125*m.low*sign;
    // An in-place turn alternates support between the shoes. Only the
    // free foot lifts, then aligns with the body before the next stride.
    foot.x+=sign*(.045*m.yield+.03*step+.025*m.brake+.061*m.brace);
    foot.z+=sign*(.102*m.brake+.091*m.brace*m.lead-.078*m.pivot*clamp(m.turn*.35,-1,1));
    foot.y+=clearance+lift*(.115+m.pace*.183)+.092*step;
    const {bone,chain,rest:neutral,axis}=ankle;
    solveHumanoidLimb(this.root,chain,side,this.root.localToWorld(foot),true);
    const end=chain.get(side+'foot');
    if(end!==bone)bone.position.copy(bone.parent.worldToLocal(end.getWorldPosition(this.position)));
    bone.parent.getWorldQuaternion(this.tmp).invert();
    bone.quaternion.copy(this.tmp).multiply(this.root.getWorldQuaternion(this.tmp)).multiply(neutral);
    bone.quaternion.multiply(this.tmp.setFromAxisAngle(axis,lift*(.14+.58*m.pace))).normalize();
  }

  hand(m,side,arm,out) {
    const sign=side==='left'?1:-1;
    const drive=m.strength*(1-m.low*.38);
    const swing=sign*Math.cos(m.phase)*drive;
    out.copy(arm.shoulder);
    out.x+=sign*(.041+.023*m.low-.044*m.fatigue+.105*m.brake+.061*m.pivot+.09*m.relief);
    out.y+=.145*m.yield+.092*m.brake+.06*m.push+.11*m.brace;
    out.z+=.1*m.brake+.11*m.yield-.083*sign*m.shift+.16*m.brace;
    out.y-=arm.length*(.89-.47*m.pace-.125*m.low+.145*swing);
    out.z+=.062+.115*m.pace+.14*m.fatigue+.11*m.low-swing*(.15+.14*m.pace)+.015*m.inhale;
    if(m.calm)return;
    // Only free hands pass through this layer. Express the offer and the
    // acknowledgement relative to each skin's own shoulder span and reach.
    const lead=sign===m.lead,offset=this.position,length=arm.length;
    if(m.brace>.001) {
      offset.set(sign*(lead?.12:-.14),lead?-.33:-.45,lead?.91:.56);
      out.lerp(offset.multiplyScalar(length).add(arm.shoulder),m.brace);
    }
    if(m.acknowledge&&lead) {
      offset.set(sign*(.29+.19*m.relief),.27,.59);
      out.lerp(offset.multiplyScalar(length).add(arm.shoulder),m.acknowledge);
    }
  }

  dispose() {
    for(const [side,{bone,chain}] of this.ankles) {
      const end=chain.get(side+'foot');
      if(end!==bone)end.removeFromParent();
    }
    this.ankles.clear();
  }
}
