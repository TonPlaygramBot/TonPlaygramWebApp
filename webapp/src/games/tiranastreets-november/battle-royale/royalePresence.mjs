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
    this.pivot=0;this.shift=0;this.previousSpeed=undefined;
    this.brake=0;this.push=0;this.yield=0;this.pivotPhase=this.phase;
    this.brace=0;this.nod=0;this.relief=0;
  }

  travel(dx,dz,heading,dt,snap) {
    const length=Math.hypot(dx,dz);
    const blend=1-Math.exp(-dt*16);
    if(snap) {
      this.side=0;this.forward=1;this.turn=0;
      this.previousSpeed=undefined;this.pivot=0;this.shift=0;
      this.brace=0;this.nod=0;this.relief=0;
      this.brake=0;this.push=0;this.yield=0;this.strength=0;this.gaze=0;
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
    // Deceleration loads the hips before the rear foot catches up. Only
    // measured movement contributes and the impulse decays at rest.
    const change=speed-(this.previousSpeed??speed);
    this.previousSpeed=speed;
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
    const navigating=n.royaleNavigation;
    this.yield=MathUtils.damp(this.yield,navigating==='yield'?1:navigating==='pass'?.6:0,10,dt);
    const pivoting=navigating==='pivot'?1:clamp((Math.abs(this.turn)-.7)*.38,0,1);
    this.pivot=MathUtils.damp(this.pivot,pivoting*(1-clamp(speed/1.7,0,1))*(1-low),12,dt);
    this.pivotPhase=(this.pivotPhase+dt*(7+Math.abs(this.turn))*this.pivot)%tau;
    this.shift=Math.cos(this.pivotPhase)*this.pivot;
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
    const lean=.23*m.fatigue+.14*m.low+.09*m.pace-.10*m.brake+.09*m.push+.08*m.yield+.19*m.brace-.085*m.relief;
    const swivel=m.pivot*clamp(m.turn*.057,-.18,.18);
    this.twist(this.hips,0,-.117*stride-swivel,.034*stride+.04*m.shift+.046*m.brace);
    this.twist(this.spine,lean+heave,.275*stride+m.gaze*.28+swivel*.65,-.052*stride-.022*m.turn-.055*m.shift-.09*m.brace);
    this.twist(this.head,-lean*.55-heave*.73+.12*m.fatigue+.18*m.brace+.28*m.nod,m.gaze-.126*stride,.009*m.turn);
    if(this.hips&&!native) {
      const hip=this.hips.bone;
      const p=this.root.worldToLocal(hip.getWorldPosition(this.position));
      p.x+=.018*stride-.032*m.shift+.038*m.brace;
      p.z-=.048*m.brake;
      p.y-=.067*m.brake+.033*m.push+.044*m.pivot+.042*m.yield+.074*m.brace;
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
    const step=Math.max(0,sign*m.shift);
    const length=(.245+.183*m.pace)*(1-.48*m.low)*(1-.32*m.yield);
    foot.copy(rest);
    foot.x=sign*Math.max(.055,Math.abs(rest.x)+.034*m.low+sign*swing*length*m.side*.60);
    foot.z+=swing*length*m.forward+.125*m.low*sign;
    // An in-place turn alternates support between the shoes. Only the
    // free foot lifts, then aligns with the body before the next stride.
    foot.x+=sign*(.045*m.yield+.03*step+.025*m.brake+.061*m.brace);
    foot.z+=sign*(.102*m.brake+.091*m.brace-.078*m.pivot*clamp(m.turn*.35,-1,1));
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
  }

  dispose() {
    for(const [side,{bone,chain}] of this.ankles) {
      const end=chain.get(side+'foot');
      if(end!==bone)end.removeFromParent();
    }
    this.ankles.clear();
  }
}
