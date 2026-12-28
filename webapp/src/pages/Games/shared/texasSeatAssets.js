import * as THREE from 'three';
import { createTableFingerBend } from './tableHandPose.js';
import {
  CARD_H, CARD_W, TABLE_RADIUS, holePosition, texasChipReleasePoint, texasWagerProgress,
  texasCardTouchPoint, texasHoleCardLift, texasReturnAngle, TEXAS_CARDS_TIMING, TEXAS_INSPECT_TIMING, TEXAS_CHIP_TIMING, TEXAS_FOLD_TIMING
} from './texasSurface.js';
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

// The verified Casual Citizen seat needs a modest outward/down knee pole.
// Keep this seat-only correction separate from the shared city/player rig.
export function solveTexasSeatedLeg(root,bones,side,target) {
 if(root.userData.citizenContact!==true)return solveHumanoidLimb(root,bones,side,target,true);
 const upper=bones.get(side+'upleg'), lower=bones.get(side+'leg'), end=bones.get(side+'foot');
 if(!upper?.parent||!lower?.parent||!end)return false;
 const start=upper.getWorldPosition(new THREE.Vector3()),middle=lower.getWorldPosition(new THREE.Vector3()),tip=end.getWorldPosition(new THREE.Vector3());
 const a=start.distanceTo(middle),b=middle.distanceTo(tip),axis=target.clone().sub(start);
 if(a<1e-5||b<1e-5||!Number.isFinite(axis.lengthSq()))return false;
 const length=THREE.MathUtils.clamp(axis.length(),Math.abs(a-b)+.0001,(a+b)*.999);if(axis.lengthSq()<1e-10)axis.set(0,-1,0);else axis.normalize();
 const rotation=root.getWorldQuaternion(new THREE.Quaternion()),pole=new THREE.Vector3(side==='left'?.2:-.2,-.45,1).applyQuaternion(rotation);pole.addScaledVector(axis,-pole.dot(axis));
 if(pole.lengthSq()<1e-8){pole.set(1,0,0).applyQuaternion(rotation);pole.addScaledVector(axis,-pole.dot(axis));}pole.normalize();
 const along=(a*a+length*length-b*b)/(2*length),bend=start.clone().addScaledVector(axis,along).addScaledVector(pole,Math.sqrt(Math.max(0,a*a-along*along))),reachable=start.clone().addScaledVector(axis,length);
 const rotate=(bone,from,to)=>{if(from.lengthSq()<1e-10||to.lengthSq()<1e-10)return;const q=bone.getWorldQuaternion(new THREE.Quaternion());q.premultiply(new THREE.Quaternion().setFromUnitVectors(from.normalize(),to.normalize()));bone.quaternion.copy(bone.parent.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(q));bone.updateWorldMatrix(false,true);};
 rotate(upper,middle.clone().sub(start),bend.sub(start));lower.getWorldPosition(middle);end.getWorldPosition(tip);rotate(lower,tip.sub(middle),reachable.sub(middle));return true;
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
    if (!solveTexasSeatedLeg(root, bones, side, chair.localToWorld(target))) continue;
    foot.parent.getWorldQuaternion(rotation).invert();
    foot.quaternion.copy(rotation.multiply(chairRotation).multiply(sample.orientation)).normalize();
    foot.updateWorldMatrix(false, true);
  }
}

// Measurements in arena units against the weighted distal vertices, not
// just the end markers. The middle pad and index straddle the top chip.
// Keep Turi’s longer fingers separate from the shorter opponent rig.
const TURI_WAGER = {
  across: .012, inward: .0135, rise: .008, yaw: .466, roll: .205,
  oppose: .276, middle: .289, spread: -.36, liftThumb: .032
};
const OPPONENT_WAGER = {
  across: .014, inward: .016, rise: .004, yaw: .19, roll: .394,
  oppose: .445, middle: .64, spread: -.48, liftThumb: .146
};

const CHECK_TIMING = { contact: 170, repeat: 338, release: 365, follow: 395, duration: 580 };
const contactTiming = {
  CARDS: { ...TEXAS_CARDS_TIMING, follow: TEXAS_CARDS_TIMING.release + 48 },
  INSPECT: { ...TEXAS_INSPECT_TIMING, follow: TEXAS_INSPECT_TIMING.release + 56 },
  FOLD: TEXAS_FOLD_TIMING,
  CHIP: { contact: TEXAS_CHIP_TIMING.pickup, release: TEXAS_CHIP_TIMING.release,
    follow: TEXAS_CHIP_TIMING.release + 65, duration: TEXAS_CHIP_TIMING.rest },
  CHECK: CHECK_TIMING
};

// Each cue belongs to one pose. A new action or deal cancels pending
// sounds. After a slow frame skip stale impacts instead of replaying a burst.
export function queueTexasContactSound(seat, sound) {
  seat.contactSound = { action: seat.pokerAction, startedAt: seat.pokerActionAt, sound, firstPlayed: false };
}

export function advanceTexasContactSound(seat, now, play) {
  const cue = seat.contactSound;
  if (!cue) return;
  if (seat.pokerAction !== cue.action || seat.pokerActionAt !== cue.startedAt) {
    seat.contactSound = null;
    return;
  }
  const tap = cue.action === 'CHECK';
  const repeat = tap && now >= cue.startedAt + CHECK_TIMING.repeat;
  const at = cue.startedAt + (repeat ? CHECK_TIMING.repeat : contactTiming[cue.action].contact);
  if (now < at || (cue.firstPlayed && !repeat)) return;
  if (tap && !repeat) cue.firstPlayed = true;
  else seat.contactSound = null;
  if (now - at <= 100) play(cue.sound);
}

function checkTap(age) {
  const step = THREE.MathUtils.smoothstep;
  return step(age, 105, CHECK_TIMING.contact) * (1 - step(age, 188, 255)) +
    step(age, 268, CHECK_TIMING.repeat) * (1 - step(age, 352, 430));
}

export function texasCheckTouchPoint(seat, out = new THREE.Vector3()) {
  out.copy(seat.forward).multiplyScalar(TABLE_RADIUS - .62).addScaledVector(seat.right, -.225);
  out.y = seat.cardAnchor.y + .012;
  return out;
}

export function texasActionLean(seat, phase) {
  if (!phase) return 0;
  const action = seat.pokerAction;
  const { contact, follow, duration } = contactTiming[action];
  const age = phase * duration;
  const press = THREE.MathUtils.smoothstep(age,0,contact) * (1-THREE.MathUtils.smoothstep(age,follow,duration));
  const radius = Math.hypot(seat.group.position.x, seat.group.position.z);
  const lean = THREE.MathUtils.clamp(.41 + (radius - 3.31), .21, .58);
  // The owner's near edges move away as the cards stand up. Follow
  // with the chest, keeping both wrists within the measured arm span.
  // Chairs at the hexagon corners are farther from the rack. Close
  // that gap with the torso, preserving both forearm lengths.
  const extraReach = Math.max(0, lean - .41);
  const target = action === 'CHIP' ? .40 + .34 * texasWagerProgress(age) + extraReach :
    action === 'CHECK' ? .12 + extraReach : lean + (action === 'INSPECT' ? .115 * texasHoleCardLift(age, action) : 0);
  if (!seat.regrip || age >= contact) return target * press;
  const previous = lean + (seat.regrip.inspect ? .115 * texasReturnAngle(seat, age) : 0);
  return THREE.MathUtils.lerp(previous, target, THREE.MathUtils.smoothstep(age, seat.regrip.lower, contact));
}

export function texasActionPhase(seat, now, reduced) {
  const elapsed = now-seat.pokerActionAt;
  const duration = contactTiming[seat.pokerAction]?.duration;
  // Input can land just after the frame timestamp. Keep the raised pose
  // on that first frame instead of inserting a one-frame idle pose.
  if (!reduced && seat.regrip && elapsed <= 0 && duration) return Number.EPSILON;
  return !reduced && elapsed>0 && elapsed<duration ? elapsed/duration : 0;
}

// Target the upper surface near the owner's edge of each face-down card.
// Use its actual mesh coordinates, not hand-size assumptions or screen pixels.
export function texasFoldTouchPoint(seat, out = new THREE.Vector3(), index = 0) {
  out.copy(seat.cardAnchor).addScaledVector(seat.right, (index - .5) * CARD_W * 1.08);
  out.addScaledVector(seat.forward,CARD_H*.5-.025);
  out.y += .012;
  return out;
}

// Touch the side of the wager stack on the same clock as the chip meshes.
export function texasChipHandTouchPoint(seat, age, out = new THREE.Vector3()) {
  const grip = seat.wagerGrip;
  if (grip) {
    // Both vectors live in arena space. The chip factory updates them
    // before the skeleton pass. Do not chase a chip sliding to the pot.
    out.copy(age < TEXAS_CHIP_TIMING.release ? grip.point : grip.release);
    out.addScaledVector(seat.forward, grip.radius);
    out.y += grip.height * .85;
    return out;
  }
  const u = texasWagerProgress(age);
  texasChipReleasePoint(seat,out)
    .lerp(seat.chipAnchor, 1 - u)
    .addScaledVector(seat.forward, CARD_W * 0.15);
  const chipHeight = CARD_W * 0.04;
  out.y += (seat.wagerLift ?? 0) * (1 - u) + chipHeight * 1.65 + 4 * u * (1 - u) * chipHeight * 1.6;
  return out;
}

// Swivel the shoulder and elbow around the solved shoulder-to-wrist
// line. This keeps the wrist fixed while clearing the outer table rim
// in lower chairs, rather than pulling the fingers off the card.
function createElbowClearance(bones, side, calibratedPads) {
  const upper = bones.get(side + 'arm');
  const elbow = bones.get(side + 'forearm');
  const wrist = bones.get(side + 'hand');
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
  return (arena, chair, surfaceY, sleeveLift) => {
    upper.getWorldPosition(shoulder);
    elbow.getWorldPosition(localElbow);
    arena.worldToLocal(localElbow);
    // The elbow can be outside the rail while the sleeve crosses it.
    // Include the length of a forearm and the wider suit cuff.
    const reach = TABLE_RADIUS + .60 - Math.hypot(localElbow.x, localElbow.z);
    const rim = THREE.MathUtils.clamp(reach / .18, 0, 1);
    const lift = (surfaceY + (calibratedPads ? .19 : .25) + sleeveLift - localElbow.y) * rim;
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
    outer.set(side === 'right' ? -1 : 1,0,0).transformDirection(chair.matrixWorld);
    const direction = Math.abs(dz) > .006 ? Math.sign(heading) : (tangent.dot(outer)>=0 ? 1 : -1);
    swivel.setFromAxisAngle(axis,direction*Math.min(1.65,turn));
    upper.getWorldQuaternion(upperWorld).premultiply(swivel);
    upper.parent.getWorldQuaternion(parentWorld).invert();
    upper.quaternion.copy(parentWorld.multiply(upperWorld)).normalize();
  };
}

// The same index pad contacts a card, a chip stack or the felt. Evaluate
// the animated fingers before subtracting the wrist-to-tip offset. A bind
// pose offset would let the hand drift off the object as the fingers flex.
function createReferenceContactHand(root, bones, side, calibratedPads) {
  const wrist = bones.get(side + 'hand');
  const digit = name => bones.get(side + 'hand' + name);
  const tip = digit('index4'), index = digit('index1'), pinky = digit('pinky1');
  if (!wrist || !tip || !index || !pinky) return null;
  const sign = side === 'right' ? 1 : -1;
  const local = bone => wrist.worldToLocal(bone.getWorldPosition(new THREE.Vector3()));
  const finger = local(tip).normalize();
  const across = local(index).sub(local(pinky)).multiplyScalar(sign);
  across.addScaledVector(finger,-across.dot(finger)).normalize();
  const palmUp = finger.clone().cross(across).normalize();
  if (palmUp.lengthSq() < .99) return null;
  const authoredBasisInverse = new THREE.Quaternion()
    .setFromRotationMatrix(new THREE.Matrix4().makeBasis(across,palmUp,finger)).invert();
  const thumb = digit('thumb1'), thumbTip = digit('thumb4');
  const thumbAxis = new THREE.Vector3();
  if (thumb && thumbTip) {
    const toward = local(thumbTip).sub(local(thumb)).normalize();
    thumbAxis.crossVectors(toward,palmUp).normalize()
      .applyQuaternion(wrist.getWorldQuaternion(new THREE.Quaternion()))
      .applyQuaternion(thumb.getWorldQuaternion(new THREE.Quaternion()).invert());
  }
  const flex = createTableFingerBend(bones, side);
  const grip = {};
  // Slightly lower the index side of the hand; keep the other fingertips
  // above the cloth on a tap. Mirror the roll for the second hole card.
  const forward = new THREE.Vector3(0,-.13,1).normalize();
  const row = new THREE.Vector3(1,-.17 * sign,0);
  row.addScaledVector(forward,-row.dot(forward)).normalize();
  const facing = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(row,new THREE.Vector3().crossVectors(forward,row),forward)
  ).multiply(authoredBasisInverse);
  const restWorld = new THREE.Quaternion();
  const goalWorld = new THREE.Quaternion();
  const contactWorld = new THREE.Quaternion();
  const pitch = new THREE.Quaternion();
  const wager = root.userData.citizenContact ? {...TURI_WAGER,rise:.0048} : calibratedPads ? TURI_WAGER : OPPONENT_WAGER;
  // Turi's right sleeve hangs about .25 arena units below the elbow
  // during the forward push. Give its usual .19 clearance an extra .10.
  const wagerSleeveLift = calibratedPads && !root.userData.citizenContact && side === 'right' ? .10 : 0;
  const acrossTable = new THREE.Vector3(1, 0, 0);
  const alongTable = new THREE.Vector3(0, 0, 1);
  const parentWorld = new THREE.Quaternion();
  const scale = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const edge = new THREE.Vector3();
  const heldEdge = new THREE.Vector3();
  const worldTarget = new THREE.Vector3();
  const thumbPad = new THREE.Vector3(), thumbGoal = new THREE.Vector3();
  const correction = new THREE.Quaternion(), neutral = new THREE.Quaternion();
  const shoulder = bones.get(side + 'shoulder');
  const collarRest = shoulder?.quaternion.clone();
  const collar = new THREE.Quaternion(), up = new THREE.Vector3();
  const clearElbow = createElbowClearance(bones, side, calibratedPads);
  // The waiting hand settles behind the cards with a soft curl. The
  // fitted pose is retained between actions, without running IK at idle.
  const relaxed = { thumb: .12, index: .29, middle: calibratedPads ? .54 : .65,
    ring: calibratedPads ? .49 : .71, pinky: .88, spread: .24 };
  const thumbLift = root.userData.citizenContact ? .24 : calibratedPads ? .16 : .055;
  const restHeight = root.userData.citizenContact ? .03 : calibratedPads && side === 'right' ? .0085 : .012;
  const relaxHand = () => {
    flex(0, relaxed);
    if (thumb && thumbTip) thumb.rotateOnAxis(thumbAxis, thumbLift);
  };
  relaxHand();
  solveHumanoidLimb(root,bones,side,worldTarget.set(-sign*.29,.67,.66));
  restWorld.setFromAxisAngle(THREE.Object3D.DEFAULT_UP,sign*.32)
    .multiply(parentWorld.setFromAxisAngle(acrossTable, calibratedPads ? .19 : .155))
    .multiply(pitch.setFromAxisAngle(alongTable, calibratedPads ? 0 : sign * .22))
    .multiply(facing);
  wrist.quaternion.copy(wrist.parent.getWorldQuaternion(parentWorld).invert().multiply(restWorld)).normalize();

  function placeWrist(chair, seat, sleeveLift = 0) {
    wrist.getWorldScale(scale);
    wrist.worldToLocal(tip.getWorldPosition(offset)).multiply(scale).applyQuaternion(goalWorld);
    chair.localToWorld(worldTarget).sub(offset);
    solveHumanoidLimb(root,bones,side,worldTarget);
    clearElbow(seat.group.parent, chair, seat.cardAnchor.y, sleeveLift);
    wrist.parent.getWorldQuaternion(parentWorld).invert();
    wrist.quaternion.copy(parentWorld.multiply(goalWorld)).normalize();
  }
  const rest = new THREE.Vector3();
  return (chair, seat, action, age) => {
    if (shoulder) shoulder.quaternion.copy(collarRest);
    if (!chair) { relaxHand(); return; }
    // The far corner chairs need a shorter reach. A chair swap may
    // happen mid-gesture, before there has been an idle frame to fit.
    chair.worldToLocal(seat.group.parent.localToWorld(rest.copy(seat.cardAnchor)));
    const radius = Math.hypot(seat.group.position.x, seat.group.position.z);
    rest.set(side === 'right' ? -.225 : .285, rest.y + restHeight, Math.min(radius - 2.01, 1.31));
    if (!age) {
      relaxHand();
      worldTarget.copy(rest);
      chair.getWorldQuaternion(goalWorld).multiply(restWorld);
      placeWrist(chair,seat);
      return;
    }
    const cards = action === 'CARDS' || action === 'INSPECT';
    const fold = action === 'FOLD';
    const chip = action === 'CHIP';
    const check = action === 'CHECK';
    const timing = contactTiming[action];
    // Both cards are pushed, in the same order as their slide animations.
    const lag = fold && side === 'left' ? timing.separation : 0;
    const contact = timing.contact + lag, release = timing.release + lag;
    const follow = timing.follow + lag, duration = timing.duration;
    // Set both cards down, then uncurl directly into the next action.
    const support = !cards && !fold && side === 'left';
    const held = seat.regrip ? 1 - THREE.MathUtils.smoothstep(age, seat.regrip.lower, contact) : 0;
    const liftAngle = cards ? texasHoleCardLift(age, action) : texasReturnAngle(seat, age);
    const press = held ? 1 : THREE.MathUtils.smoothstep(age,0,contact) *
      (1-THREE.MathUtils.smoothstep(age,follow,duration));
    // Protract each clavicle before solving its arm. The head can
    // stay above the wrists even when a card is tilted a full 60°.
    if (shoulder && (support || !check || held)) {
      const from = .44 + (seat.regrip?.inspect ? .18 * liftAngle : 0);
      const target = support ? .11 : check ? 0 : chip ? .46 + .21 * texasWagerProgress(age) :
        action === 'INSPECT' ? .44 + .18 * liftAngle : .44;
      const reach = THREE.MathUtils.lerp(target, from, held);
      up.set(0, 1, 0).transformDirection(chair.matrixWorld);
      shoulder.parent.getWorldQuaternion(collar).invert();
      shoulder.quaternion.premultiply(pitch.setFromAxisAngle(up.applyQuaternion(collar), sign * reach * press));
    }
    const carry = support ? 0 : THREE.MathUtils.smoothstep(age,release,follow);
    const pinch = THREE.MathUtils.smoothstep(age,contact*.42,contact) *
      (1 - THREE.MathUtils.smoothstep(age,release,follow));
    const tap = check ? checkTap(age) : 0;
    const load = check ? tap : pinch;
    const stroke = fold ? THREE.MathUtils.smoothstep(age, contact, release) : chip ? texasWagerProgress(age) : 0;
    const push = chip && !support && seat.wagerGrip ? pinch * (1 - held) : 0;
    if (support) {
      // Plant two pads in the empty space between the cards and the
      // rail. Let the smaller fingers settle as the torso leans in.
      grip.thumb = .28 * press;
      grip.index = .62 * press;
      grip.middle = (calibratedPads ? .94 : 1.22) * press;
      grip.ring = (calibratedPads ? .64 : 1.15) * press;
      grip.pinky = (1.13 + .12 * load) * press;
      grip.spread = .45 * press;
    } else {
      grip.thumb = .42 * load;
      if (check) {
        // The middle finger lands just after the index on each knock.
        grip.index = .1 * press + .59 * tap;
        grip.middle = .14 * press + (calibratedPads ? .83 : 1.09) * checkTap(age - 8);
      } else {
        grip.index = .32 * press + (chip ? .62 : .38) * load + (fold ? .12 : -.10) * stroke * load;
        grip.middle = .14 * press + (chip ? 1.06 - .09 * stroke : .8 + .12 * stroke) * load + wager.middle * push;
      }
      grip.ring = .25 * press + (check ? .25 * checkTap(age - 13) : .24 * load) + .12 * push;
      grip.pinky = .32 * press + (check ? .15 * checkTap(age - 18) : .10 * load) + .14 * push;
      grip.spread = .42 * press - .35 * load + wager.spread * push;
    }
    if (held) {
      const next = 1 - held;
      grip.thumb = grip.thumb * next + .42 * held;
      grip.index = grip.index * next + .70 * held;
      grip.middle = grip.middle * next + .94 * held;
      grip.ring = grip.ring * next + .49 * held;
      grip.pinky = grip.pinky * next + .42 * held;
      grip.spread = grip.spread * next + .07 * held;
    }
    const relax = 1 - press;
    grip.thumb += relaxed.thumb * relax;
    grip.index += relaxed.index * relax;
    grip.middle += relaxed.middle * relax;
    grip.ring += relaxed.ring * relax;
    grip.pinky += relaxed.pinky * relax;
    grip.spread += relaxed.spread * relax;
    const cardPinch = (calibratedPads ? .62 : .92) * (cards ? pinch : held);
    grip.opposition = cardPinch + wager.oppose * push;
    flex(0, grip);
    if (thumb && thumbTip) {
      // Keep the thumb raised until the wrist clears the felt.
      const lift = cards || check ? press : pinch;
      const raise = cards ? .34 * (1 - pinch) : check && root.userData.citizenContact ? .38 : check || calibratedPads ? .24 :
        chip ? .46 + .07 * stroke : .74;
      const baseLift = thumbLift * relax + (support ? .28 * press : raise * lift);
      const citizenRelease = root.userData.citizenContact && chip && !support ? .12 * THREE.MathUtils.smoothstep(age,505,528) * (1-THREE.MathUtils.smoothstep(age,550,600)) : 0;
      thumb.rotateOnAxis(thumbAxis, THREE.MathUtils.lerp(baseLift * (1 - held), wager.liftThumb, push) + citizenRelease);
    }
    if (support) {
      edge.copy(seat.forward).multiplyScalar(1.96).addScaledVector(seat.right, .285);
      edge.y = seat.cardAnchor.y + (calibratedPads ? .009 : .004);
    } else if (cards) texasCardTouchPoint(seat, age, edge, side === 'right' ? 0 : 1, liftAngle);
    else if (chip) texasChipHandTouchPoint(seat, age, edge);
    else if (check) texasCheckTouchPoint(seat, edge);
    else texasFoldTouchPoint(seat, edge, side === 'right' ? 0 : 1);
    if (fold) {
      // Rest the pad against the top of the card as the wrist loads.
      // Turi's longer left fingertip clears it slightly earlier.
      edge.y += calibratedPads ? (side === 'left' ? .002 * (1 - stroke) : -.001) : -.004;
    }
    if (chip && !support && seat.wagerGrip) {
      edge.addScaledVector(seat.right, wager.across);
      edge.addScaledVector(seat.forward, -wager.inward);
      edge.y += wager.rise;
      if(root.userData.citizenContact) edge.y += .008 * THREE.MathUtils.smoothstep(age,510,535) * (1-THREE.MathUtils.smoothstep(age,555,600));
    }
    if (held) {
      texasCardTouchPoint(seat, age, heldEdge, side === 'right' ? 0 : 1, liftAngle);
      edge.lerp(heldEdge, held);
      // Clear the cards before crossing to the chip rack or tap point.
      edge.y += (fold ? .036 : .30) * held * (1 - held);
    }
    if (liftAngle) {
      // Signed padding normal to the card from the distal vertices of
      // Turi and the Chess rig. The left index is longer on Turi.
      let clearance = -.004 * THREE.MathUtils.smoothstep(liftAngle, 0, .34);
      if (calibratedPads) {
        const raised = THREE.MathUtils.smoothstep(liftAngle, .26, 1.05);
        clearance = side === 'right' ? .006 * raised : .008 * raised - .004 * THREE.MathUtils.smoothstep(liftAngle, 0, .1);
      }
      edge.addScaledVector(seat.forward, -clearance * Math.sin(liftAngle));
      edge.y += clearance * Math.cos(liftAngle);
    }
    seat.group.parent.localToWorld(edge);
    chair.worldToLocal(edge);
    if (check && !support) edge.y += (.082 * (1 - tap) - (calibratedPads ? .004 : .007) * tap) * (1 - held);
    else {
      edge.z += (chip ? .075 : cards ? -.035 : .20) * carry;
      edge.y += (cards ? .055 : .09) * carry;
    }
    chair.getWorldQuaternion(contactWorld);
    goalWorld.copy(contactWorld).multiply(restWorld);
    // The Chess thumb is shorter. Extend its wrist toward the near
    // edge to wrap the pad behind the card without stretching a joint.
    const angle = liftAngle ? (calibratedPads ? .38 : -1.2) * liftAngle : support ? 0 : check ? -.075 * (1 - tap) * (1 - held) :
      (fold ? .096 : -.065) * stroke * pinch;
    if (push) {
      // Roll toward the middle finger before solving the pad offset.
      // Releasing the stack unwinds the wrist on the same clock.
      contactWorld.multiply(pitch.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, wager.yaw * push));
      contactWorld.multiply(pitch.setFromAxisAngle(alongTable, wager.roll * push));
    }
    // Raise the wrist behind the planted fingertips. The suit cuff is
    // wider than Turi’s bare wrist. Keep the calibrated chip roll intact.
    const suitPitch = calibratedPads ? 0 : check ? .10 : chip ? .12 * (1 - push) : 0;
    const cuff = (support ? .19 : fold ? .16 : suitPitch) * (1 - held);
    if (angle || cuff) contactWorld.multiply(pitch.setFromAxisAngle(acrossTable, angle + cuff));
    goalWorld.slerp(contactWorld.multiply(facing),press);
    worldTarget.copy(rest).lerp(edge,press);
    worldTarget.y += (support ? .01 : check ? .025 : .085) * 4 * press * (1-press);
    // Follow the reach through handoff, then ease out on the return.
    // Leave a held card's pose intact until it finishes lowering.
    placeWrist(chair,seat,chip ? wagerSleeveLift * press * (1 - held) : 0);
    if (cardPinch && thumb && thumbTip) {
      // Seat-specific correction after IK. Bring the thumb under the
      // near edge once there is space and keep its pad off the felt.
      const arena = seat.group.parent;
      const angle = liftAngle;
      arena.worldToLocal(tip.getWorldPosition(thumbGoal));
      thumbGoal.addScaledVector(seat.forward, (calibratedPads ? .034 : .010) * Math.cos(angle) + .022 * Math.sin(angle))
        .addScaledVector(seat.right, sign * .012);
      thumbGoal.y = Math.max(seat.cardAnchor.y + (calibratedPads ? .038 : .018), thumbGoal.y - (calibratedPads ? .026 : .014));
      const underEdge = THREE.MathUtils.smoothstep(angle, .06, .25) *
        (1 - THREE.MathUtils.smoothstep(angle, .36, 1.04));
      if (calibratedPads) {
        // The distal thumb skin extends past the contact marker. Allow
        // room behind the card as it rises, fading out against the felt.
        const clearance = (side === 'right' ? .063 : .03) * THREE.MathUtils.smoothstep(angle, .08, .35)
          + (side === 'right' ? .012 : .008) * underEdge;
        thumbGoal.addScaledVector(seat.forward, clearance * Math.sin(angle));
        thumbGoal.y -= clearance * Math.cos(angle);
      }
      thumb.worldToLocal(arena.localToWorld(thumbGoal)).normalize();
      thumb.worldToLocal(thumbTip.getWorldPosition(thumbPad)).normalize();
      correction.setFromUnitVectors(thumbPad, thumbGoal);
      const limit = calibratedPads && side === 'right'
        ? .32 + .07 * THREE.MathUtils.smoothstep(angle, .08, .34) + .03 * underEdge : .32;
      correction.rotateTowards(neutral, Math.max(0, correction.angleTo(neutral) - limit));
      thumb.quaternion.multiply(correction.slerp(neutral, 1 - cardPinch));
    }
  };
}
// Refit the resting pads if the chair or cushion changes between hands.
export function applyTexasHandAction(root, bones, { referenceFold = false, calibratedPads = false } = {}) {

  const point = new THREE.Vector3();
  const chips = new THREE.Vector3();
  const wager = new THREE.Vector3();
  const card = new THREE.Vector3();
  const push = new THREE.Vector3();
  const arms = ['left','right'].map(side=>{
    const upper = bones.get(side+'arm'), lower = bones.get(side+'forearm');
    const wrist = bones.get(side+'hand');
    const contactHand = referenceFold ? createReferenceContactHand(root,bones,side,calibratedPads) : null;
    const origin = wrist.getWorldPosition(new THREE.Vector3());
    return {side, upper, lower, wrist, origin, contactHand, a:upper.quaternion.clone(), b:lower.quaternion.clone(), palm:wrist.quaternion.clone(),
      thumb:bones.get(side+'handthumb1'), thumbRest:bones.get(side+'handthumb1')?.quaternion.clone()};
  });
  let moving = false, foldingWrist = false;
  let fitted, height, radius;
  return (action,phase,chair,lift=0,seat)=>{
    const table = referenceFold && seat?.group?.parent && seat.cardAnchor;
    // Never capture an arm against a leaning torso. When a player first
    // appears during a wager, wait for the first still frame to cache it.
    if (table && !phase) {
      const level = table.y - seat.group.position.y - lift - (chair === seat.group ? 0 : chair.position.y);
      const depth = Math.hypot(seat.group.position.x, seat.group.position.z);
      if (fitted !== seat || height !== level || radius !== depth) {
        for (const arm of arms) {
          if (!arm.contactHand) continue;
          arm.contactHand(chair,seat);
          arm.a.copy(arm.upper.quaternion);
          arm.b.copy(arm.lower.quaternion);
          arm.palm.copy(arm.wrist.quaternion);
        }
        fitted = seat;
        height = level;
        radius = depth;
      }
    }
    if (!moving && !phase) return;
    moving = !!phase;
    const effort = Math.sin(phase*Math.PI)**2;
    for (const {side,upper,lower,wrist,origin,a,b,palm,contactHand,thumb,thumbRest} of arms) {
      upper.quaternion.copy(a);
      lower.quaternion.copy(b);
      if (contactHand) {
        wrist.quaternion.copy(palm);
        if (!phase) { contactHand(); continue; }
        if (table && seat.right && seat.forward && (action !== 'CHIP' || seat.chipAnchor)) {
          contactHand(chair,seat,action,phase * contactTiming[action].duration);
          continue;
        }
        contactHand();
      }
      if (side==='right' && foldingWrist) {
        wrist.quaternion.copy(palm);
        if (thumbRest) thumb.quaternion.copy(thumbRest);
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
