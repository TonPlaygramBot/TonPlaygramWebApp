import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { solveHumanoidGrip } from '../street-career/humanoidHands.mjs';
import { quadCentre, supportMuzzle, type createSupportKarts } from './supportKart.mjs';
import { kartMistPitch } from './mistLight.mjs';

type Unit=ReturnType<typeof createSupportKarts>[number];
type Passenger={
  root:T.Group;
  hands:Map<string,T.Bone>;
  fingers:{bone:T.Bone;open:T.Quaternion}[];
};

// One rigid mesh per prop. Its origin is the release point, with the
// grip sockets behind the opening along the local +Z axis.
function launcher(gas:boolean, stripe:number) {
  const parts:T.BufferGeometry[]=[];
  const steel=0x48576b, ink=0x16212f, rubber=0x0e131b;
  function piece(g:T.BufferGeometry, tint:number, x:number,y:number,z:number) {
    const geometry=g.index ? g.toNonIndexed() : g;
    if (geometry!==g) g.dispose();
    const color=new T.Color(tint);
    const rgb=new Float32Array(geometry.attributes.position.count*3);
    for (let i=0; i<rgb.length; i+=3) color.toArray(rgb,i);
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3));
    parts.push(geometry.translate(x,y,z));
  }
  function box(tint:number,w:number,h:number,d:number,y:number,z:number,pitch=0) {
    piece(new RoundedBoxGeometry(w,h,d,1,.007).rotateX(pitch),tint,0,y,z);
  }
  function barrel(tint:number,r:number,length:number,z:number) {
    piece(new T.CylinderGeometry(r,r,length,14).rotateX(Math.PI/2),tint,0,0,z);
  }
  const radius=gas ? .048 : .028;
  barrel(steel,radius,.31,.156);
  barrel(ink,radius+.006,.036,.019);
  barrel(0x05090e,radius-.006,.004,0);
  barrel(stripe,radius+.003,.038,.071);
  box(ink,.086,.105,.196,0,.349);
  box(stripe,.088,.035,.103,.014,.343);
  box(rubber,.049,.155,.053,-.101,.389,-.19);
  box(steel,.036,.046,.137,-.015,.505);
  box(rubber,.057,.125,.046,-.036,.582);
  box(ink,.056,.035,.105,.068,.31);
  if (gas) {
    barrel(ink,.059,.112,.191);
    for (let j=0;j<4;j++) barrel(steel,.062,.008,.152+j*.026);
  } else {
    box(ink,.081,.072,.142,-.022,.191);
    box(stripe,.083,.026,.134,-.024,.191);
    box(ink,.053,.087,.055,-.078,.301);
  }
  const item=new T.Mesh(mergeGeometries(parts),new T.MeshStandardMaterial({
    vertexColors:true,roughness:.52,metalness:.27
  }));
  for (const g of parts) g.dispose();
  item.name=gas?'Gaz':'Gomë';
  item.castShadow=true;
  return item;
}

function unitBadge(gas:boolean) {
  const canvas=document.createElement('canvas');
  canvas.width=256;
  canvas.height=96;
  const ctx=canvas.getContext('2d')!;
  ctx.fillStyle='#10356c';
  ctx.fillRect(0,0,256,96);
  ctx.textAlign='center';
  ctx.fillStyle='#f4f7fb';
  ctx.font='900 62px sans-serif';
  ctx.fillText('FNSH',128,54);
  ctx.fillStyle=gas?'#39d6cc':'#ffac21';
  ctx.font='bold 31px sans-serif';
  ctx.fillText(gas?'GAZ':'GOMË',128,89);
  const map=new T.CanvasTexture(canvas);
  map.colorSpace=T.SRGBColorSpace;
  const front=new T.PlaneGeometry(.39,.146).rotateY(Math.PI).translate(quadCentre,.728,-1.028);
  const rear=new T.PlaneGeometry(.38,.142).translate(quadCentre,.812,1.069);
  const plate=new T.Mesh(mergeGeometries([front,rear]),new T.MeshBasicMaterial({map}));
  front.dispose();
  rear.dispose();
  return plate;
}

export function createSupportLauncher(kart:T.Group,passenger:Passenger,driver:T.Bone,gas:boolean,stripe:number) {
  const item=launcher(gas,stripe);
  const pulse=new T.Mesh(new T.SphereGeometry(.05,8,5),new T.MeshBasicMaterial({
    color:gas?0xd0fff0:0xffe391,transparent:true,depthWrite:false,toneMapped:false
  }));
  pulse.position.z=-.045;
  item.add(pulse);
  kart.add(unitBadge(gas),item);
  const round=gas ? null : new T.Mesh(new T.SphereGeometry(.055,14,10),
    new T.MeshStandardMaterial({color:0x101114,roughness:.68,metalness:0}));
  if (round) {
    round.name='Predha';
    kart.add(round);
  }
  const chest=passenger.root.getObjectByName('spine02')!;
  const head=passenger.root.getObjectByName('head')!;
  const spineRest=chest.quaternion.clone(), headRest=head.quaternion.clone(), driverRest=driver.quaternion.clone();
  const arms=['leftarm','leftforearm','lefthand','rightarm','rightforearm','righthand'].map(key=>{
    const bone=passenger.hands.get(key)!;
    return {bone,rest:bone.quaternion.clone()};
  });
  const muzzle=new T.Vector3(), target=new T.Vector3(), along=new T.Vector3(), normal=new T.Vector3();
  const up=new T.Vector3(0,1,0);
  const ready=new T.Vector3(quadCentre+.279,1.421,-.132);
  const recoilAxis=new T.Vector3();
  let previousAim=-1, previousYaw=0, previousPitch=0, previousKick=0;

  function grip(side:'left'|'right',curl:number) {
    const left=side==='left';
    // Support the barrel from below with the fingers wrapping upwards.
    // The other hand closes around the vertical grip.
    if (left) {
      target.set(-.016,gas?-.073:-.067,.205);
      along.set(1,.07,-.13);
      normal.set(0,1,0);
    } else {
      target.set(.034,-.109,.407);
      along.set(-.16,0,-1);
      normal.set(-1,0,0);
    }
    item.localToWorld(target);
    along.transformDirection(item.matrixWorld);
    normal.transformDirection(item.matrixWorld);
    solveHumanoidGrip(passenger.root,passenger.hands,side,target,along,normal,curl);
  }

  return (k:Unit,calm:boolean,away:boolean)=>{
    item.visible=!k.disabled;
    if (round) {
      round.visible=!away && !k.disabled && (!!k.round?.active ||
        !calm && k.phase!=='idle' && !!k.round?.focus?.impactUntil);
      if (round.visible) round.position.set(k.round.x-k.x,k.round.y,k.round.z-k.z).applyAxisAngle(up,-k.yaw);
    }
    const aim=away?0:T.MathUtils.smoothstep(k.aim,0,1);
    const kick=away || calm?0:k.recoil;
    if (!aim && !kick && !previousAim && !previousKick) return;
    supportMuzzle(k,muzzle);
    const dx=k.targetX-muzzle.x, dz=k.targetZ-muzzle.z;
    const angle=Math.atan2(-dx,-dz)-k.yaw;
    const yaw=aim*Math.atan2(Math.sin(angle),Math.cos(angle));
    const range=Math.hypot(dx,dz);
    const pitch=T.MathUtils.lerp(-.21,gas?kartMistPitch(range):Math.atan2(k.targetY-muzzle.y,range),aim);
    // A moving chassis carries the entire rig. Only a change of pose
    // requires another pair of arm solves.
    if (aim===previousAim && yaw===previousYaw && pitch===previousPitch && kick===previousKick) return;
    const firstPose=previousAim<0;
    previousAim=aim;
    previousYaw=yaw;
    previousPitch=pitch;
    previousKick=kick;
    muzzle.x-=k.x;
    muzzle.z-=k.z;
    muzzle.applyAxisAngle(up,-k.yaw);
    item.position.lerpVectors(ready,muzzle,aim);
    item.rotation.set(pitch+.07*kick,yaw,0,'YXZ');
    item.position.addScaledVector(recoilAxis.set(0,0,1).applyQuaternion(item.quaternion),.048*kick);
    pulse.visible=kick>.52;
    pulse.material.opacity=kick*.76;
    pulse.scale.set(.74,.74,1.85).multiplyScalar(kick);
    chest.quaternion.copy(spineRest);
    chest.rotateY(.56*yaw);
    chest.rotateX(.044*aim-.032*kick);
    head.quaternion.copy(headRest);
    head.rotateY(.42*yaw);
    head.rotateX(-.34*pitch);
    driver.quaternion.copy(driverRest);
    driver.rotateY(.16*yaw);
    for (const {bone,rest} of arms) bone.quaternion.copy(rest);
    // Both contacts are rigid in the prop frame. Curl the phalanges
    // once, then solve only shoulders, elbows and wrists as it moves.
    if (firstPose) for (const {bone,open} of passenger.fingers) bone.quaternion.copy(open);
    grip('right',firstPose ? .95 : 0);
    grip('left',firstPose ? .95 : 0);
  };
}
