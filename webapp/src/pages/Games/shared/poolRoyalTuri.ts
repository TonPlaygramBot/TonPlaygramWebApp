import * as THREE from 'three';
import { turiGroundCadence } from '../../../games/tiranastreets-november/street-career/groundMotion.mjs';
import { MOTOR } from '../../../games/tiranastreets-november/street-career/playerCore.mjs';
import { CFG, type HumanRig } from './poolRoyalReferenceHuman.ts';
import type { PoolRoyalFeet, PoolRoyalMovement } from './poolRoyalHumanMovement.ts';

// Height of the original billiards reference GLB, before its scene scale.
// Both seats must use the same solver space even when their models differ.
export const BILLIARDS_REFERENCE_HEIGHT = 1.8733298803227571;

/** The supplied Turi has a head joint but no eye joints. Fit camera sockets
 * once from his authored head skin in joint space, so they follow the existing
 * stance/head animation without renaming any bone or changing the GLB. */
export function addTuriBilliardsEyeSockets(human: HumanRig) {
  const head = human.bones.head;
  if (!head || !human.model || human.model.getObjectByName('LeftEye')) return;
  human.modelRoot.updateMatrixWorld(true);
  const toHead = head.matrixWorld.clone().invert();
  const vertex = new THREE.Vector3();
  const headBones = new Set<THREE.Object3D>();
  head.traverse(bone => headBones.add(bone));
  const bounds = new THREE.Box3();
  human.model.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isSkinnedMesh) return;
    const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
    for (let i = 0; i < position.count; i++) {
      let weight = 0;
      for (let j = 0; j < 4; j++)
        if (headBones.has(mesh.skeleton.bones[skinIndex.getComponent(i, j)])) weight += skinWeight.getComponent(i, j);
      if (weight > 0.8) bounds.expandByPoint(
        mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld).applyMatrix4(toHead));
    }
  });
  if (bounds.isEmpty()) throw new Error('Turi head skin is missing; eye view cannot be fitted.');
  const size = bounds.getSize(new THREE.Vector3());
  const center = bounds.getCenter(new THREE.Vector3());
  for (const [name, side] of [['LeftEye', 1], ['RightEye', -1]] as const) {
    const socket = new THREE.Object3D();
    socket.name = name;
    socket.position.set(center.x + size.x * 0.17 * side,
      bounds.min.y + size.y * 0.63, bounds.max.z * 0.72);
    head.add(socket);
  }
  human.modelRoot.updateMatrixWorld(true);
}

/** Drive the same Walk tracks as Tirana 27, in the detached billiard solver's
 * units. The path owns horizontal translation. The right arm and fingers stay
 * entirely under the cue grip solver, even at full stride. */
export function createBilliardTuriWalk(human: HumanRig, feet: PoolRoyalFeet) {
  const clip = human.model?.animations.find(a => a.name === 'Walk');
  if (!clip || turiGroundCadence(1, clip.name, clip.duration) === undefined) return;
  const tracks = clip.tracks.flatMap(track => {
    const [name, channel] = track.name.split('.');
    if (channel !== 'quaternion' ||
        !/^mixamorig(Hips|Spine[12]?|Neck|Head|Left(Shoulder|Arm|ForeArm|Hand)|(Left|Right)(UpLeg|Leg|Foot|ToeBase))$/.test(name)) return [];
    const bone = human.model!.getObjectByName(name) as THREE.Bone | undefined;
    if (!bone?.isBone) return [];
    // Restore toes and shoulders too before the next procedural shot pose.
    if (!human.restQuats.has(bone)) human.restQuats.set(bone, bone.quaternion.clone());
    return [{ bone, sample: track.InterpolantFactoryMethodLinear() }];
  });
  if (!tracks.some(t => t.bone === human.bones.hips)) return;
  const support = feet.feet.flatMap(f => f.support);
  const units = CFG.humanScale * BILLIARDS_REFERENCE_HEIGHT / MOTOR.standing;
  const rotation = new THREE.Quaternion(), vertex = new THREE.Vector3();
  let time = 0, weight = 0;
  return {
    get time() { return time; },
    get weight() { return weight; },
    update(motion: PoolRoyalMovement, dt: number) {
      if (dt > 0) {
        // The authored clip walks forward. Leave a backward or lateral
        // adjustment to the planted feet already solved for this frame.
        const { velocity, yaw } = motion;
        const speed = Math.max(0, -velocity.x * Math.sin(yaw) - velocity.z * Math.cos(yaw)) / units;
        // Never march in place while the player pivots or waits for a shot.
        if (speed > 0) {
          const cadence = turiGroundCadence(speed, clip.name, clip.duration)!;
          time = (time + cadence * dt) % clip.duration;
        }
        const moving = THREE.MathUtils.smoothstep(speed, .08, .76) *
          (1 - THREE.MathUtils.smoothstep(human.poseT, 0, .18));
        weight = THREE.MathUtils.damp(weight, moving, moving > weight ? 16 : 24, dt);
      }
      if (human.poseT >= .18 || weight < .001) { weight = 0; return; }
      for (const { bone, sample } of tracks) {
        bone.quaternion.slerp(rotation.fromArray(sample.evaluate(time)).normalize(), weight).normalize();
      }
      // A single floor offset preserves the clip's stride and knee flexion.
      // The original foot IK takes over again as Turi comes to a stop.
      human.modelRoot.updateMatrixWorld(true);
      let floor = Infinity;
      for (const { mesh, vertex: index } of support) {
        mesh.getVertexPosition(index, vertex).applyMatrix4(mesh.matrixWorld);
        floor = Math.min(floor, vertex.y);
      }
      if (Number.isFinite(floor)) {
        human.modelRoot.position.y += (.001 * units - floor) * weight;
        human.modelRoot.updateMatrixWorld(true);
      }
      // One gentle grip swing per authored cycle, including the same phase
      // when leaving and returning to the playing rail.
      human.walkT = time / clip.duration * (Math.PI * 2 / 6.2);
    }
  };
}
