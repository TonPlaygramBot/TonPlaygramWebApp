import * as THREE from 'three';
import { CARD_H, CARD_W, TABLE_RADIUS, holePosition, texasChipReleasePoint, TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING } from './texasSurface.js';
import { humanoidBones, solveHumanoidLimb } from '../../../games/tiranastreets/street-career/humanoidRig.mjs';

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

const standingShoeProfiles = new WeakMap();

// Measure once per original GLB, not per seat or render frame. Keep the
// artist's foot orientation and shoe thickness rather than forcing every
// rig's ankle axes into the same Euler angles.
export function texasStandingShoeProfile(source) {
  if (standingShoeProfiles.has(source)) return standingShoeProfiles.get(source);
  const joints = humanoidBones(source);
  const floor = new THREE.Box3().setFromObject(source, true).min.y;
  const unit = source.getWorldScale(new THREE.Vector3()).y;
  const profile = {};
  for (const side of ['left', 'right']) {
    const foot = joints.get(side + 'foot');
    if (!foot || !Number.isFinite(floor) || !(unit > 0)) continue;
    const ankle = (foot.getWorldPosition(new THREE.Vector3()).y - floor) / unit;
    if (ankle > 0 && Number.isFinite(ankle)) {
      profile[side] = { ankle, orientation: foot.getWorldQuaternion(new THREE.Quaternion()) };
    }
  }
  standingShoeProfiles.set(source, profile);
  return profile;
}

export function plantTexasSeatedShoes(root, bones, chair, profile, floor) {
  if (!profile || !floor) return;
  const unit = root.getWorldScale(new THREE.Vector3()).y / chair.getWorldScale(new THREE.Vector3()).y;
  const chairRotation = chair.getWorldQuaternion(new THREE.Quaternion());
  const target = new THREE.Vector3();
  const rotation = new THREE.Quaternion();
  for (const side of ['left', 'right']) {
    const sample = profile[side];
    const foot = bones.get(side + 'foot');
    if (!sample || !foot?.parent) continue;
    target.set((side === 'left' ? 1 : -1) * floor.x, floor.y + sample.ankle * unit, floor.z);
    if (!solveHumanoidLimb(root, bones, side, chair.localToWorld(target), true)) continue;
    foot.parent.getWorldQuaternion(rotation).invert();
    foot.quaternion.copy(rotation.multiply(chairRotation).multiply(sample.orientation)).normalize();
    foot.updateWorldMatrix(false, true);
  }
}

const durations = { CARDS: 880, FOLD: TEXAS_FOLD_TIMING.duration, CHIP: TEXAS_CHIP_TIMING.rest, CHECK: 580 };

export function texasActionPhase(seat, now, reduced) {
  const elapsed = now-seat.pokerActionAt;
  const duration = durations[seat.pokerAction];
  return !reduced && elapsed>0 && elapsed<duration ? elapsed/duration : 0;
}

// Target the upper surface near the owner's edge of the first face-down card.
// Use its actual mesh coordinates, not hand-size assumptions or screen pixels.
export function texasFoldTouchPoint(seat, out = new THREE.Vector3()) {
  out.copy(seat.cardAnchor).addScaledVector(seat.right,-CARD_W*.54);
  out.addScaledVector(seat.forward,CARD_H*.5-.025);
  out.y += .012;
  return out;
}

// Visual contact only: the index approaches the far rim while the thumb
// closes over the near rim, on the same clock as the original chip meshes.
export function texasChipHandTouchPoint(seat, age, out = new THREE.Vector3()) {
  const { pickup, release } = TEXAS_CHIP_TIMING;
  const u = THREE.MathUtils.smoothstep(age, pickup, release);
  texasChipReleasePoint(seat,out)
    .lerp(seat.chipAnchor, 1 - u)
    .addScaledVector(seat.forward, -CARD_W * 0.15);
  const chipHeight = CARD_W * 0.04;
  out.y += chipHeight * 1.65 + 4 * u * (1 - u) * chipHeight * 1.6;
  return out;
}

// Swivel the shoulder and elbow around the solved shoulder-to-wrist
// line. This keeps the wrist fixed while clearing the outer table rim
// in lower chairs, rather than pulling the fingers off the card.
function createFoldElbowClearance(bones) {
  const upper = bones.get('rightarm');
  const elbow = bones.get('rightforearm');
  const wrist = bones.get('righthand');
  const shoulder = new THREE.Vector3();
  const bend = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const axis = new THREE.Vector3();
  const outer = new THREE.Vector3();
  const localElbow = new THREE.Vector3();
  const up = new THREE.Vector3();
  const upperWorld = new THREE.Quaternion();
  const parentWorld = new THREE.Quaternion();
  const swivel = new THREE.Quaternion();
  return (arena, chair, surfaceY, press) => {
    if (press < .08) return;
    upper.getWorldPosition(shoulder);
    elbow.getWorldPosition(localElbow);
    arena.worldToLocal(localElbow);
    // A larger fitted sleeve needs clearance before the elbow centre reaches the rim.
    const rim = THREE.MathUtils.clamp((TABLE_RADIUS+.29-Math.hypot(localElbow.x,localElbow.z))/.21,0,1);
    const lift = (surfaceY+.12-localElbow.y)*press*rim;
    if (lift <= 0) return;
    wrist.getWorldPosition(axis).sub(shoulder).normalize();
    elbow.getWorldPosition(bend).sub(shoulder);
    bend.addScaledVector(axis,-bend.dot(axis));
    tangent.crossVectors(axis,bend);
    const matrix = arena.matrixWorld.elements;
    up.set(matrix[4],matrix[5],matrix[6]);
    const arenaScale = up.length();
    up.normalize();
    const z = bend.dot(up), dz = tangent.dot(up);
    const amplitude = Math.hypot(z,dz);
    if (amplitude < 1e-5) return;
    const heading = Math.atan2(dz,z);
    const required = Math.min(amplitude,z+lift*arenaScale);
    const travel = Math.acos(THREE.MathUtils.clamp(required/amplitude,-1,1));
    const turn = Math.max(0,Math.abs(heading)-travel);
    // In nearly symmetric poses prefer a bent elbow outward, not into
    // the torso. The sign only breaks ties in the attainable height.
    outer.set(-1,0,0).transformDirection(chair.matrixWorld);
    const direction = Math.abs(dz) > .006 ? Math.sign(heading) : (tangent.dot(outer)>=0 ? 1 : -1);
    swivel.setFromAxisAngle(axis,direction*Math.min(1.65,turn));
    upper.getWorldQuaternion(upperWorld).premultiply(swivel);
    upper.parent.getWorldQuaternion(parentWorld).invert();
    upper.quaternion.copy(parentWorld.multiply(upperWorld)).normalize();
  };
}

// The authored thumb is far behind a straight index. Curl the index while
// pinching so the same logical contact remains reachable by both digits.
function createReferenceChipGrip(bones, tip) {
  const chain = digit => [1,2,3].map(n => bones.get('righthand'+digit+n));
  const index = chain('index');
  const thumb = chain('thumb');
  const folded = ['middle','ring','pinky'].map(chain).filter(digit=>digit.every(Boolean));
  const pad = bones.get('righthandthumb4');
  if (!pad || [...index,...thumb].some(joint => !joint)) return null;
  const rest = new Map([...index, ...thumb, ...folded.flat()].map(joint => [joint, joint.quaternion.clone()]));
  const bindTarget = new THREE.Vector3(), end = new THREE.Vector3(), toward = new THREE.Vector3();
  const up = new THREE.Vector3();
  const indexCurl = [.39,.66,.54], fingerCurl = [.12,.23,.25], thumbLimits = [1.25,.95,.75];
  const origin = new THREE.Vector3(), inverse = new THREE.Quaternion(), adjustment = new THREE.Quaternion();
  const solution = new THREE.Quaternion();
  const reset = () => rest.forEach((q,joint) => joint.quaternion.copy(q));
  return {
    reset,
    curl(weight) {
      index.forEach((joint,i) => {
        joint.quaternion.copy(rest.get(joint));
        joint.rotateX(indexCurl[i] * weight);
      });
      folded.forEach(digit=>digit.forEach((joint,i)=> {
        joint.quaternion.copy(rest.get(joint));
        joint.rotateX(fingerCurl[i]*weight);
      }));
    },
    oppose(chair, weight) {
      if (weight < .001) return;
      tip.getWorldPosition(bindTarget);
      thumb[0].getWorldPosition(toward).sub(bindTarget);
      // Aim for the opposite side of the chip, with clearance for the pad.
      up.set(0,1,0).transformDirection(chair.matrixWorld);
      toward.addScaledVector(up,-toward.dot(up)).normalize();
      bindTarget.addScaledVector(toward,CARD_W*.31).addScaledVector(up,-CARD_W*.025);
      for (let pass=0; pass<8; pass++) {
        for (let j=2; j>=0; j--) {
          const joint = thumb[j];
          joint.getWorldPosition(origin);
          joint.getWorldQuaternion(inverse).invert();
          pad.getWorldPosition(end).sub(origin).normalize().applyQuaternion(inverse);
          toward.copy(bindTarget).sub(origin).normalize().applyQuaternion(inverse);
          adjustment.setFromUnitVectors(end,toward);
          solution.copy(joint.quaternion).multiply(adjustment);
          const bind = rest.get(joint);
          const distance = bind.angleTo(solution);
          const limit = thumbLimits[j];
          joint.quaternion.copy(bind).slerp(solution,Math.min(1,limit/Math.max(distance,1e-6)));
        }
      }
      thumb.forEach(joint => joint.quaternion.slerp(rest.get(joint),1-weight).normalize());
    }
  };
}

function createReferenceContactHand(bones) {
  const wrist = bones.get('righthand');
  const tip = bones.get('righthandindex4');
  const index = bones.get('righthandindex1');
  const pinky = bones.get('righthandpinky1');
  if (!wrist || !tip || !index || !pinky) return null;
  const local = bone => wrist.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  const tipLocal = local(tip);
  const finger = tipLocal.clone().normalize();
  const across = local(index).sub(local(pinky));
  across.addScaledVector(finger,-across.dot(finger)).normalize();
  const palmUp = finger.clone().cross(across).normalize();
  if (tipLocal.lengthSq() < 1e-8 || palmUp.lengthSq() < .99) return null;
  const authoredBasisInverse = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,palmUp,finger)).invert();
  // Rolling the index down keeps the other digits clear of the felt.
  const forward = new THREE.Vector3(0,-.10,1).normalize();
  const row = new THREE.Vector3(1,-.15,0);
  row.addScaledVector(forward,-row.dot(forward)).normalize();
  const facing = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(row,new THREE.Vector3().crossVectors(forward,row),forward)
  ).multiply(authoredBasisInverse);
  const restWorld = new THREE.Quaternion();
  const goalWorld = new THREE.Quaternion();
  const contactWorld = new THREE.Quaternion();
  const parentWorld = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const worldTarget = new THREE.Vector3();
  const thumb = bones.get('righthandthumb1');
  const clearElbow = createFoldElbowClearance(bones);
  const grip = createReferenceChipGrip(bones, tip);
  const upper = bones.get('rightarm'), forearm = wrist.parent;
  const localAxis = wrist.position.clone().normalize();
  const upperRest = new THREE.Quaternion(), forearmRest = new THREE.Quaternion(), handRest = new THREE.Quaternion();
  const handDelta = new THREE.Quaternion(), twist = new THREE.Quaternion(), forearmShare = new THREE.Quaternion();
  const contactTip = new THREE.Vector3();
  const pose = (root, chair, seat, rest, age, chip = false) => {
    const { contact, release, follow, duration } = chip ? {
      contact: TEXAS_CHIP_TIMING.pickup,
      release: TEXAS_CHIP_TIMING.release,
      follow: TEXAS_CHIP_TIMING.release + 65,
      duration: TEXAS_CHIP_TIMING.rest
    } : TEXAS_FOLD_TIMING;
    const press = THREE.MathUtils.smoothstep(age,0,contact) *
      (1-THREE.MathUtils.smoothstep(age,follow,duration));
    const carry = THREE.MathUtils.smoothstep(age,release,follow);
    // The card owns the slide after release; the hand follows briefly and
    // lifts rather than pretending to carry the now-separated pair.
    const aim = chip ? texasChipHandTouchPoint(seat, age, edge) : texasFoldTouchPoint(seat, edge);
    seat.group.parent.localToWorld(aim);
    chair.worldToLocal(edge);
    edge.z += (chip ? .035 : .20) * carry;
    // The skinned pad extends below the index end bone at the fold angle.
    // Clear the felt while the pad (not the skeleton joint) meets the card edge.
    edge.y += .09 * carry + (chip ? 0 : .014);
    upperRest.copy(upper.quaternion);
    forearmRest.copy(forearm.quaternion);
    handRest.copy(wrist.quaternion);
    wrist.getWorldQuaternion(restWorld);
    chair.getWorldQuaternion(contactWorld).multiply(facing);
    goalWorld.slerpQuaternions(restWorld,contactWorld,press);
    const pinch = chip ? THREE.MathUtils.smoothstep(age, contact - 65, contact) * (1 -
      THREE.MathUtils.smoothstep(age, release + 20, release + 105)) : press;
    if (chip && grip) grip.curl(pinch);
    wrist.getWorldScale(scale);
    if (chip && grip) wrist.worldToLocal(tip.getWorldPosition(contactTip));
    else contactTip.copy(tipLocal);
    offset.copy(contactTip).multiply(scale).applyQuaternion(goalWorld);
    worldTarget.copy(rest).lerp(edge,press);
    // Arc above the cushion/table edge on approach and recovery; do not
    // run the palm through the felt by blending straight to the contact.
    worldTarget.y += .30 * Math.sin(Math.PI*press);
    chair.localToWorld(worldTarget);
    // Interpolate between the resting wrist and the solved wrist-under-tip.
    worldTarget.addScaledVector(offset,-press);
    solveHumanoidLimb(root,bones,'right',worldTarget);
    clearElbow(seat.group.parent, chair, chip ? seat.chipAnchor.y : seat.cardAnchor.y, press);
    forearm.getWorldQuaternion(parentWorld).invert();
    wrist.quaternion.copy(parentWorld.multiply(goalWorld)).normalize();
    // Share axial pronation with the forearm, not all through the wrist.
    // Its axis points to the wrist, so axial roll never moves either joint.
    handDelta.copy(wrist.quaternion).multiply(handRest.invert()).normalize();
    handRest.invert();
    const axial = handDelta.x*localAxis.x + handDelta.y*localAxis.y + handDelta.z*localAxis.z;
    twist.set(localAxis.x*axial,localAxis.y*axial,localAxis.z*axial,handDelta.w).normalize();
    forearmShare.identity().slerp(twist,.62).normalize();
    forearm.quaternion.multiply(forearmShare).normalize();
    wrist.quaternion.premultiply(forearmShare.invert()).normalize();
    // Blend from the actual authored seated elbow before IK takes over,
    // with full contact preserved from the end of approach to release.
    const takeOver = THREE.MathUtils.smoothstep(press,0,.22);
    upper.quaternion.slerp(upperRest,1-takeOver);
    forearm.quaternion.slerp(forearmRest,1-takeOver);
    wrist.quaternion.slerp(handRest,1-takeOver);
    if (chip && grip) grip.oppose(chair,pinch);
    else thumb?.rotateX((chip ? -.47 : -.8) * pinch);
  };
  pose.reset = grip?.reset;
  return pose;
}

// Rest targets are captured before placement in a chair. Solve in world
// space only during the gesture, then restore the calibrated joint angles.
export function applyTexasHandAction(root, bones, { referenceFold = false } = {}) {
  const contactHand = referenceFold ? createReferenceContactHand(bones) : null;
  const point = new THREE.Vector3();
  const chips = new THREE.Vector3();
  const wager = new THREE.Vector3();
  const card = new THREE.Vector3();
  const push = new THREE.Vector3();
  const arms = ['left','right'].map(side=>{
    const upper = bones.get(side+'arm'), lower = bones.get(side+'forearm');
    const wrist = bones.get(side+'hand');
    const origin = wrist.getWorldPosition(new THREE.Vector3());
    return {side, upper, lower, wrist, origin, a:upper.quaternion.clone(), b:lower.quaternion.clone(), palm:wrist.quaternion.clone(),
      thumb:bones.get(side+'handthumb1'), thumbRest:bones.get(side+'handthumb1')?.quaternion.clone()};
  });
  let moving = false, foldingWrist = false;
  return (action,phase,chair,lift=0,seat)=>{
    if (!moving && !phase) return;
    moving = !!phase;
    const effort = Math.sin(phase*Math.PI)**2;
    for (const {side,upper,lower,wrist,origin,a,b,palm,thumb,thumbRest} of arms) {
      upper.quaternion.copy(a);
      lower.quaternion.copy(b);
      if (side==='right' && foldingWrist) {
        wrist.quaternion.copy(palm);
        if (thumbRest) thumb.quaternion.copy(thumbRest);
        contactHand?.reset?.();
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
          if (contactHand) {
            contactHand(root,chair,seat,point,t);
            foldingWrist = true;
            continue;
          }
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
          if (contactHand) {
            contactHand(root, chair, seat, point, phase * TEXAS_CHIP_TIMING.rest, true);
            foldingWrist = true;
            continue;
          }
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
