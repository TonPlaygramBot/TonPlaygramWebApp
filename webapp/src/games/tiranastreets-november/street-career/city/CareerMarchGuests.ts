import * as T from 'three';
import type { CrowdAgent } from '../../revolucion/crowdSim.mjs';
import type { District } from '../../revolucion/districtLife.mjs';
import { marcherBeat } from '../../revolucion/crowdRhythm.mjs';
import { ensembleYaw, joinWeight } from '../../revolucion/ensemblePose.mjs';
import { humanoidBones, HumanoidLegPose, solveHumanoidLimb } from '../humanoidRig.mjs';
import { NeutralVenueGuest } from './NeutralVenueGuest';
import { fitMarchCompanion, marchCompanions, type GuestRoster, type MarchGuest, type MarchGroup } from './careerGuestRoster';
import { marchHands } from './marchHands.mjs';
import { bindMarchReaction } from './marchReaction';

export type GuestContext = {
  roster:GuestRoster;
  reserved:Set<string>;
  citizenAssets:Set<string>;
  source:(index:number)=>T.Object3D|undefined;
  budget:()=>number;
};
type Frame = Pick<District,'index'|'crowd'|'x'|'y'|'z'|'yaw'>;
type Seat = {guest:MarchGuest; agent:CrowdAgent; frame:Frame; x:number; z:number};
type Party = {seats:Seat[]; distance:number};

// Bind a volunteer and speakers by simulation slot. During a camera handoff
// local IDs can coincide in two districts, so cache by the actual agent array.
const posts = new WeakMap<CrowdAgent[],CrowdAgent[]>();
function positions(agents:CrowdAgent[]){
  let order=posts.get(agents);
  if(!order){
    // The ten hooded slots belong to the Pyramid front line, even as the
    // camera changes which full rigs are visible. Seat guests behind them.
    const people=agents.filter(a=>a.faction==='marcher'&&!a.plainClothes&&!a.pyramidHood);
    const speaker=people.filter(a=>!a.helper).sort((a,b)=>
      (a.frontRow??100)-(b.frontRow??100)||a.id-b.id);
    const helpers=people.filter(a=>a.helper);
    order=[...speaker.slice(0,1),...helpers.slice(0,1),...speaker.slice(1),...helpers.slice(1)];
    posts.set(agents,order);
  }
  return order;
}

function eligible(a:CrowdAgent){
  // Leave linked holds and stretcher transfers to their specialist rigs.
  // A patient awaiting help on the street still owns their original slot.
  return !a.hidden && a.visible!==false && !a.inTransit && !a.held && !a.custodyPose && !a.evac &&
    (!a.rescue || a.rescue==='down' || a.rescue==='waiting');
}

function candidates(frame:Frame,groups:MarchGroup[],eye:T.Vector3,resident:Set<string>,out:Party[]){
  const order=positions(frame.crowd.agents);
  const c=Math.cos(frame.yaw),s=Math.sin(frame.yaw);
  let index=0;
  for(const party of groups){
    const seats:Seat[]=[];
    let range=0;
    for(const guest of party){
      const agent=order[index++];
      if(!agent||!eligible(agent))continue;
      const x=frame.x+c*agent.x+s*agent.z,z=frame.z-s*agent.x+c*agent.z;
      const distance=Math.hypot(x-eye.x,z-eye.z);
      if(distance<.54 || distance>(resident.has(guest.id)?58:48))continue;
      range=Math.max(range,distance);
      seats.push({guest,agent,frame,x,z});
    }
    if(seats.length===party.length)out.push({seats,distance:range-(resident.has(party[0].id)?6:0)});
  }
}

function bind(root:T.Group,height:number,model?:NeutralVenueGuest){
  const bones=humanoidBones(root);
  const legs=new HumanoidLegPose(root,bones);
  const reaction=bindMarchReaction(root,bones,height);
  const chest=bones.get('spine1')!,head=bones.get('head')!;
  const rest=['spine1','head','leftarm','rightarm','leftforearm','rightforearm'].map(key=>{
    const joint=bones.get(key)!;
    return {joint,rotation:joint.quaternion.clone()};
  });
  const target=new T.Vector3(),grip=new T.Vector3();
  const phone=['Selfie stick','Phone','Display'].flatMap(name=>root.getObjectByName(name)??[]);
  return (seat:Seat,time:number,calm:boolean)=>{
    reaction.restore();
    for(const {joint,rotation} of rest)joint.quaternion.copy(rotation);
    const {agent:a,frame}=seat;
    const yaw=ensembleYaw(a);
    const {stride,activity}=reaction.sample(a,yaw,time,calm);
    const rhythm=calm?0:Math.sin(time*4.9+a.phase);
    const step=(a.gait?.cycle??0)*Math.PI*2;
    const helping=!activity && a.helper && a.aiding>0;
    const running=a.pyramidRunning && !activity && !helping && !a.duck && !a.eyeSting &&
      !a.duel?.action && !a.duel?.guard && !a.paired && a.state!=='contact' && a.state!=='react';
    const takingCover=activity ? calm && activity!=='down' :
      !running && !!(a.duck || a.scattered || a.eyeSting || a.state==='disperse' || a.state==='react');
    const run=running ? stride*(a.gait?.run??0) : 0;
    const action=!activity && !helping && !takingCover ? a.duel?.action : null;
    const hands=action ? marchHands(a.duel,calm) : undefined;
    const weight=action ? joinWeight(action) : 0;
    const bracing=!activity && !action && !!(a.duel?.guard || a.paired || a.state==='contact');
    const filming=phone.length>0 && !running && !activity && !helping && !takingCover && !action && !bracing;
    for(const prop of phone)prop.visible=filming;
    const call=activity || running ? 0 : marcherBeat(a,time,calm);
    const lean=helping?.34:takingCover?.24:bracing?.15:.07*stride;
    root.position.set(seat.x,frame.y+a.boardRise,seat.z);
    // City rigs face +Z, while the crowd solver's heading zero is -Z.
    root.rotation.y=frame.yaw+yaw+Math.PI;
    root.updateWorldMatrix(true,true);
    chest.rotateX(lean+.12*run);
    if(run && !calm)chest.rotateY(.10*run*Math.sin(step));
    const answer=a.answerAt>=0 && time>=a.answerAt && time-a.answerAt<1.15;
    head.rotateY(calm?0:answer?a.answerTurn*call:.16*Math.sin(time*1.61+a.phase));
    head.rotateX(helping?.21:takingCover?.16:-.05*rhythm);
    if(stride)legs.update(step,stride*(3.0+.75*(a.gait?.run??0)));
    else legs.reset();
    // Both grips share a single shaft. When the cloth is loading or an
    // action needs either hand, keep the crowd's original arm targets.
    const wave=model?.poseMarchFlag(time,calm,!running && !activity && !helping && !takingCover && !action && !bracing);
    if(!wave)for(const side of ['left','right'] as const){
      const sign=side==='left'?1:-1;
      let x=.16,y=.535,z=.08-sign*.12*stride*Math.sin(step);
      // The opposite arm leads the planted foot. Keep both hands away
      // from the face and let the gait blend them out as the guest slows.
      if(running){
        const swing=-sign*run*Math.sin(step);
        y+=.09*run+.075*swing;
        z+=.025*run+.046*swing;
      }
      else if(helping){x=.105;y=.55+.03*rhythm;z=.36;}
      else if(takingCover){x=.107;y=.85+.02*rhythm;z=.20;}
      else if(bracing){x=.104;y=.78+.06*sign;z=.21;}
      else if(filming && side==='right'){x=.18;y=.68+.02*rhythm;z=.225;}
      else if(side==='left' && !a.helper){
        x=.19;y=.66+call*(.3+.065*rhythm);z=.20;
      }else if(a.helper){y=.65+.04*rhythm;z=.17;}
      target.set(sign*x*height,y*height,z*height);
      // Hands follow the same windup and release as the simulated projectile.
      // A +Z-facing guest's right hand moves towards local -X.
      const palm=hands?.[side];
      if(palm)target.lerp(grip.set(-palm.right,palm.height,palm.forward),weight);
      solveHumanoidLimb(root,bones,side,root.localToWorld(target));
    }
    reaction.apply();
    model?.settlePlacard(time,calm);
    root.userData.activity=activity || (running?'run':helping?'help':takingCover?'shelter':action?action.kind:bracing?'guard':
      wave?'wave':filming?'film':a.helper?'volunteer':call?'chant':'march');
  };
}

class Resident {
  private model?:NeutralVenueGuest;
  private companion?:ReturnType<typeof fitMarchCompanion>;
  private animate?:ReturnType<typeof bind>;
  private failed=false;
  readonly group=new T.Group();
  constructor(private readonly guest:MarchGuest){
    this.group.name='Career · '+guest.id;
    this.group.visible=false;
    if('asset' in guest){
      this.model=new NeutralVenueGuest(0,undefined,guest.asset,0,'march');
      this.group.add(this.model.group);
    }
  }
  prepare(context:GuestContext){
    this.group.visible=false;
    if(this.failed)return false;
    if(this.animate)return true;
    const guest=this.guest;
    if('media' in guest){
      const role=marchCompanions[guest.media],source=context.source(role.citizen);
      if(!source)return false;
      try{
        this.companion=fitMarchCompanion(source,guest.media);
        this.group.add(this.companion.root);
        this.animate=bind(this.companion.root,role.height);
      }catch{this.failed=true;this.dispose();return false;}
    }else{
      this.model!.update(true,{x:0,y:0,z:0},0,true);
      if(!this.model!.ready)return false;
      this.animate=bind(this.model!.group,guest.asset.height??1.76,this.model);
    }
    return true;
  }
  show(seat:Seat,time:number,calm:boolean){
    this.group.visible=true;
    this.group.userData.district=seat.frame.index;
    this.group.userData.actor=seat.agent.id;
    this.animate!(seat,time,calm);
  }
  dispose(){
    this.model?.dispose();this.companion?.dispose();
    this.group.removeFromParent();
  }
}

/** Only replace a generic crowd body once its assigned model is available.
 * The solver remains the sole owner of positions, helper dispatch and collisions. */
export class CareerMarchGuests {
  private readonly residents=new Map<string,Resident>();
  readonly replaced=new Set<CrowdAgent>();
  readonly shadows:{x:number;z:number}[]=[];
  constructor(private readonly root:T.Group, private readonly context:GuestContext){}
  update(active:Frame,nearby:readonly Frame[],eye:T.Vector3,time:number,calm:boolean){
    const {reserved,roster,citizenAssets}=this.context;
    const choices:Party[]=[];
    for(const street of [active,...nearby]){
      const groups=roster.get(street.index);
      if(groups)candidates(street,groups,eye,reserved,choices);
    }
    choices.sort((a,b)=>a.distance-b.distance);
    reserved.clear();citizenAssets.clear();this.replaced.clear();this.shadows.length=0;
    const budget=this.context.budget();
    const selected:Party[]=[];
    for(const party of choices){
      if(reserved.size+party.seats.length>budget || party.seats.some(s=>reserved.has(s.guest.id)))continue;
      for(const seat of party.seats)reserved.add(seat.guest.id);
      selected.push(party);
    }
    for(const [id,actor] of this.residents)if(!reserved.has(id)){
      actor.dispose();this.residents.delete(id);
    }
    for(const party of selected){
      let ready=true;
      for(const {guest} of party.seats){
        let actor=this.residents.get(guest.id);
        if(!actor){
          actor=new Resident(guest);this.residents.set(guest.id,actor);
          this.root.add(actor.group);
        }
        actor.group.visible=false;
        // Paired guests load in order and appear together.
        if(ready)ready=actor.prepare(this.context);
      }
      if(!ready)continue;
      for(const seat of party.seats){
        this.residents.get(seat.guest.id)!.show(seat,time,calm);
        if('media' in seat.guest)citizenAssets.add('tirana-citizen-'+marchCompanions[seat.guest.media].citizen);
        this.replaced.add(seat.agent);this.shadows.push(seat);
      }
    }
  }
  clear(){
    for(const actor of this.residents.values())actor.dispose();
    this.residents.clear();this.context.reserved.clear();this.context.citizenAssets.clear();this.replaced.clear();this.shadows.length=0;
  }
}
