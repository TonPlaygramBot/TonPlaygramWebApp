import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { createResponseQuad, handle, pilotSeat, rearSeat } from './responseQuad';
import { solveHumanoidGrip } from '../street-career/humanoidHands.mjs';
import { createKartSeat, type KartSeat } from './turi';
import type { createSupportKart, createSupportKarts } from './supportKart.mjs';
import { createSupportLauncher } from './supportLauncher';

type Rig = {
  root:T.Group; seat:KartSeat;
  move(steer:number,speed:number,distance:number,time:number,accent:number,calm:boolean,brake:boolean):void;
};

// Give the taller uniform room above the knees. This moves the steering
// wheel and its matching grip sockets only on this shuttle.
const gripLift=.36;

// The original FNSH rig uses MakeHuman's split upper/lower limbs. The first
// joint of each pair is the hinge, the second carries the uniform weights.
function sit(person:T.Group,seat:KartSeat,atv?:typeof pilotSeat) {
  const root=person.children[0] as T.Group;
  const bone=(name:string)=>root.getObjectByName(name) as T.Bone;
  const bones=new Map([['hips',bone('root')],['head',bone('head')]]);
  const shoes=[new T.Quaternion(),new T.Quaternion()];
  const sides=['left','right'] as const;
  sides.forEach((side,i)=>{
    const suffix=i?'R':'L';
    for (const [joint,source] of Object.entries({
      upleg:'upperleg01',leg:'lowerleg01',foot:'foot',arm:'upperarm01',forearm:'lowerarm01',hand:'wrist'
    })) bones.set(side+joint,bone(source+suffix));
    ['thumb','index','middle','ring','pinky'].forEach((finger,f)=>{
      for (let j=1;j<=3;j++) bones.set(side+'hand'+finger+j,bone('finger'+(f+1)+'-'+j+suffix));
    });
    bones.get(side+'foot')!.getWorldQuaternion(shoes[i]);
  });
  // Straight shuttle. Solve the two fixed sets of contacts once, including
  // the responder's handrail, and preserve the boot soles on the footboard.
  const fingers=[...bones].filter(([name])=>name.includes('hand') && !name.endsWith('hand'))
    .map(([,bone])=>({bone,open:bone.quaternion.clone()}));
  const pose=createKartSeat(root,bones,gripLift);
  if (!atv) pose.apply(seat,true);
  else {
    const {body}=seat, hips=bones.get('hips')!;
    const point=new T.Vector3();
    body.localToWorld(point.set(0,atv.y,atv.z));
    hips.position.copy(hips.parent!.worldToLocal(point));
    const pilot=atv===pilotSeat;
    if (pilot) root.getObjectByName('spine02')!.rotateX(.18);
    const forward=new T.Vector3(0,0,-1).transformDirection(body.matrixWorld);
    const down=new T.Vector3(0,-1,0).transformDirection(body.matrixWorld);
    sides.forEach((side,i)=>{
      const sign=i?1:-1;
      body.localToWorld(point.set(sign*(pilot?.341:.374),atv.step+.112,atv.footZ));
      solveHumanoidLimb(root,bones,side,point,true);
      if (!pilot) return;
      body.localToWorld(point.set(sign*handle.x,handle.y,handle.z));
      solveHumanoidGrip(root,pose.hands,side,point,forward,down,.94);
    });
  }
  sides.forEach((side,i)=>{
    const foot=bones.get(side+'foot')!;
    foot.quaternion.copy(foot.parent!.getWorldQuaternion(new T.Quaternion()).invert().multiply(shoes[i]));
  });
  return {root,bones,fingers,hands:pose.hands};
}

// Build the passenger pod around Racing's seat sockets. Keep the additional
// rigid parts to a single draw plus one shared wheel and a status light.
function sideSeat(rig:Rig) {
  const body=new T.Group();
  const scale=rig.seat.body.parent!.scale.x;
  body.position.set(-.91/scale,.18/scale,0);
  rig.seat.body.add(body);
  const steering=rig.seat.body.getObjectByName('steering_wheel')!;
  steering.position.y+=gripLift;
  const wheel=rig.seat.body.getObjectByName('wheel_rr')!.clone();
  wheel.name='Side seat wheel';
  wheel.scale.setScalar(.69);
  wheel.position.set(-1.04/scale,wheel.position.y*.69,-.32);
  rig.seat.body.add(wheel);
  const parts:T.BufferGeometry[]=[];
  const point=new T.Vector3();
  function panel(y:number,z:number,w:number,h:number,d:number,color:number,x=0) {
    rig.root.worldToLocal(body.localToWorld(point.set(0,y,z)));
    const piece=new RoundedBoxGeometry(w,h,d,1,Math.min(.037,.43*w,.43*h,.43*d)).translate(point.x+x,point.y,point.z);
    const tint=new T.Color(color);
    const rgb=new Float32Array(piece.getAttribute('position').count*3);
    for(let i=0;i<rgb.length;i+=3) tint.toArray(rgb,i);
    piece.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(piece);
  }
  panel(.70+gripLift*.5-.18/scale,.16,.031,(gripLift+.03)*scale,.031,0x465468,-.91);
  // A narrow footboard beside the tyres. Join to the main chassis only
  // between the two axles, so both wheels have room to roll.
  panel(.05,.15,.48,.065,1.7*scale,0x303b4d,.037);
  panel(.05,0,.465,.05,.84*scale,0x303b4d,-.43);
  panel(.22,-.25,.478,.30*scale,.53*scale,0x145bb3);
  panel(.39,-.25,.5,.09*scale,.53*scale,0x253146);
  panel(.68,-.55,.49,.65*scale,.068,0x253146);
  panel(.59,.16,.053,.94*scale,.053,0x465468);
  panel(.70+gripLift,.16,.42,.041,.041,0xccd5da);
  panel(.39,.40,.075,.68*scale,.84*scale,0x007957,.25);
  panel(.42,.40,.012,.29,.081,0xffffff,.29);
  panel(.42,.40,.012,.081,.29,0xffffff,.29);
  panel(.14,.4,.012,.038,.74*scale,0xffcd20,.29);
  const shell=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({vertexColors:true,roughness:.7}));
  for (const piece of parts) piece.dispose();
  const lamp=new T.Mesh(new T.CylinderGeometry(.052,.068,.09,12),new T.MeshBasicMaterial({toneMapped:false}));
  rig.root.worldToLocal(body.localToWorld(point.set(0,1.015,-.55)));
  lamp.position.set(.75,point.y+.04,point.z);
  rig.root.add(shell,lamp);
  return {seat:{...rig.seat,body},lamp,wheel,tyre:wheel.position.y*scale};
}

export function createSupportKartView(rig:Rig,police:{responder():T.Group}) {
  const {root}=rig;
  root.name='FNSH · Ndihma e parë';
  const driver=police.responder(), medic=police.responder();
  driver.name='Shoferi';
  medic.name='Ndihmësi';
  root.add(driver,medic);
  const {seat,lamp,wheel,tyre}=sideSeat(rig);
  const pilot=sit(driver,rig.seat);
  const passenger=sit(medic,seat);
  const joints=[...passenger.bones].filter(([name])=>name.startsWith('right') &&
    (name.includes('arm') || name.includes('hand')));
  const grip=joints.map(([,joint])=>({joint,q:joint.quaternion.clone()}));
  const heads=[pilot,passenger].map(({bones})=>{
    const head=bones.get('head')!;
    return {head,q:head.quaternion.clone()};
  });
  const point=new T.Vector3(),up=new T.Vector3(),side=new T.Vector3();
  let previous=0, previousWave=0;
  function update(k:ReturnType<typeof createSupportKart>,time:number,calm:boolean,away:boolean) {
    root.position.set(k.x,0,k.z);
    rig.move(0,away?0:-k.speed,k.distance,time,0x145bb3,calm,away || !k.speed);
    wheel.rotation.x=calm ? 0 : k.distance/tyre;
    const signal=away?0:k.signal;
    const active=signal>0;
    lamp.material.color.setHex(!away && k.supporting ? 0x58ffb5 : active || !away && k.phase==='yield' ? 0xffab15 : 0x994322);
    const wave=active && !calm ? Math.sin(time*4)*.105 : 0;
    if (previous===signal && wave===previousWave) return;
    previous=signal;
    previousWave=wave;
    for (const {joint,q} of grip) joint.quaternion.copy(q);
    heads.forEach(({head,q},i)=>{
      head.quaternion.copy(q);
      head.rotateY(-(i ? .45 : .12)*signal);
    });
    if (!active) return;
    const amount=T.MathUtils.smoothstep(signal,0,1);
    // Interpolate the actual hand joints from the rail to an open-palm
    // safety signal. No gameplay action is emitted from this render pose.
    for (const {bone,open} of passenger.fingers) if (bone.name.endsWith('R')) bone.quaternion.copy(open);
    seat.body.localToWorld(point.set(-.56-wave,1.62,-.04));
    up.set(0,1,0).transformDirection(seat.body.matrixWorld);
    side.set(-1,0,0).transformDirection(seat.body.matrixWorld);
    solveHumanoidGrip(passenger.root,passenger.bones,'right',point,up,side,0);
    for (const {joint,q} of grip) joint.quaternion.slerp(q,1-amount);
  }
  return {root,update,detach(){
    driver.removeFromParent();
    medic.removeFromParent();
  }};
}

type Unit = ReturnType<typeof createSupportKarts>[number];

export function createResponseKartView(police:{responder():T.Group},kind:Unit['kind']) {
  const gas=kind==='gas';
  const stripe=gas ? 0x39d6cc : 0xffac21;
  const {root,frame,move,paint}=createResponseQuad(stripe);
  const seat={body:frame,yaw:0,steer:0,speed:0,time:0};
  const driver=police.responder(), operator=police.responder();
  root.name=gas?'FNSH · Gaz':'FNSH · Gomë';
  driver.name='Shoferi';
  operator.name='Pasagjeri';
  root.add(driver,operator);
  const pilot=sit(driver,seat,pilotSeat);
  const passenger=sit(operator,seat,rearSeat);
  const launcher=createSupportLauncher(root,passenger,pilot.bones.get('head')!,gas,stripe);
  function update(k:Unit,calm:boolean,away:boolean) {
    root.position.set(k.x,0,k.z);
    root.rotation.y=k.yaw;
    driver.visible=operator.visible=!k.disabled;
    paint.color.setScalar(k.charred ? .095 : k.fire ? Math.max(.1,1-k.fire.age*.13) : 1);
    move(k.distance,calm,away || k.disabled,k.aim);
    launcher(k,calm,away);
  }
  return {root,frame,update,detach(){
    driver.removeFromParent();
    operator.removeFromParent();
  }};
}
