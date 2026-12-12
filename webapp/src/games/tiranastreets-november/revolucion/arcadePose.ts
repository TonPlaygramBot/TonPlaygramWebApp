import * as THREE from 'three';
import { humanoidBones, solveHumanoidLimb } from '../street-career/humanoidRig.mjs';
import { arcadeGrip, fallPose, posing } from './arcadeGrip.mjs';

type Action = { kind: string, age: number, wind: number, active: number, follow: number, recovery: number, charge?: number };
export type ArcadePose = {
  selected?: string | null, action?: Action | null, guard?: number, panelDown?: boolean, reach?: number,
  stun?: number, fall?: number, reaction?: number, dx?: number, dz?: number
};
type State = ArcadePose | undefined | null;
const { smoothstep, lerp } = THREE.MathUtils;
const sides = ['left','right'] as const;

// The mixers keep running underneath this layer. Restore every changed
// channel even if the next mixer tick has zero duration or no matching track.
export function createArcadePose(
  group: THREE.Group, model: THREE.Object3D, rig: 'turi'|'police'|'marcher',
  shield?: THREE.Group, curled?: Map<THREE.Bone,THREE.Quaternion>
) {
  const bones: Map<string,THREE.Bone> = humanoidBones(model);
  if (rig === 'police') {
    for (const side of sides) {
      const suffix = side === 'left' ? 'L' : 'R';
      for (const [key, name] of Object.entries({
        arm:'upperarm01', forearm:'lowerarm01', hand:'wrist',
        upleg:'upperleg01', leg:'lowerleg01', foot:'foot'
      })) bones.set(side + key, model.getObjectByName(name + suffix) as THREE.Bone);
    }
  }
  const base = bones.get(rig === 'police' ? 'root' : rig === 'marcher' ? 'body' : 'hips')!;
  const back = bones.get(rig === 'police' ? 'spine2' : rig === 'marcher' ? 'abdomen' : 'spine1')!;
  const chest = bones.get(rig === 'police' ? 'spine' : rig === 'marcher' ? 'chest' : 'spine2')!;
  const head = bones.get('head')!;
  const joints = [base,back,chest,head];
  const limbs = sides.map(side => {
    const foot = bones.get(side+'foot')!;
    // The marcher's shoes are independent IK controls. Give the solver a
    // point on the shin that follows the knee, preserving the planted shoe.
    const shin = bones.get(side+'leg')!;
    const ankle = rig === 'marcher' ? new THREE.Bone() : null;
    if (ankle) {
      ankle.name = side+'AnkleTarget';
      shin.add(ankle);
      bones.set(side+'foot',ankle);
    }
    const hand = bones.get(side+'hand')!;
    const upper = bones.get(side+'arm')!, lower = bones.get(side+'forearm')!;
    joints.push(upper,lower,hand,foot,bones.get(side+'upleg')!,bones.get(side+'leg')!);
    const fingers: {bone:THREE.Bone, open:THREE.Quaternion, curl?:THREE.Quaternion}[] = [];
    hand.traverse(part => {
      if (part === hand || !(part instanceof THREE.Bone)) return;
      fingers.push({bone:part,open:part.quaternion.clone(),curl:curled?.get(part)});
      joints.push(part);
    });
    // Measure each skin's own wrist-to-knuckle direction before animation.
    const knuckle = bones.get(side+'handmiddle1') ?? bones.get(side+'handmiddle2') ??
      hand.getObjectByName('finger3-1'+(side === 'left'?'L':'R'));
    const axis = new THREE.Vector3(0,1,0);
    if (knuckle) hand.worldToLocal(knuckle.getWorldPosition(axis)).normalize();
    return {
      side,sign:side === 'left' ? -1 : 1,foot,hand,upper,lower,axis,fingers,ankle,shin,
      anchor:new THREE.Vector3(), shoe:new THREE.Quaternion(),
      a:upper.quaternion.clone(), b:lower.quaternion.clone(), c:hand.quaternion.clone()
    };
  });
  const tracks = joints.map(bone => ({bone, rotation:bone.quaternion.clone()}));
  const origin = new THREE.Vector3(), panel = new THREE.Vector3();
  const oldPanel = new THREE.Quaternion(), orientation = new THREE.Quaternion();
  const turn = new THREE.Quaternion(), inverse = new THREE.Quaternion(), goal = new THREE.Quaternion();
  const point = new THREE.Vector3(), axis = new THREE.Vector3(), aim = new THREE.Vector3();
  const angles = new THREE.Euler();
  let applied = false;
  function restore() {
    if (!applied) return;
    for (const {ankle} of limbs) ankle?.position.set(0,0,0);
    for (const track of tracks) track.bone.quaternion.copy(track.rotation);
    base.position.copy(origin);
    if (shield) {
      shield.position.copy(panel);
      shield.quaternion.copy(oldPanel);
    }
    applied = false;
  }

  // Express the extra rotation in the character frame. The police rig and
  // Turi's skin have differently oriented spines and different scene scales.
  function tilt(bone: THREE.Bone, x: number, y: number, z: number) {
    turn.setFromEuler(angles.set(x,y,z,'YXZ'));
    inverse.copy(orientation).invert();
    turn.premultiply(orientation).multiply(inverse);
    bone.getWorldQuaternion(goal).premultiply(turn);
    bone.quaternion.copy(bone.parent!.getWorldQuaternion(inverse).invert().multiply(goal));
  }

  function arcade(state: State, calm: boolean) {
    restore();
    if (!state || !posing(state)) return;
    applied = true;
    for (const track of tracks) track.rotation.copy(track.bone.quaternion);
    origin.copy(base.position);
    if (shield) {
      panel.copy(shield.position);
      oldPanel.copy(shield.quaternion);
    }
    const action = state.action;
    const kind = action?.kind ?? state.selected;
    const pad = kind === 'pad', ink = kind === 'ink';
    const guard = state.guard ?? 0, reach = state.reach ?? 0;
    const fall = fallPose(state.fall);
    const recovering = 1-smoothstep(state.fall ?? 0,.4,.85);
    const react = Math.max(Math.sin(Math.PI*smoothstep(state.reaction ?? 0,0,.4)),
      .48*Math.sin(Math.PI*smoothstep(state.stun ?? 0,0,.35)));
    const motion = calm ? 0 : 1;
    const yaw = group.rotation.y;
    const x = (state.dx ?? 0)*Math.cos(yaw) - (state.dz ?? 0)*Math.sin(yaw);
    const z = (state.dz ?? 0)*Math.cos(yaw) + (state.dx ?? 0)*Math.sin(yaw);
    const wind = action ? smoothstep(action.age,0,action.wind) : 0;
    const active = action ? smoothstep(action.age-action.wind,0,action.active) : 0;
    const release = action ? smoothstep(action.age-action.wind-action.active,0,action.follow) : 0;
    // NPCs enter directly from their walk cycle. Ease their hands in as
    // the windup starts; an equipped player already holds the prop.
    const carry = action && !state.selected ?
      smoothstep(action.age,0,.44*action.wind) *
      (1-smoothstep(action.age-action.wind-action.active-action.follow,0,action.recovery)) : kind ? 1 : 0;
    const swing = Math.sin(Math.PI*wind) - .82*Math.sin(Math.PI*(active+release)*.5);
    const recoil = motion * (react*.30 + fall*.38);
    const drop = motion * (.64*fall + .065*guard + .035*react + .045*Math.sin(Math.PI*wind));
    group.getWorldQuaternion(orientation);
    if (drop) {
      for (const {foot,anchor,shoe,ankle,shin} of limbs) {
        if (ankle) shin.worldToLocal(foot.getWorldPosition(ankle.position));
        group.worldToLocal(foot.getWorldPosition(anchor));
        foot.getWorldQuaternion(shoe);
      }
      group.worldToLocal(base.getWorldPosition(point));
      point.y -= drop;
      point.z += .12*fall;
      base.position.copy(base.parent!.worldToLocal(group.localToWorld(point)));
      for (const {foot,side,sign,anchor,shoe,ankle} of limbs) {
        if (!ankle) {
          anchor.x += .075*fall*sign;
          anchor.z = lerp(anchor.z,sign < 0 ? -.40 : .25,fall);
        }
        solveHumanoidLimb(model,bones,side,group.localToWorld(anchor),true);
        if (!ankle) foot.quaternion.copy(foot.parent!.getWorldQuaternion(inverse).invert().multiply(shoe));
      }
    }
    const lean = motion*(.13*guard + .11*reach + .20*active*(1-release) + fall*(.28+.37*recovering));
    tilt(back, z*recoil-lean, motion*swing*(pad ? .41 : .22), -x*recoil);
    tilt(chest,.025*guard, motion*(swing*.14+.08*reach),-.055*wind*(1-release)*motion);
    tilt(head,lean*.4-z*recoil*.35, -.11*swing*motion, .15*x*recoil);

    const grip = arcadeGrip(state);
    if (shield) {
      const free = Math.max(carry,reach,state.panelDown ? 1 : 0)*(1-guard);
      shield.position.x -= .43*free;
      shield.position.y += .10*guard - .24*free - .22*fall*motion;
      shield.rotation.y += .92*free;
      shield.rotation.x -= .32*fall*motion;
    }
    for (const arm of limbs) {
      const {side,sign,upper,lower,hand,a,b,c} = arm;
      const support = sign < 0;
      const hold = support && !ink ? 0 : carry;
      const panelHand = shield && !hold && (!reach || support);
      const weight = panelHand ? 1 : Math.max(hold,guard,reach,react,fall,
        support ? .68*wind*(1-release) : 0);
      if (!weight) continue;
      a.copy(upper.quaternion);
      b.copy(lower.quaternion);
      c.copy(hand.quaternion);
      if (panelHand && shield) {
        shield.localToWorld(point.set(sign*.18,.16,.209));
      } else {
        // Cup the bubble with both palms. Leave room for the expanding glow
        // at full charge. The foam balls instead sit above one open hand.
        const radius = .145 + .03*(action?.charge ?? 0);
        if (hold) point.set(grip.right + (ink ? sign*radius : .021),
          grip.height - (pad ? .024 : ink ? .052 : .13),
          -Math.min(.59,grip.forward - (pad ? .122 : .062)));
        else point.set(sign*.34,1.16+.14*wind,-.19+.08*swing);
        if (reach) point.lerp(aim.set(sign*.24,1.32,-(support ? .48 : .63)),reach);
        if (guard) point.lerp(aim.set(sign*.21,1.46,-.31),guard);
        if (react) point.lerp(aim.set(sign*.39,1.34,-.23),react);
        if (fall) point.lerp(aim.set(sign*.37,calm ? 1.35 : .27,-.25),fall);
        group.localToWorld(point);
      }
      solveHumanoidLimb(model,bones,side,point);
      upper.quaternion.slerp(a,1-weight);
      lower.quaternion.slerp(b,1-weight);
      hand.getWorldQuaternion(goal);
      axis.copy(arm.axis).applyQuaternion(goal);
      aim.set(ink ? -sign*.76 : -.1*sign, panelHand || guard || reach || pad ? .92 : .34, -.67);
      aim.normalize().applyQuaternion(orientation);
      goal.premultiply(turn.setFromUnitVectors(axis,aim));
      hand.quaternion.copy(hand.parent!.getWorldQuaternion(inverse).invert().multiply(goal)).slerp(c,1-weight);
      if (!panelHand) for (const finger of arm.fingers) {
        const closing = finger.curl && hold && !reach && !guard;
        finger.bone.quaternion.slerp(closing ? finger.curl! : finger.open,weight*(closing ? (pad ? .26 : .54) : .85));
      }
    }
  }
  return {restore, arcade};
}
