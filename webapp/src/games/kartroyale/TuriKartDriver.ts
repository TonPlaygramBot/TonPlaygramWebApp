import * as T from 'three';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  humanoidBones,
  headBoneIndices,
  normalizePlayableHuman,
  solveHumanoidLimb
} from '../tiranastreets/street-career/humanoidRig.mjs';
import { solveHumanoidGrip, curlHumanoidFingers } from '../tiranastreets/street-career/humanoidHands.mjs';
import { DriverDynamics } from './driverPose.mjs';
import type { Racer } from './simulation.mjs';
import type { KartMotion } from './KartMotion';
import { DRIVER_HEIGHT } from './racingDimensions.mjs';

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
  private authoredScale = 1;
  private scale = new T.Vector3();
  private masks: {
    mesh: T.SkinnedMesh;
    full: T.BufferGeometry;
    eyes?: T.BufferGeometry;
  }[] = [];
  private disposed = false;
  readonly movement = new DriverDynamics();
  private spine: { bone:T.Bone; frame:T.Quaternion; inverse:T.Quaternion; weight:number; neck:boolean }[]=[];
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
    this.root.name = 'Turi kart driver';
    this.root.position.y = raised ? 0.1 : 0;
    this.root.userData.characterId = 'turi';
    this.body = normalizePlayableHuman(clone(source), DRIVER_HEIGHT);
    this.root.add(this.body);
    this.bones = humanoidBones(this.body);
    this.root.updateMatrixWorld(true);
    const hip = this.root.worldToLocal(
      this.bones.get('hips')!.getWorldPosition(new T.Vector3())
    );
    this.hip.copy(hip);
    // Sit toward the cushion front so Turi's original leg lengths reach the pedals.
    this.body.position.set(-hip.x, 0.47 - hip.y, -0.08 - hip.z);
    this.base.copy(this.body.position);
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
    this.root.userData.releaseKartDriver = () => this.dispose();
    // The garage has no racer simulation yet; show the seated pose immediately.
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
  update(r: Racer, time: number, firstPerson: boolean, reduced = false, motion?: KartMotion, nearby=0) {
    // A two-metre kart is fitted from a larger authored GLB. Its seated adult
    // must retain the same stature as the on-foot player instead of inheriting
    // the chassis shrink. Control sockets still use the kart's authored space.
    const parentScale = this.root.parent?.getWorldScale(this.scale).y || 1;
    if (Math.abs(parentScale - this.authoredScale) > 1e-6) {
      this.authoredScale = parentScale;
      this.root.scale.setScalar(1 / parentScale);
      this.base.set(-this.hip.x, 0.47 * parentScale - this.hip.y,
        -0.08 * parentScale - this.hip.z);
    }
    for (const [bone, q] of this.rest) bone.quaternion.copy(q);
    const pose=this.movement.sample(r,time,reduced,motion,nearby);
    // The pelvis stays planted. The neck counters the trunk so looking
    // through a corner does not roll the driver's horizon with the chassis.
    this.body.position.copy(this.base);
    for(const {bone,frame,inverse,weight,neck} of this.spine){
      const x=neck?pose.headPitch-pose.torsoPitch:pose.torsoPitch;
      const y=neck?pose.headYaw-pose.torsoYaw:pose.torsoYaw;
      const z=neck?pose.headRoll-pose.torsoRoll:pose.torsoRoll;
      this.euler.set(x*weight,y*weight,z*weight,'YXZ');
      this.rotation.setFromEuler(this.euler).premultiply(inverse).multiply(frame);
      bone.quaternion.premultiply(this.rotation);
    }
    this.root.updateWorldMatrix(true,true);
    const world=(p:number[])=>this.point.set(p[0],p[1],p[2])
      .multiplyScalar(this.authoredScale).applyMatrix4(this.root.matrixWorld);
    this.palmAxis.set(0,0,1).transformDirection(this.root.matrixWorld);
    for (const [side, key] of [
      ['left', 'l'],
      ['right', 'r']
    ] as const) {
      const sign = side === 'left' ? 1 : -1;
      // Both index fingers sit above the little fingers on the vertical
      // rim. The metacarpals reach forward and curl inward on opposite sides.
      // Using the tangent as the finger axis makes one palm face the camera.
      this.normal.set(Math.cos(pose.wheelAngle),Math.sin(pose.wheelAngle),0)
        .transformDirection(this.root.matrixWorld);
      solveHumanoidGrip(
        this.root,
        this.bones,
        side,
        world(pose.arms[key].hand),
        this.palmAxis,
        this.normal,
        sign<0 ? 1 : 0
      );
      if(sign>0)curlHumanoidFingers(this.root,this.bones,side,this.normal.negate(),1);
      solveHumanoidLimb(
        this.root,
        this.bones,
        side,
        world(pose.legs[key].ankle),
        true
      );
      // Ankle position alone leaves both shoes pointing outward when the
      // knees fold under a compact wheel. Aim the sole along the hinged pad.
      const foot=this.bones.get(side+'foot'),toe=this.bones.get(side+'toebase');
      if(foot?.parent&&toe){
        const tilt=pose.legs[key].pedal*.23;
        this.pedal.set(sign*.176,.22+.044*Math.cos(tilt)-.067*Math.sin(tilt),
          .72+.067*Math.cos(tilt)+.044*Math.sin(tilt))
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
