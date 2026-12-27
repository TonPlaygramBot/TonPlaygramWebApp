// Serve, forehand and backhand timing/poses restored from LegacyGame.tsx.
// The original torso, wrist and two-arm IK curves now use the metre-based table.
import * as THREE from 'three';
import { footTransfer, weightTransfer } from '../shared/racketReach';
import { calibrateHandRig, type HandBoneRig, type HandProfile } from '../chess/anatomicalHand';
import { bindRacketGrip } from '../shared/racketGrip';
import { PADDLE_GRIP, RUBBER_FACE } from '../shared/racketEquipment';
import {
  clamp,
  side,
  TABLE_HEIGHT,
  BALL_RADIUS,
  type MatchState,
  type Seat
} from './engine';
const CFG = { tableY: TABLE_HEIGHT };
const clamp01 = (v: number) => clamp(v, 0, 1);
const lerp = THREE.MathUtils.lerp;
const easeOutCubic = (v: number) => 1 - Math.pow(1 - clamp01(v), 3);
const getWorldPos = (o: THREE.Object3D) =>
  o.getWorldPosition(new THREE.Vector3());
type PosePlayer = {
  pos: THREE.Vector3;
  yaw: number;
  side: Seat;
  action: string;
  swingT: number;
};
type PoseBall = {
  pos: THREE.Vector3;
  lastHitBy: Seat | null;
  phase: { kind: string; server: Seat };
};
function baseVectors(player: PosePlayer) {
  const forward = new THREE.Vector3(
    Math.sin(player.yaw),
    0,
    Math.cos(player.yaw)
  );
  return { forward, right: new THREE.Vector3(-forward.z, 0, forward.x) };
}
function servePalmPosition(player: PosePlayer) {
  const { forward, right } = baseVectors(player);
  return player.pos
    .clone()
    .addScaledVector(right, -0.18)
    .addScaledVector(forward, 0.18)
    .setY(TABLE_HEIGHT + 0.28);
}
function serveContactPosition(player: PosePlayer) {
  const { forward, right } = baseVectors(player);
  return player.pos
    .clone()
    .addScaledVector(right, 0.08)
    .addScaledVector(forward, 0.27)
    .setY(TABLE_HEIGHT + 0.31);
}
type BonePack = {
  spine?: THREE.Bone;
  chest?: THREE.Bone;
  neck?: THREE.Bone;
  rightShoulder?: THREE.Bone;
  rightUpperArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  rightHand?: THREE.Bone;
  leftShoulder?: THREE.Bone;
  leftUpperArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  leftHand?: THREE.Bone;
};

type BoneRest = { bone: THREE.Bone; q: THREE.Quaternion };

type ArmChain = {
  shoulder?: THREE.Bone;
  upper: THREE.Bone;
  fore: THREE.Bone;
  hand: THREE.Bone;
  upperLen: number;
  foreLen: number;
};

type StrokePose = {
  rightShoulder: THREE.Vector3;
  rightElbow: THREE.Vector3;
  rightHand: THREE.Vector3;
  leftShoulder: THREE.Vector3;
  leftElbow: THREE.Vector3;
  leftHand: THREE.Vector3;
  paddleGrip: THREE.Vector3;
  paddleCenter: THREE.Vector3;
  faceNormal: THREE.Vector3;
  torsoYaw: number;
  torsoLean: number;
  shoulderLift: number;
  wristPronation: number;
  crouch: number;
};

function findFirstBone(root: THREE.Object3D, tests: string[]) {
  const candidates: { bone: THREE.Bone; name: string }[] = [];
  root.traverse((o) => {
    const b = o as THREE.Bone;
    if (!b.isBone) return;
    candidates.push({
      bone: b,
      name: b.name.toLowerCase().replace(/[_.\-\s]/g, '')
    });
  });
  // Match whole names or namespaced suffixes. "rarm" occurs inside both
  // "upperarm_l" and "upperarm_r" and must never select the opposite arm.
  for (const name of tests) {
    const match = candidates.find(
      (c) => c.name === name || c.name.endsWith(name)
    );
    if (match) return match.bone;
  }
  return undefined;
}

export function findHumanBones(model: THREE.Object3D): BonePack {
  return {
    spine: findFirstBone(model, ['spine', 'spine01', 'spine1']),
    chest: findFirstBone(model, [
      'chest',
      'spine2',
      'spine02',
      'spine03',
      'upperchest'
    ]),
    neck: findFirstBone(model, ['neck', 'neck01', 'neck1']),
    rightShoulder: findFirstBone(model, [
      'rightshoulder',
      'rshoulder',
      'clavicler'
    ]),
    rightUpperArm: findFirstBone(model, [
      'rightarm',
      'rightupperarm',
      'rarm',
      'rupperarm',
      'upperarmr'
    ]),
    rightForeArm: findFirstBone(model, [
      'rightforearm',
      'rightlowerarm',
      'rforearm',
      'rlowerarm',
      'lowerarmr'
    ]),
    rightHand: findFirstBone(model, ['righthand', 'rhand', 'handr']),
    leftShoulder: findFirstBone(model, [
      'leftshoulder',
      'lshoulder',
      'claviclel'
    ]),
    leftUpperArm: findFirstBone(model, [
      'leftarm',
      'leftupperarm',
      'larm',
      'lupperarm',
      'upperarml'
    ]),
    leftForeArm: findFirstBone(model, [
      'leftforearm',
      'leftlowerarm',
      'lforearm',
      'llowerarm',
      'lowerarml'
    ]),
    leftHand: findFirstBone(model, ['lefthand', 'lhand', 'handl'])
  };
}

export function captureRestPose(bones: BonePack) {
  const out: BoneRest[] = [];
  Object.values(bones).forEach((bone) => {
    if (bone && !out.some((r) => r.bone === bone))
      out.push({ bone, q: bone.quaternion.clone() });
  });
  return out;
}

export function makeArmChain(
  shoulder: THREE.Bone | undefined,
  upper: THREE.Bone | undefined,
  fore: THREE.Bone | undefined,
  hand: THREE.Bone | undefined
): ArmChain | undefined {
  if (!upper || !fore || !hand) return undefined;
  upper.updateMatrixWorld(true);
  fore.updateMatrixWorld(true);
  hand.updateMatrixWorld(true);
  const a = getWorldPos(upper);
  const b = getWorldPos(fore);
  const c = getWorldPos(hand);
  return {
    shoulder,
    upper,
    fore,
    hand,
    upperLen: Math.max(0.05, a.distanceTo(b)),
    foreLen: Math.max(0.05, b.distanceTo(c))
  };
}

function setBoneWorldQuaternion(bone: THREE.Bone, worldQ: THREE.Quaternion) {
  const parentWorldQ = new THREE.Quaternion();
  if (bone.parent) bone.parent.getWorldQuaternion(parentWorldQ);
  bone.quaternion.copy(parentWorldQ.invert().multiply(worldQ));
}

function rotateBoneSoChildPointsTo(
  bone: THREE.Bone,
  child: THREE.Object3D,
  targetDirWorld: THREE.Vector3
) {
  bone.updateMatrixWorld(true);
  child.updateMatrixWorld(true);
  const bonePos = getWorldPos(bone);
  const childPos = getWorldPos(child);
  const currentDir = childPos.sub(bonePos).normalize();
  const desiredDir = targetDirWorld.clone().normalize();
  if (currentDir.lengthSq() < 1e-8 || desiredDir.lengthSq() < 1e-8) return;
  const delta = new THREE.Quaternion().setFromUnitVectors(
    currentDir,
    desiredDir
  );
  const currentWorldQ = bone.getWorldQuaternion(new THREE.Quaternion());
  setBoneWorldQuaternion(bone, delta.multiply(currentWorldQ));
}

function solveTwoBoneArm(
  chain: ArmChain | undefined,
  elbowHint: THREE.Vector3,
  handTarget: THREE.Vector3
) {
  if (!chain) return false;
  const { upper, fore, hand, upperLen, foreLen } = chain;
  upper.updateMatrixWorld(true);
  fore.updateMatrixWorld(true);
  hand.updateMatrixWorld(true);

  const rootPos = getWorldPos(upper);
  const toTarget = handTarget.clone().sub(rootPos);
  const distRaw = Math.max(0.0001, toTarget.length());
  const dist = clamp(
    distRaw,
    Math.abs(upperLen - foreLen) + 0.001,
    upperLen + foreLen - 0.008
  );
  const dir = toTarget.normalize();
  const reachable = rootPos.clone().addScaledVector(dir, dist);

  const hintDir = elbowHint.clone().sub(rootPos);
  let normal = new THREE.Vector3().crossVectors(dir, hintDir).normalize();
  if (normal.lengthSq() < 1e-8) {
    normal = new THREE.Vector3(0, 1, 0).cross(dir);
    if (normal.lengthSq() < 1e-8) normal = new THREE.Vector3(1, 0, 0);
    normal.normalize();
  }
  const bendAxis = new THREE.Vector3().crossVectors(normal, dir).normalize();
  const a =
    (upperLen * upperLen - foreLen * foreLen + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, upperLen * upperLen - a * a));
  const mid = rootPos.clone().addScaledVector(dir, a);
  const elbowA = mid.clone().addScaledVector(bendAxis, h);
  const elbowB = mid.clone().addScaledVector(bendAxis, -h);
  const elbow =
    elbowA.distanceToSquared(elbowHint) < elbowB.distanceToSquared(elbowHint)
      ? elbowA
      : elbowB;

  // Keep each model's anatomical shoulder position. The legacy hand paths are
  // in metres; forcing its clavicle onto a synthetic shoulder distorts the mesh.
  upper.updateMatrixWorld(true);
  rotateBoneSoChildPointsTo(
    upper,
    fore,
    elbow.clone().sub(getWorldPos(upper)).normalize()
  );
  fore.updateMatrixWorld(true);
  rotateBoneSoChildPointsTo(
    fore,
    hand,
    reachable.clone().sub(getWorldPos(fore)).normalize()
  );
  hand.updateMatrixWorld(true);
  return true;
}

function addLocalRotation(
  bone: THREE.Bone | undefined,
  x: number,
  y: number,
  z: number
) {
  if (!bone) return;
  bone.quaternion.multiply(
    new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'XYZ'))
  );
}

function tableTennisPose(player: PosePlayer, ball: PoseBall): StrokePose {
  const { forward, right } = baseVectors(player);
  const tRaw = player.swingT > 0 ? clamp01(player.swingT) : 0;
  const action = player.action;
  const base = player.pos.clone();

  const crouch = action === 'ready' ? 0.1 : 0.06;
  const shoulderY = 1.34 - crouch;
  const rightShoulder = base
    .clone()
    .addScaledVector(right, 0.26)
    .addScaledVector(forward, -0.005)
    .setY(shoulderY);
  const leftShoulder = base
    .clone()
    .addScaledVector(right, -0.26)
    .addScaledVector(forward, -0.005)
    .setY(shoulderY);

  let rightElbow = rightShoulder
    .clone()
    .addScaledVector(right, 0.17)
    .addScaledVector(forward, 0.08)
    .setY(CFG.tableY + 0.38);
  let rightHand = rightShoulder
    .clone()
    .addScaledVector(right, -0.03)
    .addScaledVector(forward, 0.34)
    .setY(CFG.tableY + 0.38);
  let leftElbow = leftShoulder
    .clone()
    .addScaledVector(right, -0.18)
    .addScaledVector(forward, 0.07)
    .setY(CFG.tableY + 0.38);
  let leftHand = leftShoulder
    .clone()
    .addScaledVector(right, 0.05)
    .addScaledVector(forward, 0.3)
    .setY(CFG.tableY + 0.38);
  let paddleCenter = rightHand
    .clone()
    .addScaledVector(forward, 0.045)
    .setY(rightHand.y + 0.12);
  let faceNormal = forward
    .clone()
    .multiplyScalar(-1)
    .add(new THREE.Vector3(0, 0.08, 0))
    .normalize();
  let torsoYaw = 0;
  let torsoLean = 0.1;
  let shoulderLift = 0;
  let wristPronation = 0;

  const readyServe =
    ball.lastHitBy === null &&
    ball.phase.kind === 'serve' &&
    ball.phase.server === player.side &&
    action === 'ready';

  if (action === 'serve' || readyServe) {
    const s = action === 'serve' ? tRaw : 0;
    const toss = clamp01(s / 0.34);
    const load = clamp01((s - 0.1) / 0.28);
    const drop = clamp01((s - 0.38) / 0.2);
    const contact = clamp01((s - 0.58) / 0.14);
    const follow = clamp01((s - 0.72) / 0.28);
    const palm = servePalmPosition(player);

    torsoYaw = -0.32 * load + 0.55 * contact - 0.18 * follow;
    torsoLean = 0.13 - 0.07 * load + 0.12 * contact;
    shoulderLift = 0.16 * contact;

    leftElbow = leftShoulder
      .clone()
      .addScaledVector(right, -0.08)
      .addScaledVector(forward, 0.14)
      .setY(lerp(CFG.tableY + 0.22, CFG.tableY + 0.72, toss) - 0.42 * contact);
    leftHand = palm
      .clone()
      .setY(lerp(CFG.tableY + 0.28, CFG.tableY + 0.88, toss) - 0.55 * contact);

    const prepHand = base
      .clone()
      .addScaledVector(right, 0.26 + 0.12 * load)
      .addScaledVector(forward, 0.3 - 0.28 * load)
      .setY(CFG.tableY + 0.32);
    const dropHand = rightShoulder
      .clone()
      .addScaledVector(right, 0.3)
      .addScaledVector(forward, 0.03)
      .setY(CFG.tableY + 0.15);
    const contactHand = serveContactPosition(player)
      .addScaledVector(right, -0.08)
      .addScaledVector(forward, -0.04)
      .setY(CFG.tableY + 0.24);
    const followHand = base
      .clone()
      .addScaledVector(right, -0.26)
      .addScaledVector(forward, 0.24)
      .setY(CFG.tableY + 0.52);

    rightHand
      .copy(prepHand)
      .lerp(dropHand, drop)
      .lerp(contactHand, contact)
      .lerp(followHand, easeOutCubic(follow));
    rightElbow = rightShoulder
      .clone()
      .lerp(rightHand, 0.54)
      .addScaledVector(right, 0.06)
      .setY((rightShoulder.y + rightHand.y) * 0.5 - 0.02);
    paddleCenter = rightHand
      .clone()
      .addScaledVector(forward, 0.055 + 0.1 * contact)
      .addScaledVector(right, -0.03 * follow)
      .setY(rightHand.y + 0.12 + 0.04 * contact);
    faceNormal = forward
      .clone()
      .multiplyScalar(-0.75)
      .addScaledVector(right, -0.3)
      .add(new THREE.Vector3(0, -0.18, 0))
      .normalize();
    wristPronation = -0.75 * load + 1.3 * contact - 0.32 * follow;
  } else if (action === 'backhand') {
    const prep = clamp01(tRaw / 0.25);
    const contact = clamp01((tRaw - 0.36) / 0.18);
    const follow = clamp01((tRaw - 0.55) / 0.35);
    const sideOffset = clamp(ball.pos.x - player.pos.x, -0.28, 0.16);

    torsoYaw = 0.25 * prep - 0.42 * contact;
    torsoLean = 0.14;
    shoulderLift = 0.03;

    const prepHand = rightShoulder
      .clone()
      .addScaledVector(right, -0.18 + sideOffset)
      .addScaledVector(forward, 0.12)
      .setY(CFG.tableY + 0.2);
    const contactHand = ball.pos
      .clone()
      .addScaledVector(forward, -0.06)
      .setY(clamp(ball.pos.y - 0.02, CFG.tableY + 0.1, CFG.tableY + 0.42));
    const followHand = rightShoulder
      .clone()
      .addScaledVector(right, 0.12)
      .addScaledVector(forward, 0.42)
      .setY(CFG.tableY + 0.38);
    rightHand
      .copy(prepHand)
      .lerp(contactHand, contact)
      .lerp(followHand, easeOutCubic(follow));
    rightElbow = rightShoulder
      .clone()
      .lerp(rightHand, 0.5)
      .addScaledVector(right, -0.1)
      .setY((rightShoulder.y + rightHand.y) * 0.52);
    paddleCenter = rightHand
      .clone()
      .addScaledVector(forward, 0.16)
      .addScaledVector(right, -0.02)
      .setY(rightHand.y + 0.04);
    faceNormal = forward
      .clone()
      .multiplyScalar(-0.88)
      .addScaledVector(right, -0.22)
      .add(new THREE.Vector3(0, 0.06, 0))
      .normalize();
    leftElbow = leftShoulder
      .clone()
      .addScaledVector(right, -0.16)
      .addScaledVector(forward, 0.18)
      .setY(CFG.tableY + 0.36);
    leftHand = leftShoulder
      .clone()
      .addScaledVector(right, -0.22)
      .addScaledVector(forward, 0.34)
      .setY(CFG.tableY + 0.2);
    wristPronation = -0.85 + 0.7 * contact;
  } else if (action === 'forehand') {
    const prep = clamp01(tRaw / 0.24);
    const contact = clamp01((tRaw - 0.38) / 0.18);
    const follow = clamp01((tRaw - 0.56) / 0.42);
    const sideOffset = clamp(ball.pos.x - player.pos.x, -0.15, 0.32);

    torsoYaw = -0.5 * prep + 0.75 * contact - 0.15 * follow;
    torsoLean = 0.16 - 0.06 * contact;
    shoulderLift = 0.09 * contact;

    const prepHand = rightShoulder
      .clone()
      .addScaledVector(right, 0.34 + sideOffset)
      .addScaledVector(forward, -0.14)
      .setY(CFG.tableY + 0.18);
    const contactHand = ball.pos
      .clone()
      .addScaledVector(forward, -0.07)
      .addScaledVector(right, -0.02)
      .setY(clamp(ball.pos.y - 0.03, CFG.tableY + 0.1, CFG.tableY + 0.42));
    const followHand = base
      .clone()
      .addScaledVector(right, -0.24)
      .addScaledVector(forward, 0.35)
      .setY(CFG.tableY + 0.62);

    rightHand
      .copy(prepHand)
      .lerp(contactHand, contact)
      .lerp(followHand, easeOutCubic(follow));
    rightElbow = rightShoulder
      .clone()
      .lerp(rightHand, 0.5)
      .addScaledVector(right, 0.09 * (1 - follow))
      .setY((rightShoulder.y + rightHand.y) * 0.5 + 0.03);
    paddleCenter = rightHand
      .clone()
      .addScaledVector(forward, 0.16)
      .addScaledVector(right, 0.02)
      .setY(rightHand.y + 0.04 + 0.12 * follow);
    faceNormal = forward
      .clone()
      .multiplyScalar(-0.82)
      .addScaledVector(right, 0.16)
      .add(new THREE.Vector3(0, 0.1 + 0.18 * contact, 0))
      .normalize();

    leftElbow = leftShoulder
      .clone()
      .addScaledVector(right, -0.18)
      .addScaledVector(forward, 0.14)
      .setY(CFG.tableY + 0.38);
    leftHand = leftShoulder
      .clone()
      .addScaledVector(right, -0.28 + 0.18 * follow)
      .addScaledVector(forward, 0.26)
      .setY(CFG.tableY + 0.2 + 0.28 * follow);
    wristPronation = 0.55 * prep + 0.9 * contact + 0.22 * follow;
  }

  return {
    rightShoulder,
    rightElbow,
    rightHand,
    leftShoulder,
    leftElbow,
    leftHand,
    paddleGrip: rightHand.clone(),
    paddleCenter,
    faceNormal,
    torsoYaw,
    torsoLean,
    shoulderLift,
    wristPronation,
    crouch
  };
}

export function humanPose(s: MatchState, seat: Seat, yaw: number) {
  const p = s.players[seat],
    age = s.time - p.swingAt,
    recent = age >= 0 && age < 0.33;
  const serving =
    (s.score.server === seat && (s.phase === 'serve' || s.phase === 'toss')) ||
    (recent && s.ball.serve && s.ball.last === seat);
  const incoming = s.phase === 'rally' && s.ball.last !== seat;
  const contact = new THREE.Vector3(
    recent ? p.hitX : s.ball.x,
    recent ? p.hitY : s.ball.y,
    recent ? p.hitZ : s.ball.z
  );
  const right = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw));
  // Keep the prepared stroke through follow-through, even if a live
  // input packet updates the player's shot selection mid-animation.
  const stroke = recent ? p.hitShot : (p.queuedInput?.shot ?? s.inputs[seat].shot);
  const backhand =
    contact
      .clone()
      .sub(new THREE.Vector3(p.x, 0, p.z))
      .dot(right) < -0.025 || stroke === 'backspin';
  let action = 'ready',
    progress = 0,
    alignment = 0;
  if (serving) {
    if (s.phase === 'toss') {
      action = 'serve';
      progress = clamp01((s.time - s.phaseAt) / 0.465) * 0.7;
      alignment = THREE.MathUtils.smoothstep(progress, 0.53, 0.69);
    } else if (recent) {
      action = 'serve';
      progress = 0.7 + clamp01(age / 0.3) * 0.3;
    }
  } else if (recent) {
    action = backhand ? 'backhand' : 'forehand';
    progress = 0.56 + clamp01(age / 0.33) * 0.44;
  } else if (incoming) {
    const approaching = Math.max(
      0,
      (side(seat, s) * (p.z - side(seat, s) * 0.89) -
        side(seat, s) * s.ball.z) /
        Math.max(0.1, side(seat, s) * s.ball.vz)
    );
    if (approaching < 0.24) {
      action = backhand ? 'backhand' : 'forehand';
      progress = 0.38 * (1 - clamp01(approaching / 0.24));
      if (Math.abs(p.x-contact.x) < .52 && (p.z-contact.z)*side(seat,s) > .05)
        alignment = (s.ball.bounces ? .93 : .67) * THREE.MathUtils.smoothstep(progress, .14, .38);
    }
  }
  const player = {
    pos: new THREE.Vector3(p.x, 0, p.z),
    yaw,
    side: seat,
    action,
    swingT: progress
  };
  const ball: PoseBall = {
    pos: contact,
    lastHitBy: serving && s.phase === 'serve' ? null : s.ball.last,
    phase: { kind: serving ? 'serve' : 'rally', server: s.score.server }
  };
  const pose = tableTennisPose(player, ball);
  // The recorded hit is in stage space even when players change ends. Anchor
  // the blade here during contact instead of pointing the handle at the ball.
  if (recent) alignment = 1 - THREE.MathUtils.smoothstep(age, 0, .105);
  const transfer = recent ? 1 - THREE.MathUtils.smoothstep(age, .04, .27) : alignment;
  let stepTarget: THREE.Vector3 | undefined;
  if (transfer) {
    const sign = side(seat, s);
    const reach = clamp((p.z-contact.z)*sign - .4, 0, .5);
    const axis = right.clone().multiplyScalar(action === 'forehand' ? 1 : -1);
    axis.y = clamp((contact.y-1.08)*2, -.45, .6);
    axis.z -= sign * reach;
    axis.normalize();
    const normal = new THREE.Vector3(0, stroke === 'backspin' ? -.19 : .12, sign);
    normal.addScaledVector(axis, -normal.dot(axis)).normalize();
    const centre = contact.clone().addScaledVector(normal, BALL_RADIUS + RUBBER_FACE);
    if (!recent && incoming) centre.z = sign * Math.max(sign*centre.z,sign*p.z-.86);
    pose.torsoLean += reach * transfer * .74;
    // The bottom rim must clear the table on rising returns.
    centre.y = Math.max(TABLE_HEIGHT + .088, centre.y);
    const handle = centre.clone().addScaledVector(axis, -PADDLE_GRIP);
    stepTarget = handle;
    pose.rightHand.lerp(handle, alignment);
    pose.paddleGrip.copy(pose.rightHand);
    pose.paddleCenter.lerp(centre, alignment);
    pose.faceNormal.lerp(normal, alignment).normalize();
  }
  // Ease out of the follow-through before returning control to the ready pose.
  if (recent && age > .21) {
    const t = THREE.MathUtils.smoothstep(age, .21, .33);
    const ready = tableTennisPose({ ...player, action: 'ready', swingT: 0 }, ball);
    for (const key of ['rightHand','rightElbow','leftHand','leftElbow',
      'paddleGrip','paddleCenter','faceNormal'] as const)
      pose[key].lerp(ready[key], t);
    for (const key of ['torsoLean','torsoYaw','shoulderLift','wristPronation','crouch'] as const)
      pose[key] = lerp(pose[key], ready[key], t);
  }
  // The free palm follows the real toss and clears the line to the receiver.
  if (serving && s.phase === 'serve')
    pose.leftHand.set(
      s.ball.x,
      s.ball.y - 0.06,
      s.ball.z + side(seat, s) * 0.09
    );
  if (serving && s.phase === 'toss') {
    const elapsed = Math.max(0, s.time - s.phaseAt);
    const withdrawn = servePalmPosition(player)
      .addScaledVector(right, -0.1 * clamp01(elapsed / 0.2));
    // The release starts at the same palm as the held ball. Ease from a
    // small upward follow-through into the original lateral withdrawal.
    // Jumping straight to the side target makes the wrist teleport.
    pose.leftHand.set(s.ball.x, TABLE_HEIGHT + .22 +
      .018 * THREE.MathUtils.smoothstep(elapsed, 0, .035),
      s.ball.z + side(seat, s) * .09)
      .lerp(withdrawn, THREE.MathUtils.smoothstep(elapsed, 0, .14));
  } else if (serving && recent) {
    // The recorded service contact starts the stroke while the free hand
    // is still withdrawn. Rejoin the original follow-through continuously.
    const withdrawn = servePalmPosition(player).addScaledVector(right, -.1);
    pose.leftHand.lerp(withdrawn, 1 - THREE.MathUtils.smoothstep(age, 0, .08));
  }
  const heldWeight = s.score.server !== seat ? 0 : s.phase === 'serve' ? 1 : s.phase === 'toss' ? 1 - THREE.MathUtils.smoothstep(s.time-s.phaseAt,0,.30) : 0;
  return { ...pose, action, alignment, transfer, stepTarget, heldWeight, sampleTime:s.time, heldBall:new THREE.Vector3(s.ball.x,s.ball.y,s.ball.z) };
}
/** Detailed sleeves need the upper arm through the elbow on a return.
 * The standard athletes keep their original forearm crop. */
export function firstPersonArmIndices(mesh: THREE.SkinnedMesh, detailed = false) {
  const { index, attributes } = mesh.geometry;
  const { skinIndex, skinWeight } = attributes;
  const indices: number[] = [];
  if (!skinIndex || !skinWeight) return indices;
  const arm = mesh.skeleton.bones.map(bone =>
    /forearm|lowerarm|hand|finger|thumb|index|middle|ring|pinky/.test(
      bone.name.toLowerCase().replace(/[_.\-\s]/g, '')
    )
  );
  // Keep a short section above the elbow for a continuous sleeve on returns.
  // Including the whole upper arm can put the shoulder in front of the camera.
  const upper = detailed ? mesh.skeleton.bones.map(bone => {
    if (!/(?:left|right)arm$/i.test(bone.name)) return;
    const forearm = bone.children.find(b => /forearm$/i.test(b.name));
    if (!forearm) return;
    const elbow = getWorldPos(forearm);
    const axis = getWorldPos(bone).sub(elbow);
    return { elbow, axis, limit: .35 * axis.lengthSq() };
  }) : undefined;
  const point = new THREE.Vector3();
  const visible = new Uint8Array(skinIndex.count);
  for (let v = 0; v < skinIndex.count; v++) {
    let weight = 0;
    for (let k = 0; k < skinIndex.itemSize; k++) {
      const index = skinIndex.getComponent(v, k);
      const influence = skinWeight.getComponent(v, k);
      if (arm[index]) weight += influence;
      const segment = upper?.[index];
      if (segment && influence > 0) {
        mesh.getVertexPosition(v, point).applyMatrix4(mesh.matrixWorld);
        if (point.sub(segment.elbow).dot(segment.axis) <= segment.limit) weight += influence;
      }
    }
    if (weight > .16) visible[v] = 1;
  }
  const count = index?.count ?? skinIndex.count;
  for (let i = 0; i + 2 < count; i += 3) {
    const a = index ? index.getX(i) : i;
    const b = index ? index.getX(i + 1) : i + 1;
    const c = index ? index.getX(i + 2) : i + 2;
    if (visible[a] && visible[b] && visible[c]) indices.push(a, b, c);
  }
  return indices;
}

// Use each character's imported upper/lower leg lengths and original sole
// angles. A partial rig can still play with just the arm animation.
function bindFootwork(model: THREE.Object3D, rest: BoneRest[]) {
  const hips = findFirstBone(model, ['hips','pelvis']);
  if (!hips?.parent) return;
  const legs = [];
  for (const side of [-1, 1] as const) {
    const foot = findFirstBone(model, side < 0 ? ['rightfoot','footr'] : ['leftfoot','footl']);
    const calf = foot?.parent;
    const thigh = calf?.parent;
    if (!(calf instanceof THREE.Bone) || !(thigh instanceof THREE.Bone)) return;
    const chain = makeArmChain(undefined, thigh, calf, foot);
    if (!chain) return;
    legs.push({ side, chain, goal:new THREE.Vector3(), angle:new THREE.Quaternion() });
  }
  for (const { chain } of legs)
    for (const bone of [chain.upper, chain.fore, chain.hand])
      rest.push({ bone, q:bone.quaternion.clone() });
  return { hips, origin:hips.position.clone(), legs };
}

function stepIntoReturn(
  stance: NonNullable<ReturnType<typeof bindFootwork>>,
  root: THREE.Group, shift: THREE.Vector3
) {
  if (shift.lengthSq() < .000001) return;
  const { hips, legs } = stance;
  for (const { side, chain, goal, angle } of legs) {
    root.worldToLocal(chain.hand.getWorldPosition(goal));
    goal.add(footTransfer(shift,side));
    chain.hand.getWorldQuaternion(angle);
  }
  const position = root.worldToLocal(getWorldPos(hips)).add(shift);
  hips.position.copy(hips.parent!.worldToLocal(root.localToWorld(position)));
  hips.updateWorldMatrix(false,true);
  for (const { side, chain, goal, angle } of legs) {
    const knee = root.localToWorld(goal.clone().add(new THREE.Vector3(side*.08,.39,.28)));
    solveTwoBoneArm(chain,knee,root.localToWorld(goal));
    setBoneWorldQuaternion(chain.hand,angle);
  }
}

function bindDetailedSoles(model: THREE.Object3D, stance: ReturnType<typeof bindFootwork>) {
  if(!stance)return undefined;
  const soles=stance.legs.map(({chain})=>({chain, points:[] as {mesh:THREE.SkinnedMesh,index:number}[], lowest:Infinity}));
  const localSpace=model.parent??model;
  const ankles=soles.map(s=>localSpace.worldToLocal(getWorldPos(s.chain.hand)));
  const points:{mesh:THREE.SkinnedMesh,index:number,y:number,side:number}[]=[];
  model.updateWorldMatrix(true,true);
  model.traverse(o=>{
    const mesh=o as THREE.SkinnedMesh;
    if(!mesh.isSkinnedMesh || !/shoes/i.test(mesh.name))return;
    const v=new THREE.Vector3();
    for(let i=0;i<mesh.geometry.attributes.position.count;i++){
      mesh.getVertexPosition(i,v).applyMatrix4(mesh.matrixWorld);
      localSpace.worldToLocal(v);
      const side=Math.abs(v.x-ankles[0].x)<Math.abs(v.x-ankles[1].x)?0:1;
      soles[side].lowest=Math.min(soles[side].lowest,v.y);
      points.push({mesh,index:i,y:v.y,side});
    }
  });
  for(const {mesh,index,y,side} of points) if(y<=soles[side].lowest+.08)soles[side].points.push({mesh,index});
  return soles.every(s=>s.points.length>0)?soles:undefined;
}

function fitDetailedSoles(soles:NonNullable<ReturnType<typeof bindDetailedSoles>>, root:THREE.Group) {
  const v=new THREE.Vector3(),floor=root.getWorldPosition(new THREE.Vector3()).y;
  for(const {chain,points} of soles) {
    const orientation=chain.hand.getWorldQuaternion(new THREE.Quaternion());
    for(let i=0;i<5;i++) {
      root.updateWorldMatrix(true,true);
      let lowest=Infinity;
      for(const {mesh,index} of points){
        mesh.getVertexPosition(index,v).applyMatrix4(mesh.matrixWorld);
        lowest=Math.min(lowest,v.y);
      }
      const delta=floor+.001-lowest;
      if(Math.abs(delta)<.001)break;
      const ankle=getWorldPos(chain.hand),goal=ankle.clone();
      goal.y+=clamp(delta,-.05,.05);
      const knee=getWorldPos(chain.fore);
      solveTwoBoneArm(chain,knee,goal);
      setBoneWorldQuaternion(chain.hand,orientation);
    }
  }
}

export type HumanSkeleton = ReturnType<typeof bindHuman>;
type FreeArm = {profile:HandProfile; prior?:THREE.Vector3; priorTime?:number};
export function bindHuman(model: THREE.Object3D, player?: import('./detailedLocalActor.mjs').DetailedTablePlayer) {
  const detailedAthlete = !!player;
  const bones = findHumanBones(model);
  const meshes: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh)
      meshes.push(o as THREE.SkinnedMesh);
  });
  const body = meshes.find((m) => m.skeleton.bones.includes(bones.spine!));
  const followers: { bone: THREE.Bone; source: THREE.Bone }[] = [];
  if (body)
    for (const mesh of meshes)
      for (const bone of mesh.skeleton.bones) {
        if (
          body.skeleton.bones.includes(bone) ||
          followers.some((f) => f.bone === bone)
        )
          continue;
        const source = body.skeleton.bones.find(
          (b) =>
            bone.name === b.name ||
            (bone.name.startsWith(b.name + '_') &&
              /^\d+$/.test(bone.name.slice(b.name.length + 1)))
        );
        if (source) followers.push({ bone, source });
      }
  const fingers: BoneRest[] = [];
  bones.rightHand?.traverse((o) => {
    if ((o as THREE.Bone).isBone && o !== bones.rightHand)
      fingers.push({ bone: o as THREE.Bone, q: o.quaternion.clone() });
  });
  const rest = captureRestPose(bones);
  const stance = bindFootwork(model, rest);
  const detailedSoles=detailedAthlete ? bindDetailedSoles(model,stance) : undefined;
  let freeArm: FreeArm | undefined;
  if (player && bones.leftHand) {
    const handRig:HandBoneRig={leftHand:bones.leftHand};
    for(const digit of ['Thumb','Index','Middle','Ring','Pinky'] as const){
      const chain:THREE.Bone[]=[];
      let bone=bones.leftHand.children.find(b=>b instanceof THREE.Bone&&b.name.toLowerCase().includes(digit.toLowerCase()));
      while(bone instanceof THREE.Bone&&chain.length<3){chain.push(bone);bone=bone.children.find(b=>b instanceof THREE.Bone);}
      handRig[`left${digit}`]=chain;
    }
    const profile=calibrateHandRig(handRig).left;if(profile)freeArm={profile};
  }
  return {
    bones,
    detailedAthlete, serve: player?.serve, freeArm,
    fingers,
    grip: bindRacketGrip(bones.rightHand, .013, player?.fit),
    followers,
    rest,
    stance,
    detailedSoles,
    right: makeArmChain(
      bones.rightShoulder,
      bones.rightUpperArm,
      bones.rightForeArm,
      bones.rightHand
    ),
    left: makeArmChain(
      bones.leftShoulder,
      bones.leftUpperArm,
      bones.leftForeArm,
      bones.leftHand
    )
  };
}
export function applyHumanPose(
  rig: HumanSkeleton,
  pose: ReturnType<typeof humanPose>,
  stage: THREE.Group,
  root: THREE.Group,
  paddle: THREE.Group
) {
  for (const r of rig.rest) r.bone.quaternion.copy(r.q);
  if (rig.stance) rig.stance.hips.position.copy(rig.stance.origin);
  const { bones } = rig;
  addLocalRotation(
    bones.spine,
    pose.torsoLean,
    pose.torsoYaw * 0.28,
    pose.torsoYaw * 0.08
  );
  addLocalRotation(
    bones.chest,
    pose.torsoLean * 0.6,
    pose.torsoYaw * 0.44,
    pose.torsoYaw * 0.18
  );
  addLocalRotation(
    bones.neck,
    -pose.torsoLean * 0.35,
    -pose.torsoYaw * 0.16,
    0
  );
  addLocalRotation(bones.rightShoulder, 0, 0, pose.shoulderLift * 0.3);
  root.updateWorldMatrix(true, true);
  const world = (v: THREE.Vector3) => stage.localToWorld(v.clone());
  const yAxis = pose.paddleCenter.clone().sub(pose.paddleGrip).normalize();
  const offset = rig.grip?.offset(yAxis, pose.faceNormal.clone().negate());
  const wrist = offset ? pose.rightHand.clone().sub(offset) : pose.rightHand;
  if (rig.detailedAthlete && rig.stance && rig.right && rig.left) {
    const shift = new THREE.Vector3();
    const constraints = [
      { chain: rig.right, target: root.worldToLocal(world(wrist)) },
      { chain: rig.left, target: root.worldToLocal(world(pose.leftHand)) }
    ];
    for(let i=0;i<12;i++) {
      for(const {chain,target} of constraints) {
        const shoulder = root.worldToLocal(getWorldPos(chain.upper)).add(shift);
        const delta = target.clone().sub(shoulder);
        const missing = delta.length() - (chain.upperLen + chain.foreLen - .02);
        if(missing > 0) shift.addScaledVector(delta, missing / delta.length());
      }
      shift.x = clamp(shift.x,-.36,.36);
      shift.y = clamp(shift.y,-.37,.08);
      shift.z = clamp(shift.z,-.36,.36);
    }
    // Clear the torso while keeping the held ball at the simulated position.
    if (rig.serve) shift.z -= rig.serve.setback * pose.heldWeight;
    stepIntoReturn(rig.stance,root,shift);
  } else if (rig.stance && rig.right && pose.stepTarget) {
    const target = pose.stepTarget.clone();
    if (offset) target.sub(offset);
    const shoulder = root.worldToLocal(getWorldPos(rig.right.upper));
    const shift = weightTransfer(shoulder, root.worldToLocal(world(target)),
      rig.right.upperLen + rig.right.foreLen, .36, pose.transfer);
    stepIntoReturn(rig.stance, root, shift);
  }
  if(rig.detailedSoles) fitDetailedSoles(rig.detailedSoles,root);
  solveTwoBoneArm(rig.right, world(pose.rightElbow), world(wrist));
  solveTwoBoneArm(rig.left, world(pose.leftElbow), world(pose.leftHand));
  // Point the palm toward the blade, then wrap the fingers around the handle.
  const alignPalm = (
    hand: THREE.Bone | undefined,
    direction: THREE.Vector3
  ) => {
    if (!hand) return;
    const middle = hand.children.find((b) => /middle|index/i.test(b.name));
    if (!middle) return;
    const current = middle.position
      .clone()
      .normalize()
      .applyQuaternion(hand.getWorldQuaternion(new THREE.Quaternion()));
    const desired = direction.clone().transformDirection(stage.matrixWorld);
    const q = new THREE.Quaternion().setFromUnitVectors(current, desired);
    setBoneWorldQuaternion(
      hand,
      q.multiply(hand.getWorldQuaternion(new THREE.Quaternion()))
    );
  };
  if (rig.grip) rig.grip.close(stage);
  else alignPalm(
    bones.rightHand,
    pose.paddleCenter.clone().sub(pose.paddleGrip).normalize()
  );
  if (pose.action === 'serve' || pose.action === 'ready') {
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion);
    alignPalm(bones.leftHand, forward);
  }
  if (!rig.grip) for (const finger of rig.fingers) {
    finger.bone.quaternion.copy(finger.q);
    addLocalRotation(
      finger.bone,
      /thumb/i.test(finger.bone.name) ? 0.25 : 0.85,
      0,
      0
    );
  }
  for (const { bone, source } of rig.followers) {
    bone.quaternion.copy(source.quaternion);
    bone.position.copy(source.position);
    bone.scale.copy(source.scale);
  }
  root.updateWorldMatrix(true, true);
  const grip = bones.rightHand
    ? stage.worldToLocal(getWorldPos(bones.rightHand))
    : pose.paddleGrip;
  if (offset) grip.add(offset);
  // Keep the handle fixed in the hand if IK is at full extension.
  if (pose.alignment && grip.distanceToSquared(pose.paddleGrip) > 1e-7) {
    yAxis.lerp(pose.paddleCenter.clone().sub(grip).normalize(), pose.alignment).normalize();
  }
  if(rig.detailedAthlete && rig.grip && pose.alignment && grip.distanceToSquared(pose.paddleGrip)>1e-7) {
    const nextOffset=rig.grip.offset(yAxis,pose.faceNormal.clone().negate());
    const target=grip.clone().sub(nextOffset);
    solveTwoBoneArm(rig.right,world(pose.rightElbow),world(target));
    rig.grip.close(stage);
    root.updateWorldMatrix(true,true);
    grip.copy(stage.worldToLocal(getWorldPos(bones.rightHand!))).add(nextOffset);
  }
  const zAxis = pose.faceNormal
    .clone()
    .addScaledVector(yAxis, -pose.faceNormal.dot(yAxis))
    .normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  zAxis.crossVectors(xAxis, yAxis).normalize();
  paddle.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis)
  );
  paddle.position.copy(grip).addScaledVector(yAxis, PADDLE_GRIP);
  const free=rig.freeArm;
  if (free && rig.serve && rig.left && bones.leftHand) {
    const leftWrist=bones.leftHand;
    root.updateWorldMatrix(true,true);
    const originalQ=leftWrist.getWorldQuaternion(new THREE.Quaternion());
    const ballL=root.worldToLocal(world(pose.heldBall));
    const baseTarget=root.worldToLocal(world(pose.leftHand));
    const basePole=root.worldToLocal(world(pose.leftElbow));
    const held=pose.heldWeight;
    const heldTarget = new THREE.Vector3(ballL.x + rig.serve.lateral, 1.015, ballL.z + rig.serve.reach);
    const target=baseTarget.add(new THREE.Vector3(.035,0,.025)).lerp(heldTarget,held);
    const pole=basePole.add(new THREE.Vector3(.025,0,.015)).lerp(new THREE.Vector3(.34,1.12,.22),held);
    const dt=free.priorTime===undefined?0:pose.sampleTime-free.priorTime;
    if(free.prior&&dt>=0&&dt<.20&&held<=0){
      const delta=target.clone().sub(free.prior),limit=2.52*dt;
      if(delta.length()>limit)target.copy(free.prior).add(delta.setLength(limit));
    }
    solveTwoBoneArm(rig.left,root.localToWorld(pole.clone()),root.localToWorld(target.clone()));
    root.updateWorldMatrix(true,true);
    if(held>0){
      const lp=free.profile;
      const forward=ballL.clone().sub(target).setY(0).normalize();
      const f=forward.clone().transformDirection(root.matrixWorld);
      const up=new THREE.Vector3(0,1,0).transformDirection(root.matrixWorld);
      const q=new THREE.Quaternion().setFromUnitVectors(lp.forward.clone(),f);
      const palm=lp.inward.clone().applyQuaternion(q).projectOnPlane(f).normalize();
      const want=up.clone().projectOnPlane(f).normalize();
      const turn=Math.atan2(f.dot(palm.clone().cross(want)),palm.dot(want));
      q.premultiply(new THREE.Quaternion().setFromAxisAngle(f,turn));
      setBoneWorldQuaternion(leftWrist,originalQ.slerp(q,held));
    }else setBoneWorldQuaternion(leftWrist,originalQ);
    for(const {bone,source} of rig.followers){bone.quaternion.copy(source.quaternion);bone.position.copy(source.position);bone.scale.copy(source.scale);}
    root.updateWorldMatrix(true,true);
    free.prior=root.worldToLocal(getWorldPos(leftWrist));free.priorTime=pose.sampleTime;
  }
}
