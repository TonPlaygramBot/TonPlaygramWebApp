import * as THREE from 'three';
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

const durations = { CARDS: 880, FOLD: 670, CHIP: 810, CHECK: 580 };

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
  const arms = ['left','right'].map(side=>{
    const upper = bones.get(side+'arm'), lower = bones.get(side+'forearm');
    const origin = bones.get(side+'hand').getWorldPosition(new THREE.Vector3());
    return {side, upper, lower, origin, a:upper.quaternion.clone(), b:lower.quaternion.clone()};
  });
  let moving = false;
  return (action,phase,chair,lift=0,seat)=>{
    if (!moving && !phase) return;
    moving = !!phase;
    const effort = Math.sin(phase*Math.PI)**2;
    for (const {side,upper,lower,origin,a,b} of arms) {
      upper.quaternion.copy(a);
      lower.quaternion.copy(b);
      if (!phase || (action!=='CARDS' && side==='left')) continue;
      point.copy(origin);
      point.y += lift;
      if (action==='CARDS') {
        point.x *= 1-.4*effort;
        point.y += .14*effort;
        point.z += .144*effort;
      } else if (action==='FOLD') {
        point.x += .38*effort;
        point.z += .39*effort;
        point.y -= .09*effort;
      } else if (action==='CHIP') {
        const parent = seat?.group?.parent;
        if (parent && seat.chipAnchor && seat.betAnchor) {
          // Reach the rack, follow through towards the bet, then settle.
          // Targets are in arena space; this also works for rotated seats
          // and for Turi's mount nested below the chair's seat group.
          parent.localToWorld(chips.copy(seat.chipAnchor));
          parent.localToWorld(wager.copy(seat.betAnchor));
          chair.worldToLocal(chips);
          chair.worldToLocal(wager);
          chips.y += .074;
          wager.y += .092;
          // Release before reaching centre so seated elbows stay bent.
          wager.lerp(chips,.38);
          if (phase < .28) {
            point.lerp(chips,THREE.MathUtils.smoothstep(phase,0,.28));
          } else if (phase < .66) {
            point.copy(chips).lerp(wager,THREE.MathUtils.smoothstep(phase,.28,.66));
          } else {
            point.lerp(wager,1-THREE.MathUtils.smoothstep(phase,.66,1));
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
