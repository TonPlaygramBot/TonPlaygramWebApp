import {MathUtils,Quaternion,Vector3} from 'three';
import {driverSocket} from '../shared/driverView.mjs';
import {carPoint,exitPoint,vehicleAnchors,VEHICLE_ANCHORS} from './vehicleCore.mjs';
import {solveHumanoidLimb} from './humanoidRig.mjs';

const smooth=MathUtils.smoothstep;

/** A single visual sample shared by the body and door for this draw. Never
 * reserve the exit or write it back: traffic can block either side before
 * the motor performs its own final check. */
export function sampleVehicleTransfer(sim){
  const action=sim?.body.action;
  if(!action||!['entering','exiting'].includes(action.kind)||!(action.duration>0))return;
  const {state,player}=sim,entering=action.kind==='entering';
  if(player.health<=0||!action.targetId||player.aircraftId)return;
  if(entering?player.carId:player.carId!==action.targetId)return;
  const car=(entering?sim.cars():state.cars).find(c=>c.id===action.targetId);
  if(!car||Math.abs(car.speed)>VEHICLE_ANCHORS.maxSpeed||driverSocket(car).open)return;
  let side=action.side,exit;
  if(entering){
    if((side!==0&&side!==1)||car.destroyed||car.burning||(car.driver&&car.driver!=='npc'))return;
    const door=carPoint(car,vehicleAnchors(car).doors[side]);
    if(Math.hypot(player.x-door.x,player.z-door.z)>2.4)return;
  }else{
    exit=exitPoint(state,car,sim.world);
    if(!exit)return;
    const lateral=(exit.x-car.x)*Math.cos(car.heading)-(exit.z-car.z)*Math.sin(car.heading);
    side=lateral>0?1:0;
  }
  const phase=(state.elapsed-action.start)/action.duration;
  if(!Number.isFinite(phase)||phase<0||phase>1)return;
  return {car,side,exit,opening:Math.sin(phase*Math.PI),progress:entering?phase:1-phase};
}

// The imported city car has Z-up door parents. Resolve the vehicle's
// vertical axis in each hinge's own parent, retaining its authored pivot.
const hinges=new WeakMap();
export function poseVehicleDoors(group,transfer){
  let pair=hinges.get(group);
  if(!pair){
    if(!transfer)return;
    const up=new Vector3(0,1,0).applyQuaternion(group.getWorldQuaternion(new Quaternion()));
    pair=['BodyDoorLColor1','BodyDoorRColor1'].map(name=>{
      const door=group.getObjectByName(name);
      if(!door?.parent)return;
      const axis=up.clone().applyQuaternion(door.parent.getWorldQuaternion(new Quaternion()).invert());
      const handle=door.getObjectByName(name.replace('Color1','Handle01'));
      const geometry=handle?.geometry;
      if(geometry&&!geometry.boundingBox)geometry.computeBoundingBox();
      const centre=geometry?.boundingBox?.getCenter(new Vector3());
      return {door,axis,rest:door.quaternion.clone(),handle,centre};
    });
    hinges.set(group,pair);
  }
  for(let i=0;i<pair.length;i++){
    const h=pair[i];
    if(!h)continue;
    if(transfer?.side===i){
      h.door.quaternion.setFromAxisAngle(h.axis,(i===0?-.85:.85)*transfer.opening).multiply(h.rest);
      // Use the actual moving grip, when authored. This sample only lives
      // for the current draw and is never attached to a simulation action.
      if(h.centre)transfer.handle=h.handle.localToWorld(h.centre.clone());
    }else h.door.quaternion.copy(h.rest);
  }
}

/** Work backwards from the rig's existing seated pose. The exact sloped
 * seat and all four cabin contacts come from FirstPersonBody on this frame.
 * Only the visual group moves, independently of player and camera anchors. */
export function poseVehicleTransfer(root,bones,transfer,standing,yaw){
  const {progress:t,side,exit}=transfer;
  const hips=bones.get('hips');
  if(!hips||t>=.93)return;
  const outside=exit??standing;
  const upright=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),yaw+Math.PI);
  const floor=new Vector3(outside.x,outside.y,outside.z);
  const seat=hips.getWorldPosition(new Vector3());
  const hipLocal=root.worldToLocal(seat.clone());
  const pelvis=hipLocal.clone().applyQuaternion(upright).add(floor);
  const slide=smooth(t,.23,.81),duck=smooth(t,.12,.45)*(1-smooth(t,.55,.89));
  const targets=[];
  for(const limb of ['left','right']){
    const sign=limb==='left'?1:-1;
    const outer=(limb==='left')===(side===0);
    for(const leg of [true,false]){
      const bone=bones.get(limb+(leg?'foot':'hand'));
      if(!bone)continue;
      // The inside foot clears the sill first on entry. Reverse the same
      // timeline on departure so the outside foot plants before standing.
      const blend=leg?(outer?smooth(t,.37,.88):smooth(t,.16,.68)):smooth(t,.18,.92);
      const target=leg?new Vector3(sign*.13,.10,outer?-.06:.09):new Vector3(sign*.25,-.08,.11);
      target.applyQuaternion(upright).add(leg?floor:pelvis).lerp(bone.getWorldPosition(new Vector3()),blend);
      target.y+=leg?.22*Math.sin(blend*Math.PI):duck*(outer?.17:.08);
      if(!leg&&outer&&transfer.handle){
        const reach=smooth(t,.02,.17)*(1-smooth(t,.28,.48));
        const close=1-smooth(target.distanceTo(transfer.handle),.45,.8);
        target.lerp(transfer.handle,reach*close);
      }
      targets.push({limb,leg,target});
    }
  }
  pelvis.lerp(seat,slide);
  pelvis.y-=.11*duck;
  root.quaternion.slerp(upright,1-smooth(t,.14,.78));
  root.rotateX(.34*duck);
  root.position.copy(pelvis).sub(hipLocal.applyQuaternion(root.quaternion));
  for(const {limb,leg,target} of targets)solveHumanoidLimb(root,bones,limb,target,leg);
}
