import * as THREE from 'three';
import { holePosition, texasChipReleasePoint, TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING } from './texasSurface.js';
import { solveHumanoidLimb } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';

export function releaseModel(...roots) {
  const resources = new Set();
  for (const root of roots) {
    root?.removeFromParent();
    root?.traverse(obj => {
      if (!obj.isMesh) return;
      resources.add(obj.geometry);
      if (obj.skeleton) resources.add(obj.skeleton);
      for (const mat of [obj.material].flat()) {
        if (!mat) continue;
        resources.add(mat);
        for (const value of Object.values(mat)) {
          if (value?.isTexture) resources.add(value);
        }
      }
    });
  }
  for (const resource of resources) resource.dispose();
}

// Imported chairs share an outer footprint, but their cushion heights
// differ. Probe only chair meshes on a centre line away from the backrest.
export function cushionHeight(seat, fallback) {
  const { group, chairMeshes } = seat;
  if (!chairMeshes?.length) return fallback;
  group.updateWorldMatrix(true,true);
  const from = group.localToWorld(new THREE.Vector3(0,1.5,.12));
  const down = new THREE.Vector3(0,-1,0).transformDirection(group.matrixWorld);
  const probe = new THREE.Raycaster(from,down);
  for (const hit of probe.intersectObjects(chairMeshes,false)) {
    const y = group.worldToLocal(hit.point).y;
    if (y > -.28 && y < .47) return y;
  }
  return fallback;
}

const durations = { CARDS: 880, FOLD: TEXAS_FOLD_TIMING.duration, CHIP: TEXAS_CHIP_TIMING.rest, CHECK: 580 };

export function texasActionPhase(seat, now, reduced) {
  const elapsed = now-seat.pokerActionAt;
  const duration = durations[seat.pokerAction];
  return !reduced && elapsed>0 && elapsed<duration ? elapsed/duration : 0;
}

// Rest targets are captured before placement in a chair. Solve in world
// space only during the gesture, then restore the calibrated joint angles.
export function applyTexasHandAction(root, bones) {
  const point = new THREE.Vector3();
  const chips = new THREE.Vector3();
  const wager = new THREE.Vector3();
  const card = new THREE.Vector3();
  const push = new THREE.Vector3();
  const arms = ['left','right'].map(side=>{
    const upper = bones.get(side+'arm'), lower = bones.get(side+'forearm');
    const wrist = bones.get(side+'hand');
    const origin = wrist.getWorldPosition(new THREE.Vector3());
    return {side, upper, lower, wrist, origin, a:upper.quaternion.clone(), b:lower.quaternion.clone(), palm:wrist.quaternion.clone()};
  });
  let moving = false, foldingWrist = false;
  return (action,phase,chair,lift=0,seat)=>{
    if (!moving && !phase) return;
    moving = !!phase;
    const effort = Math.sin(phase*Math.PI)**2;
    for (const {side,upper,lower,wrist,origin,a,b,palm} of arms) {
      upper.quaternion.copy(a);
      lower.quaternion.copy(b);
      if (side==='right' && foldingWrist) {
        wrist.quaternion.copy(palm);
        foldingWrist = false;
      }
      if (!phase || (action!=='CARDS' && side==='left')) continue;
      point.copy(origin);
      point.y += lift;
      if (action==='CARDS') {
        point.x *= 1-.4*effort;
        point.y += .14*effort;
        point.z += .144*effort;
      } else if (action==='FOLD') {
        const parent = seat?.group?.parent;
        if (parent && seat.cardAnchor && seat.right && seat.forward) {
          const t = phase * TEXAS_FOLD_TIMING.duration;
          const {contact,release,follow,duration} = TEXAS_FOLD_TIMING;
          // The wrist is behind the fingertips, which reach across the card
          // edge. Keep the full push within the seated actor's arm reach.
          card.copy(holePosition(seat,0)).addScaledVector(seat.forward,.135);
          card.y += .095;
          push.copy(card).addScaledVector(seat.forward,-.265).addScaledVector(seat.right,.08);
          push.y += .018;
          for (const target of [card,push]) chair.worldToLocal(parent.localToWorld(target));
          if (t < contact) point.lerp(card,THREE.MathUtils.smoothstep(t,0,contact));
          else if (t < follow) point.copy(card).lerp(push,THREE.MathUtils.smoothstep(t,contact,follow));
          else point.lerp(push,1-THREE.MathUtils.smoothstep(t,follow,duration));
          const flick = THREE.MathUtils.smoothstep(t,contact,release)*(1-THREE.MathUtils.smoothstep(t,release,follow));
          wrist.rotateX(-.21*flick);
          foldingWrist = true;
        } else {
          point.x += .38*effort;
          point.z += .39*effort;
          point.y -= .09*effort;
        }
      } else if (action==='CHIP') {
        const parent = seat?.group?.parent;
        if (parent && seat.chipAnchor && seat.betAnchor) {
          // Reach the rack, follow through towards the bet, then settle.
          // Targets are in arena space; this also works for rotated seats
          // and for Turi's mount nested below the chair's seat group.
          parent.localToWorld(chips.copy(seat.chipAnchor));
          parent.localToWorld(texasChipReleasePoint(seat, wager));
          chair.worldToLocal(chips);
          chair.worldToLocal(wager);
          chips.y += .074;
          wager.y += .085;
          const { pickup, release, rest } = TEXAS_CHIP_TIMING;
          const age = phase * rest;
          if (age < pickup) {
            point.lerp(chips,THREE.MathUtils.smoothstep(age,0,pickup));
          } else if (age < release) {
            point.copy(chips).lerp(wager,THREE.MathUtils.smoothstep(age,pickup,release));
          } else {
            point.lerp(wager,1-THREE.MathUtils.smoothstep(age,release,rest));
          }
        } else {
          point.z += .42*effort;
          point.y += (.13*Math.sin(phase*2*Math.PI)-.09)*effort;
        }
      } else {
        const tap = effort*Math.sin(phase*2*Math.PI)**2;
        point.z += .32*effort;
        point.y -= .048*effort+.23*tap;
      }
      solveHumanoidLimb(root,bones,side,chair.localToWorld(point));
    }
  };
}
