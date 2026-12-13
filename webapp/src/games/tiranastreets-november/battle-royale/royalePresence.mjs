import {MathUtils,Quaternion,Vector3} from 'three';
import {solveHumanoidLimb} from '../street-career/humanoidRig.mjs';

const clamp=MathUtils.clamp;
const tau=2*Math.PI;

// Motion belongs to an instance, not a model template. Distances and turns
// come from the interpolation actually presented to the camera.
export class RoyalePresence {
  constructor(seed) {
    this.seed=(seed%997)/997;
    this.phase=this.seed*tau;
    this.side=0;this.forward=1;this.gaze=0;this.fatigue=0;this.strength=0;
    this.breath=this.phase;this.turn=0;
  }

  travel(dx,dz,heading,dt,snap) {
    const length=Math.hypot(dx,dz);
    const blend=1-Math.exp(-dt*16);
    if(snap) {
      this.side=0;this.forward=1;this.turn=0;
    } else if(length>.0001) {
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
    const tired=n.royaleExertion==='recover'||n.royaleIntent==='recover'
      ?1:Number.isFinite(n.royaleStamina)?clamp((48-n.royaleStamina)/50,0,.82):0;
    this.fatigue=MathUtils.damp(this.fatigue,tired,4.8,dt);
    this.strength=MathUtils.damp(this.strength,clamp(speed/.85,0,1),14,dt);
    const exert=clamp(speed/5.2,0,1);
    this.pace=exert;
    this.phase=(this.phase+dt*tau*clamp(speed/(1.36+exert*1.23),0,2.25))%tau;
    this.breath=(this.breath+dt*(1.85+.7*this.seed+exert*1.65+this.fatigue*2.55))%tau;
    this.inhale=Math.sin(this.breath);
    const scan=n.royaleIntent==='search' ? .5 : n.royaleIntent==='regroup' ? .34 : .21;
    const idle=Math.sin(time*1.48+this.seed*24)*scan*(1-.77*this.strength);
    const look=n.anim==='aim'?0:clamp(idle+this.turn*.077+this.side*this.strength*.12,-.57,.57);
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
    const b=rig.bones;
    this.head=joint(root,b.get('head'));
    this.spine=joint(root,b.get('spine1')??b.get('torso')??b.get('spine'));
    this.hips=joint(root,b.get('hips'));
    this.tmp=new Quaternion();this.position=new Vector3();
    this.ankles=new Map();
    for(const side of ['left','right']) {
      const bone=b.get(side+'foot'),shin=b.get(side+'leg');
      if(!bone||!shin)continue;
      const rest=bone.getWorldQuaternion(new Quaternion()).premultiply(root.getWorldQuaternion(new Quaternion()).invert());
      let chain=b;
      // The Operator's animated shoe is an independent IK control outside
      // its shin chain. Solve using a private endpoint, then place the shoe.
      if(bone.parent!==shin) {
        const end=bone.clone(false);
        end.position.copy(shin.worldToLocal(bone.getWorldPosition(this.position)));
        end.name='Royale · ankle endpoint';
        shin.add(end);
        chain=new Map(b);chain.set(side+'foot',end);
      }
      this.ankles.set(side,{bone,rest,chain,axis:joint(root,bone).pitch});
    }
  }

  twist(joint,x,y,z) {
    if(!joint)return;
    const q=joint.bone.quaternion;
    q.multiply(this.tmp.setFromAxisAngle(joint.pitch,x));
    q.multiply(this.tmp.setFromAxisAngle(joint.yaw,y));
    q.multiply(this.tmp.setFromAxisAngle(joint.roll,z)).normalize();
  }

  upper(m,native) {
    const drive=m.strength*(native ? .37 : 1),stride=Math.cos(m.phase)*drive;
    const heave=m.inhale*(.013+m.fatigue*.035);
    const lean=.23*m.fatigue+.14*m.low+.09*m.pace;
    this.twist(this.hips,0,-.117*stride,.034*stride);
    this.twist(this.spine,lean+heave,.275*stride+m.gaze*.28,-.052*stride-.022*m.turn);
    this.twist(this.head,-lean*.55-heave*.73+.12*m.fatigue,m.gaze-.126*stride,.009*m.turn);
    if(this.hips&&!native) {
      const hip=this.hips.bone;
      const p=this.root.worldToLocal(hip.getWorldPosition(this.position));
      p.x+=.018*stride;
      p.y+=.006*m.inhale-.035*m.fatigue-(.036+.029*Math.cos(m.phase*2))*drive;
      hip.position.copy(hip.parent.worldToLocal(this.root.localToWorld(p)));
    }
  }

  // Separate stepping lanes avoid ankle crossing on sideways or reverse travel.
  foot(m,side,rest,foot,clearance) {
    const ankle=this.ankles.get(side);if(!ankle)return;
    const sign=side==='left'?1:-1;
    const swing=Math.cos(m.phase)*sign*m.strength;
    const lift=Math.max(0,-Math.sin(m.phase)*sign)*m.strength;
    const length=(.245+.183*m.pace)*(1-.48*m.low);
    foot.copy(rest);
    foot.x=sign*Math.max(.055,Math.abs(rest.x)+.034*m.low+sign*swing*length*m.side*.60);
    foot.z+=swing*length*m.forward+.125*m.low*sign;
    foot.y+=clearance+lift*(.115+m.pace*.183);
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
    out.x+=sign*(.041+.023*m.low-.044*m.fatigue);
    out.y-=arm.length*(.89-.47*m.pace-.125*m.low+.145*swing);
    out.z+=.062+.115*m.pace+.14*m.fatigue+.11*m.low-swing*(.15+.14*m.pace)+.015*m.inhale;
  }

  dispose() {
    for(const [side,{bone,chain}] of this.ankles) {
      const end=chain.get(side+'foot');
      if(end!==bone)end.removeFromParent();
    }
    this.ankles.clear();
  }
}
