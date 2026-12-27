import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  humanoidBones,
  headBoneIndices,
  normalizePlayableHuman,
  solveHumanoidLimb
} from '../tiranastreets-november/street-career/humanoidRig.mjs';
import { solveHumanoidGrip, mapTuriHandAnatomy, calibrateHumanoidFist } from '../tiranastreets-november/street-career/humanoidHands.mjs';
import { prepareTuriWardrobe, selectedTuriOutfit } from '../tiranastreets-november/turiWardrobe.mjs';
import { DriverDynamics } from './driverPose.mjs';
import type { Racer } from './simulation.mjs';
import type { KartMotion } from './KartMotion';
import { DRIVER_HEIGHT } from './racingDimensions.mjs';

// Extra proximal flexion in radians around the wheel tangent. The upper
// fingers have longer knuckles than the lower two. Give the opposing thumb
// a second hinge so it clears the rim on its way towards the index finger.
const RIM_WRAP = [
  ['thumb1', -.59], ['thumb2', .24], ['index1', -.27],
  ['middle1', -.20], ['ring1', .18], ['pinky1', .39]
] as const;

// Build the cockpit cutout only on the first driver-view frame. Each vertex
// has the same head weight in every triangle, so classify it exactly once.
function driverViewGeometry(mesh: T.SkinnedMesh, full: T.BufferGeometry) {
  const weights = full.getAttribute('skinWeight'), joints = full.getAttribute('skinIndex');
  const head = headBoneIndices(mesh.skeleton);
  const hidden = new Uint8Array(weights.count);
  for (let i = 0; i < weights.count; i++) {
    let influence = 0;
    for (let j = 0; j < 4; j++) {
      if (head.has(joints.getComponent(i,j))) influence += weights.getComponent(i,j);
    }
    if (influence > .3) hidden[i] = 1;
  }
  const eyes = full.clone(), index = full.getIndex(), keep: number[] = [];
  const count = index?.count ?? weights.count;
  eyes.clearGroups();
  for (let i = 0; i < count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i+1) : i+1;
    const c = index ? index.getX(i+2) : i+2;
    if (hidden[a] || hidden[b] || hidden[c]) continue;
    const material = full.groups.find(g => i >= g.start && i < g.start + g.count)?.materialIndex ?? 0;
    const previous = eyes.groups.at(-1);
    if (previous?.materialIndex === material) previous.count += 3;
    else eyes.addGroup(keep.length,3,material);
    keep.push(a,b,c);
  }
  eyes.setIndex(keep);
  return eyes;
}

/** Turi's original skin follows the same steering/pedal contacts as the kart.
 * Each car owns its skeleton/material instances; the embedded atlas is shared. */
export class TuriKartDriver {
  readonly root = new T.Group();
  readonly bones: Map<string, T.Bone>;
  private body: T.Group;
  private rest = new Map<T.Bone, T.Quaternion>();
  private base = new T.Vector3();
  private hip = new T.Vector3();
  private authoredScale = 0;
  private wheel?: T.Object3D;
  private kneeAxis = new T.Vector3();
  private kneeBend = new T.Vector3();
  private kneePole = new T.Vector3();
  private thighFrame = new T.Quaternion();
  private scale = new T.Vector3();
  private masks: {
    mesh: T.SkinnedMesh;
    full: T.BufferGeometry;
    eyes?: T.BufferGeometry;
  }[] = [];
  private disposed = false;
  readonly movement = new DriverDynamics();
  private spine: { bone:T.Bone; frame:T.Quaternion; inverse:T.Quaternion; weight:number; neck:boolean }[]=[];
  private shoulders: {bone:T.Bone; sign:number; frame:T.Quaternion; inverse:T.Quaternion}[] = [];
  private rimPose = new Map<T.Bone,T.Quaternion>();
  private tangent = new T.Vector3();
  private hinge = new T.Vector3();
  private jointFrame = new T.Quaternion();
  private rotation = new T.Quaternion();
  private euler = new T.Euler();
  private point = new T.Vector3();
  private palmAxis = new T.Vector3();
  private normal = new T.Vector3();
  private eyeOffset = new T.Vector3();
  private pedal = new T.Vector3();
  private toeAxis = new T.Vector3();
  private footBasis = new T.Quaternion();
  constructor(source: T.Group, _color: string, raised = false) {
    const rival = source.userData.arenaDetail === true;
    this.root.name = rival ? 'Rival · ' + source.userData.playerCharacterId : 'Turi kart driver';
    this.root.position.y = raised ? 0.1 : 0;
    this.root.userData.characterId = rival ? source.userData.playerCharacterId : 'turi';
    this.body = normalizePlayableHuman(clone(source), DRIVER_HEIGHT);
    this.root.add(this.body);
    this.bones = mapTuriHandAnatomy(humanoidBones(this.body));
    calibrateHumanoidFist(this.bones, 'left');
    calibrateHumanoidFist(this.bones, 'right');
    this.root.updateMatrixWorld(true);
    const hip = this.root.worldToLocal(
      this.bones.get('hips')!.getWorldPosition(new T.Vector3())
    );
    this.hip.copy(hip);
    this.body.traverse((o) => {
      if (o instanceof T.Bone) this.rest.set(o, o.quaternion.clone());
      if (!(o instanceof T.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      o.material = Array.isArray(o.material)
        ? o.material.map((m) => m.clone())
        : o.material.clone();
      if (!(o instanceof T.SkinnedMesh)) return;
      o.frustumCulled = false;
      this.masks.push({mesh: o, full: o.geometry});
    });
    // Material.clone does not copy shader hooks. Install the selected outfit
    // on this instance after cloning so the garage and race match Revolución.
    if (!rival) prepareTuriWardrobe(this.body, selectedTuriOutfit());
    // Cache each authored parent frame once. Mixamo rolls differ across
    // vertebrae, so a local Euler angle cannot represent a common kart lean.
    for(const [key,weight,neck] of [
      ['spine',.46,false],['spine1',.33,false],['spine2',.21,false],
      ['neck',.48,true],['head',.52,true]
    ] as const){
      const bone=this.bones.get(key);
      if(!bone?.parent)continue;
      const frame=bone.parent.getWorldQuaternion(new T.Quaternion());
      this.spine.push({bone,frame,inverse:frame.clone().invert(),weight,neck});
    }
    for (const sign of [1,-1]) {
      const bone=this.bones.get(sign===1?'leftshoulder':'rightshoulder');
      if (!bone?.parent) continue;
      const frame=bone.parent.getWorldQuaternion(new T.Quaternion());
      this.shoulders.push({bone,sign,frame,inverse:frame.clone().invert()});
    }
    this.root.userData.releaseKartDriver = () => this.dispose();
  }
  /** Fit the adult driver after the kart has its final scale. The steering
   * boss extends above the stock short column to clear bent knees. */
  mount(body: T.Object3D, wheel?: T.Object3D) {
    if (this.root.parent === body && this.wheel === wheel) return;
    const firstMount = !this.root.parent;
    body.add(this.root);
    this.wheel = wheel;
    this.authoredScale = 0;
    if (wheel?.parent) {
      const extension = new T.Vector3(0, .14, -.05);
      const stem = new T.Mesh(new T.CylinderGeometry(.022, .03, extension.length(), 12),
        new T.MeshStandardMaterial({color:0x30373d,metalness:.55,roughness:.45}));
      stem.name = 'Raised steering column';
      stem.geometry.userData.kartOwned = true;
      stem.position.copy(wheel.position).addScaledVector(extension,.5);
      stem.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),extension.clone().normalize());
      wheel.parent.add(stem);
      wheel.position.add(extension);
    }
    // Only the garage and initial grid need the resting pose. A detail
    // upgrade reuses the live skeleton and the next frame's wheel transform.
    if (!firstMount) return;
    this.update(
      {
        steering: 0,
        acceleration: 0,
        yawRate: 0,
        speed: 0,
        throttle: 0,
        braking: false
      } as Racer,
      0,
      false,
      true
    );
  }
  // Rotate the solved thigh around the hip-to-ankle axis. The heels stay
  // planted, while knees track outside the column instead of folding inward.
  private openKnee(side: 'left' | 'right', sign: number) {
    const thigh = this.bones.get(side+'upleg')!;
    const knee = this.bones.get(side+'leg')!;
    const foot = this.bones.get(side+'foot')!;
    thigh.getWorldPosition(this.point);
    const axis = foot.getWorldPosition(this.kneeAxis).sub(this.point).normalize();
    const bend = knee.getWorldPosition(this.kneeBend).sub(this.point).projectOnPlane(axis);
    const pole = this.kneePole.set(sign*.58,1,0).transformDirection(this.root.matrixWorld).projectOnPlane(axis);
    if (bend.lengthSq()<1e-8 || pole.lengthSq()<1e-8) return;
    thigh.parent!.getWorldQuaternion(this.thighFrame).invert();
    this.rotation.setFromUnitVectors(bend.normalize().applyQuaternion(this.thighFrame),
      pole.normalize().applyQuaternion(this.thighFrame));
    thigh.quaternion.premultiply(this.rotation);
    thigh.updateWorldMatrix(false,true);
  }
  update(r: Racer, time: number, firstPerson: boolean, reduced = false, motion?: KartMotion, nearby=0) {
    // A two-metre kart is fitted from a larger authored GLB. Its seated adult
    // must retain the same stature as the on-foot player instead of inheriting
    // the chassis shrink. Control sockets still use the kart's authored space.
    const parentScale = this.root.parent?.getWorldScale(this.scale).y || 1;
    if (Math.abs(parentScale - this.authoredScale) > 1e-6) {
      this.authoredScale = parentScale;
      this.root.scale.setScalar(1 / parentScale);
      // The cushion top scales with the chassis, but the distance from
      // Turi's pelvis to the seat surface is measured in adult metres.
      const seatY = .44 * parentScale + (this.wheel ? .12 : .03);
      const seatZ = this.wheel ? Math.max(-.26 * parentScale, .65 * parentScale - .688) : -.08 * parentScale;
      this.base.set(-this.hip.x, seatY - this.hip.y, seatZ - this.hip.z);
    }
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    const pose=this.movement.sample(r,time,reduced,motion,nearby);
    // The pelvis stays planted. The neck counters the trunk so looking
    // through a corner does not roll the driver's horizon with the chassis.
    this.body.position.copy(this.base);
    for(const {bone,frame,inverse,weight,neck} of this.spine){
      const trunk = pose.torsoPitch + (this.wheel ? .085 : 0);
      const x=neck?pose.headPitch-trunk:trunk;
      const y=neck?pose.headYaw-pose.torsoYaw:pose.torsoYaw;
      const z=neck?pose.headRoll-pose.torsoRoll:pose.torsoRoll;
      this.euler.set(x*weight,y*weight,z*weight,'YXZ');
      this.rotation.setFromEuler(this.euler).premultiply(inverse).multiply(frame);
      bone.quaternion.premultiply(this.rotation);
    }
    // Drive the clavicles from the visible rack, even when the steering
    // input reverses mid-slide. Lead with the rising hand and take a bump
    // on both shoulders. Solve the wrists only after these rotations.
    if (this.wheel && !reduced) {
      const lift=Math.sin(this.wheel.rotation.z);
      for (const {bone,sign,frame,inverse} of this.shoulders) {
        const rise=sign*lift;
        const reach=.10+.15*rise+.19*pose.shoulderBrace;
        this.euler.set(0,-sign*reach,sign*(.20*rise+.13*pose.shoulderBrace),'YXZ');
        this.rotation.setFromEuler(this.euler).premultiply(inverse).multiply(frame);
        bone.quaternion.premultiply(this.rotation);
      }
    }
    this.root.updateWorldMatrix(true,true);
    const world=(p:number[])=>this.point.set(p[0],p[1],p[2])
      .multiplyScalar(this.authoredScale).applyMatrix4(this.root.matrixWorld);
    const wheel = this.wheel;
    wheel?.updateWorldMatrix(true,false);
    if (wheel) this.tangent.set(0,1,0).transformDirection(wheel.matrixWorld);
    this.palmAxis.set(0,0,1).transformDirection(wheel?.matrixWorld ?? this.root.matrixWorld);
    for (const [side, key] of [
      ['left', 'l'],
      ['right', 'r']
    ] as const) {
      const sign = side === 'left' ? 1 : -1;
      // Solve against the rotating mesh, including its hierarchy and scale.
      // The rim tube is centred at 17 cm. The measured mid-palm lies outside
      // the tube, with the knuckles ahead of it and fingers curling inward.
      const hand = wheel
        ? this.point.set(sign*(.17+.027/this.authoredScale),.036,-.016).applyMatrix4(wheel.matrixWorld)
        : world(pose.arms[key].hand);
      if (wheel) this.normal.set(-sign,0,0).transformDirection(wheel.matrixWorld);
      else this.normal.set(-sign*Math.cos(pose.wheelAngle),-sign*Math.sin(pose.wheelAngle),0)
        .transformDirection(this.root.matrixWorld);
      const held=solveHumanoidGrip(this.root,this.bones,side,hand,this.palmAxis,this.normal,.97);
      if (held && wheel) {
        for (const [digit,angle] of RIM_WRAP) {
          const joint=this.bones.get(side+'hand'+digit);
          if (!joint?.parent) continue;
          // The wrist always shares the rim frame. Cache these six local
          // angles per hand instead of walking the skeleton every frame.
          const wrapped=this.rimPose.get(joint);
          if (wrapped) {
            joint.quaternion.copy(wrapped);
            continue;
          }
          joint.parent.getWorldQuaternion(this.jointFrame).invert();
          this.hinge.copy(this.tangent).applyQuaternion(this.jointFrame);
          joint.quaternion.premultiply(this.rotation.setFromAxisAngle(this.hinge,angle*sign));
          this.rimPose.set(joint,joint.quaternion.clone());
        }
      }
      const ankle=world(pose.legs[key].ankle);
      if (wheel) {
        // The boot length stays constant as the kart is scaled. Rest the
        // heel behind the pad, leaving the toe room to pivot under load.
        ankle.add(this.toeAxis.set(0,0,-1).transformDirection(this.root.matrixWorld)
          .multiplyScalar(.123-.07*this.authoredScale));
      }
      solveHumanoidLimb(this.root,this.bones,side,ankle,true);
      this.openKnee(side, sign);
      // Ankle position alone leaves both shoes pointing outward when the
      // knees fold under a compact wheel. Aim the sole along the hinged pad.
      const foot=this.bones.get(side+'foot'),toe=this.bones.get(side+'toebase');
      if(foot?.parent&&toe){
        const tilt=pose.legs[key].pedal*.23;
        const rise=wheel ? .105 : .044;
        const forward=wheel ? -.008 : .067;
        this.pedal.set(sign*.176,.22+rise*Math.cos(tilt)-forward*Math.sin(tilt),
          .72+forward*Math.cos(tilt)+rise*Math.sin(tilt))
          .multiplyScalar(this.authoredScale).applyMatrix4(this.root.matrixWorld);
        foot.getWorldPosition(this.point);
        toe.getWorldPosition(this.toeAxis);
        foot.parent.getWorldQuaternion(this.footBasis).invert();
        this.toeAxis.sub(this.point).applyQuaternion(this.footBasis).normalize();
        this.pedal.sub(this.point).applyQuaternion(this.footBasis).normalize();
        foot.quaternion.premultiply(this.rotation.setFromUnitVectors(this.toeAxis,this.pedal));
        foot.updateWorldMatrix(false,true);
      }
    }
    for (const mask of this.masks) {
      mask.mesh.geometry = firstPerson
        ? (mask.eyes ??= driverViewGeometry(mask.mesh, mask.full))
        : mask.full;
    }
  }
  /** Actual adult eye position; unaffected by the chassis asset's fit scale. */
  eye(out: T.Vector3) {
    const head = this.bones.get('head')!;
    head.getWorldPosition(out);
    // The head joint is at the base of the skull. Offset in the driver's frame
    // so banking the kart does not move the eye away from the face.
    return out.add(this.eyeOffset.set(0, .105, .075).transformDirection(this.root.matrixWorld).multiplyScalar(Math.hypot(.105, .075)));
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    for (const { mesh, full, eyes } of this.masks) {
      mesh.geometry = full;
      eyes?.dispose();
      mesh.skeleton.dispose();
    }
    this.masks = [];
  }
}
