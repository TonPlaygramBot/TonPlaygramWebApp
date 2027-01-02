import { prepareCareerTuri } from '../../../games/shared/careerTuri.mjs';
import * as THREE from 'three';
import { HumanModelLoader } from '../../../games/tiranastreets/HumanModelLoader.ts';
import { ORIGINAL_TURI_URL, selectedPlayerUrl } from '../../../games/tiranastreets-november/playerCatalog.mjs';
import { BILLIARDS_REFERENCE_HEIGHT, addTuriBilliardsEyeSockets, createBilliardTuriWalk } from './poolRoyalTuri.ts';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import {
  CFG, followIdleBall, HUMAN_URL, createCue, createReferenceHuman,
  cuePoseFromGrip, setCuePose, updateHumanPose,
  type HumanRig, type ShotState
} from './poolRoyalReferenceHuman.ts';
import { createBridgeMotion, refinePoolRoyalBridge, poolRoyalEyeView, type BridgeMotion, type BridgeStyle, type HumanEyeView } from './poolRoyalPlayerPose.ts';
import { BilliardCarry, createBilliardHolders } from './billiardCarry.ts';
import { createBilliardOpponent } from './billiardOpponent.mjs';
import { posePoolRoyalCue } from './createPoolRoyalCue.ts';
import { clearRaisedHandle, fitBilliardGrip } from './billiardGrip.ts';
import { addPoolRoyalHandDetails, prepareTuriCueHands } from './poolRoyalHandDetails.ts';
import { PoolRoyalFirstPerson } from './poolRoyalFirstPerson.ts';
import { protectPoolRoyalBridge, type HandContactScene } from './poolRoyalHandContact.ts';
import {
  HAND_BRIDGE_METRES,
  createCueReachEquipment,
  hideCueReachEquipment,
  poseCueReachEquipment,
  resolveCueReachProfile,
  type CueReachEquipment
} from './cueReachEquipment.ts';
import { resolveSafeBridgeAnchor, type BridgeBounds, type BridgeObstacle } from './poolRoyalBridgeSafety.ts';
import {
  LIVE_BILLIARD_WALK_PACE, advancePoolRoyalMovement, createPoolRoyalMovement, createPoolRoyalFeet, shortestPoolRoyalTurn,
  plantPoolRoyalFeet, settlePoolRoyalRearGrip, relaxPoolRoyalFreeArm,
  type PoolRoyalMovement, type PoolRoyalFeet
} from './poolRoyalHumanMovement.ts';

export type PlayerSeat = 'A' | 'B';
export type PlayerFrame = {
  activeSeat: PlayerSeat;
  state: ShotState;
  cueBall: THREE.Vector3;
  aimForward: THREE.Vector3;
  power: number;
  nowMs: number;
  cueBack?: THREE.Vector3;
  cueTip?: THREE.Vector3;
  /** Maximum front-shaft radius, in the same coordinates as cueTip. */
  cueRadius?: number;
  hidden?: boolean;
  bridgeObstacles?: BridgeObstacle[];
  bridgeBounds?: BridgeBounds;
  bridgeRailY?: number;
  /** Existing table-owned rest, in the same space as the live shot. */
  support?: {
    restGrip: THREE.Vector3 | null;
    restDirection: THREE.Vector3 | null;
    restRadius?: number;
    extensionRear: THREE.Vector3 | null;
  } | null;
};
type Player = {
  seat: PlayerSeat;
  human: HumanRig;
  cue?: ReturnType<typeof createCue>;
  initialized: boolean;
  state: ShotState;
  shotBall: THREE.Vector3;
  shotAim: THREE.Vector3;
  gaze: THREE.Vector2;
  headMeshes: THREE.Object3D[];
  firstPerson?: PoolRoyalFirstPerson;
  reachEquipment?: CueReachEquipment;
  cueModel?: THREE.Object3D;
  grip?: ReturnType<typeof fitBilliardGrip>;
  restHand?: ReturnType<typeof fitBilliardGrip>;
  movement?: PoolRoyalMovement;
  feet?: PoolRoyalFeet;
  walk?: ReturnType<typeof createBilliardTuriWalk>;
  planted: boolean;
  handClear: boolean;
  carry?: BilliardCarry;
  bridgeMotion?: BridgeMotion;
  lastSlope?: number;
  lastRest?: boolean;
  strokePose?: { position: THREE.Vector3; bones: Map<THREE.Bone, THREE.Quaternion> };
};
type Options = {
  floorY: number;
  clothY: number;
  tableW: number;
  tableL: number;
  /** Per-game visual sizing without changing the shared stance or pose solver. */
  heightScale?: number;
  /** Exact desired character height in game-world units. */
  targetHeight?: number;
  modelUrl?: string;
  model?: THREE.Object3D;
  /** Only an opted-in free table can replace the reference opponent. */
  detailedOpponent?: boolean;
  localPlayer?: { seat: PlayerSeat; modelUrl: string; model?: THREE.Object3D };
  renderer?: THREE.WebGLRenderer;
  /** Keep the game's original stance calibration independently of travel. */
  realisticMovement?: boolean;
  /** Anchor the lens to the eye bones independently of locomotion style. */
  exactEyeCamera?: boolean;
  /** Gameplay owns one cue. Snooker also owns its collision-tested rest. */
  liveEquipment?: 'pool' | 'snooker';
  carryCue?: { stick: THREE.Object3D; tip: THREE.Vector3; butt: THREE.Vector3 };
  onError?: (error: unknown) => void;
};

function disposeResources(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  root.traverse(object => {
    const mesh = object as THREE.SkinnedMesh;
    if (!mesh.isMesh) return;
    if (mesh.skeleton) skeletons.add(mesh.skeleton);
    geometries.add(mesh.geometry);
    (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(material => {
      materials.add(material);
      Object.values(material).forEach(value => {
        if (value?.isTexture) textures.add(value);
      });
    });
  });
  skeletons.forEach(skeleton => skeleton.dispose());
  geometries.forEach(geometry => geometry.dispose());
  materials.forEach(material => material.dispose());
  textures.forEach(texture => texture.dispose());
}

export function choosePoolRoyalStance(ball: THREE.Vector3, forward: THREE.Vector3, tableW: number, tableL: number, nearRail = false, minimum = CFG.desiredShootDistance) {
  // Keep the hips outside the walking perimeter AND leave room for the full
  // forward lean. The rail margin alone lets the eyes pass the cue ball when
  // addressing a shot near the cushion, even though the feet are outside it.
  const margin = (nearRail ? 0.215 : 0.25) * CFG.humanScale;
  const x = Math.abs(forward.x) > 1e-6
    ? (tableW / 2 + margin + Math.sign(forward.x) * ball.x) / Math.abs(forward.x) : Infinity;
  const z = Math.abs(forward.z) > 1e-6
    ? (tableL / 2 + margin + Math.sign(forward.z) * ball.z) / Math.abs(forward.z) : Infinity;
  const distance = Math.min(x, z);
  return ball.clone().addScaledVector(forward, -Math.max(distance, minimum)).setY(0);
}

/**
 * Keep the planted bridge hand tied to the cue ball and shot line, not to the
 * cue tip's longitudinal pull. A small lateral correction preserves side-spin
 * alignment while the shaft is free to slide through the fingers.
 */
export function resolvePoolRoyalBridgeAnchor({
  cueBall,
  aimForward,
  cueTip,
  clothY
}: {
  cueBall: THREE.Vector3;
  aimForward: THREE.Vector3;
  cueTip?: THREE.Vector3;
  clothY: number;
}) {
  const forward = aimForward.clone().setY(0);
  if (!Number.isFinite(forward.lengthSq()) || forward.lengthSq() < 1e-8) forward.set(0, 0, -1);
  else forward.normalize();
  const side = new THREE.Vector3(forward.z, 0, -forward.x).normalize();
  const lateralCueOffset = cueTip
    ? THREE.MathUtils.clamp(cueTip.clone().sub(cueBall).dot(side), -CFG.ballR * 0.82, CFG.ballR * 0.82)
    : 0;
  return cueBall.clone()
    .addScaledVector(forward, -CFG.bridgeHandBackFromBall)
    .addScaledVector(side, CFG.bridgeHandSide + lateralCueOffset)
    .setY(clothY + CFG.bridgePalmTableLift);
}

/** The rear hand grips the rendered cue, so it follows the exact pull/impact path. */
export function resolvePoolRoyalRearGrip(
  cueBack: THREE.Vector3,
  cueTip: THREE.Vector3,
  extensionGripOffset = 0
) {
  const cueAxis = cueTip.clone().sub(cueBack);
  if (!Number.isFinite(cueAxis.lengthSq()) || cueAxis.lengthSq() < 1e-8) return cueBack.clone();
  const cueLength = cueAxis.length();
  cueAxis.divideScalar(cueLength);
  return cueBack.clone()
    .addScaledVector(cueAxis, Math.min(CFG.shootCueGripFromBack, cueLength * 0.45))
    .addScaledVector(cueAxis, -Math.max(0, extensionGripOffset));
}

/**
 * The solver works in the supplied demo's coordinate space. Only a positive,
 * uniform scale and floor translation connect it to Pool Royal. Solving in an
 * unparented scene keeps the host's table/world scale out of bone quaternions.
 * Table-specific reach and bridge corrections preserve handedness and bind matrices.
 */
export class PoolRoyalHumanPlayers {
  readonly group = new THREE.Group();
  readonly players: Player[] = [];
  readonly ready: Promise<boolean>;
  readonly humanHeight: number;
  eyeView: HumanEyeView | null = null;
  /** Hosts can queue the shot until the player has reached and planted the stance. */
  readyToShoot = false;
  walking = false;
  atTable = false;
  private holders?: ReturnType<typeof createBilliardHolders>;
  releaseCue() { this.holders?.release(); this.atTable = false; }
  private scale = 1;
  get referenceScale() { return this.scale; }
  private readonly solverScene = new THREE.Scene();
  private readonly obstacles: BridgeObstacle[] = [];
  private disposed = false;
  private opponent?: ReturnType<typeof createBilliardOpponent>;
  private readonly options: Options;
  private cueAppearance: { body: THREE.Object3D; tip: THREE.Vector3; butt: THREE.Vector3 } | null = null;

  constructor(parent: THREE.Object3D, options: Options) {
    this.options = options;
    const clothHeight = options.clothY - options.floorY;
    if (!(clothHeight > 0) || !(options.tableW > 0) || !(options.tableL > 0)) throw new Error('Character floor and table dimensions must be valid.');
    // Footprint determines body size. A minimum height preserves arm reach on
    // Pool Royal's unusually tall table without reintroducing oversized players.
    const heightScale = Number.isFinite(options.heightScale) && options.heightScale! > 0
      ? options.heightScale!
      : 1;
    this.humanHeight = options.targetHeight && options.targetHeight > 0
      ? options.targetHeight
      : Math.max(Math.max(options.tableW, options.tableL) * 0.82, clothHeight * 1.8) * heightScale;
    this.group.name = 'PoolRoyalReferencePlayers';
    this.group.position.y = options.floorY;
    parent.add(this.group);
    const loader = new HumanModelLoader();
    if (options.renderer) loader.configure(options.renderer);
    const loadOpponent = async () => {
      if (this.disposed) throw Error('Table closed');
      if (options.model) return options.model;
      if (options.detailedOpponent && options.localPlayer && options.liveEquipment) {
        this.opponent = createBilliardOpponent(options.liveEquipment, loader, disposeResources);
        const model = await this.opponent?.load();
        if (model) return model;
        if (this.disposed) throw Error('Table closed');
        this.opponent = undefined;
      }
      return (await loader.loadAsync(options.modelUrl ?? HUMAN_URL)).scene;
    };
    const localLoad = options.localPlayer
      ? options.localPlayer.model ? Promise.resolve(options.localPlayer.model)
        : loader.loadAsync(options.localPlayer.modelUrl).then(({ scene, animations }) => {
          // GLTFLoader stores clips on the parsed GLTF, not the scene.
          scene.animations = animations;
          return scene;
        })
      : undefined;
    // Let the table finish its synchronous setup and decode Turi first.
    // This keeps startup work out of the optional source's network timeout
    // and avoids decoding two avatars at once on a phone.
    const load = options.detailedOpponent && localLoad ? localLoad.then(loadOpponent) : loadOpponent();
    this.ready = Promise.allSettled([load, localLoad ?? load]).then(([standard, local]) => {
      if (standard.status === 'rejected' || local.status === 'rejected') {
        const owned = new Set<THREE.Object3D>();
        if (standard.status === 'fulfilled' && !options.model) owned.add(standard.value);
        if (local.status === 'fulfilled' && options.localPlayer && !options.localPlayer.model) owned.add(local.value);
        owned.forEach(disposeResources);
        throw standard.status === 'rejected' ? standard.reason : (local as PromiseRejectedResult).reason;
      }
      const model = standard.value, localModel = local.value;
      if (this.disposed) {
        if (!options.model) disposeResources(model);
        if (localModel !== model && !options.localPlayer?.model) disposeResources(localModel);
        return false;
      }
      for (const seat of ['A', 'B'] as const) {
        const isLocal = options.localPlayer?.seat === seat;
        const localUrl = options.localPlayer?.modelUrl;
        const isTuri = isLocal && (localUrl === selectedPlayerUrl() || localUrl === ORIGINAL_TURI_URL);
        const detailed = !isLocal && !!this.opponent;
        // Object3D.clone alone shares bone references between skinned players.
        const human = createReferenceHuman(cloneSkeleton(isLocal ? localModel : model), isTuri || detailed
          ? { referenceHeight: BILLIARDS_REFERENCE_HEIGHT, preserveMaterials: true } : {});
        if (isTuri) {
          prepareCareerTuri(human.model!, options.renderer?.capabilities.getMaxAnisotropy());
          if (options.liveEquipment) prepareTuriCueHands(human);
          human.model!.userData.playerCharacterId = 'turi';
          addTuriBilliardsEyeSockets(human);
        }
        if (!human.activeGlb) throw new Error('The reference character skeleton is incomplete.');
        if (options.realisticMovement && !isTuri && !detailed) addPoolRoyalHandDetails(human);
        if (!this.players.length) {
          const height = new THREE.Box3().setFromObject(human.modelRoot).getSize(new THREE.Vector3()).y;
          this.scale = this.humanHeight / height;
          this.group.scale.setScalar(this.scale);
        }
        const cue = options.liveEquipment ? undefined : createCue();
        const reachEquipment = options.liveEquipment === 'snooker' ? undefined : createCueReachEquipment();
        const headMeshes: THREE.Object3D[] = [];
        human.model!.traverse(object => {
          if ((object as THREE.Mesh).isMesh && /^(EyeLeft|EyeRight|Wolf3D_(Head|Teeth|Beard|Headwear))$/.test(object.name)) headMeshes.push(object);
        });
        const feet = options.realisticMovement || options.carryCue ? createPoolRoyalFeet(human) : undefined;
        const walk = isTuri && options.liveEquipment && options.carryCue && feet
          ? createBilliardTuriWalk(human, feet) : undefined;
        const firstPerson = !detailed && (options.realisticMovement || options.exactEyeCamera)
          ? new PoolRoyalFirstPerson(human) : undefined;
        const grip = options.liveEquipment ? fitBilliardGrip(human, 'right') : undefined;
        const restHand = options.liveEquipment ? fitBilliardGrip(human, 'left') : undefined;
        this.group.add(human.modelRoot);
        if (cue) this.group.add(cue.group);
        if (reachEquipment) this.group.add(reachEquipment.group);
        this.players.push({ seat, human, cue, walk, initialized: false, state: 'idle',
          carry: options.carryCue ? new BilliardCarry() : undefined,
          bridgeMotion: options.carryCue && options.liveEquipment ? createBridgeMotion(human) : undefined,
          gaze: new THREE.Vector2(), shotBall: new THREE.Vector3(), shotAim: new THREE.Vector3(), headMeshes, firstPerson, reachEquipment, grip, restHand, feet, planted: true, handClear: true });
      }
      if (options.carryCue && options.localPlayer) {
        const { stick, tip, butt } = options.carryCue;
        this.holders = createBilliardHolders(this.group, stick, tip, butt, options.localPlayer.seat);
      }
      if (this.cueAppearance) this.setCueAppearance(this.cueAppearance.body, this.cueAppearance.tip, this.cueAppearance.butt);
      this.opponent?.mounted();
      return true;
    }).catch(error => {
      if (!this.disposed) options.onError?.(error);
      this.dispose();
      return false;
    }).finally(() => loader.dispose());
  }

  toReference(point: THREE.Vector3, target = new THREE.Vector3()) {
    return target.set(point.x, point.y - this.options.floorY, point.z).divideScalar(this.referenceScale);
  }

  setFirstPerson(enabled: boolean, seat: PlayerSeat) {
    for (const player of this.players) for (const mesh of player.headMeshes) {
      mesh.visible = !(enabled && player.seat === seat);
    }
  }

  /** Clones share the selected gameplay finish, so switching a cue updates every holder. */
  setCueAppearance(body: THREE.Object3D, tip: THREE.Vector3, butt: THREE.Vector3) {
    if (this.options.liveEquipment) return;
    this.cueAppearance = { body, tip: tip.clone(), butt: butt.clone() };
    for (const player of this.players) {
      player.cueModel?.removeFromParent();
      player.cueModel = body.clone(true);
      this.group.add(player.cueModel);
    }
  }

  /** Final-camera occlusion check also covers AI action/pocket camera handoffs. */
  updateCameraVisibility(camera: THREE.Camera, target: THREE.Vector3, firstPersonSeat?: PlayerSeat) {
    const cameraPos = camera.getWorldPosition(new THREE.Vector3());
    const ray = target.clone().sub(cameraPos);
    const targetDistance = ray.length(); ray.normalize();
    for (const player of this.players) {
      if (player.firstPerson) {
        // Only the local shooter's face is suppressed, and only while this
        // camera is entering/leaving the eye position. Other heads stay intact.
        const eye = (player.human.model!.getObjectByName('LeftEye') ?? player.human.bones.head!)
          .getWorldPosition(new THREE.Vector3());
        const faceRadius = CFG.humanScale * 0.19 * this.group.getWorldScale(new THREE.Vector3()).x;
        player.firstPerson.setCamera(camera, player.seat === firstPersonSeat && cameraPos.distanceTo(eye) < faceRadius);
        continue;
      }
      const head = player.human.bones.head!.getWorldPosition(new THREE.Vector3());
      const offset = head.sub(cameraPos), along = offset.dot(ray);
      const scale = this.group.getWorldScale(new THREE.Vector3()).x;
      const radius = CFG.humanScale * 0.15 * scale;
      const blocksView = offset.length() < radius * 5 && along > -radius && along < targetDistance &&
        offset.clone().addScaledVector(ray, -along).length() < radius * 1.2;
      for (const mesh of player.headMeshes) mesh.visible = !(player.seat === firstPersonSeat || blocksView);
    }
  }

  update(dt: number, frame: PlayerFrame) {
    if (this.disposed || !Number.isFinite(dt) || dt < 0) return;
    this.group.visible = !frame.hidden;
    if (frame.hidden) { this.releaseCue(); this.eyeView = null; this.readyToShoot = false; this.walking = false; return; }
    const ball = this.toReference(frame.cueBall);
    const forward = frame.aimForward.clone().setY(0);
    if (!Number.isFinite(forward.lengthSq()) || forward.lengthSq() < 1e-8) { this.readyToShoot = false; return; }
    forward.normalize();
    const tableW = this.options.tableW / this.referenceScale;
    const tableL = this.options.tableL / this.referenceScale;
    const clothY = (this.options.clothY - this.options.floorY) / this.referenceScale;
    const railY = frame.bridgeRailY === undefined
      ? clothY + CFG.scale * .09 : (frame.bridgeRailY - this.options.floorY) / this.referenceScale;
    const count = frame.bridgeBounds ? frame.bridgeObstacles?.length ?? 0 : 0;
    for (let i = 0; i < count; i++) {
      const source = frame.bridgeObstacles![i];
      const obstacle = this.obstacles[i] ??= { position: new THREE.Vector3(), radius: 0 };
      this.toReference(source.position, obstacle.position);
      obstacle.radius = source.radius / this.referenceScale;
    }
    this.obstacles.length = count;
    const contactScene: HandContactScene | null = (this.options.realisticMovement || this.options.liveEquipment) && frame.bridgeBounds ? {
      clothY,
      railY,
      inner: { halfWidth: frame.bridgeBounds.halfWidth / this.referenceScale, halfLength: frame.bridgeBounds.halfLength / this.referenceScale },
      outer: { halfWidth: tableW / 2, halfLength: tableL / 2 },
      balls: this.obstacles
    } : null;
    const power = THREE.MathUtils.clamp(frame.power, 0, 1);
    const source = this.options.carryCue;
    const carryLength = source ? source.tip.distanceTo(source.butt) / this.referenceScale : 0;
    const shaftRadius = (frame.cueBall.y - this.options.clothY) * (.025 / .0525) / this.referenceScale;
    this.atTable = false;
    for (const player of this.players) {
      const active = player.seat === frame.activeSeat;
      let state = active ? frame.state : 'idle';
      const human = player.human;
      if (state === 'striking' && player.state !== 'striking') {
        player.shotBall.copy(ball);
        player.shotAim.copy(forward);
        if ((this.options.realisticMovement || player.carry) && (!this.options.liveEquipment || player.initialized)) {
          const bones = new Map<THREE.Bone, THREE.Quaternion>();
          human.modelRoot.traverse(object => {
            if ((object as THREE.Bone).isBone && !/right(arm|forearm|hand)/i.test(object.name)) bones.set(object as THREE.Bone, object.quaternion.clone());
          });
          player.strokePose = { position: human.modelRoot.position.clone(), bones };
        }
      }
      if (state !== 'striking') player.strokePose = undefined;
      const aim = state === 'striking' ? player.shotAim.clone() : forward.clone();
      const cueBall = state === 'striking' ? player.shotBall : ball;
      // Stand to the left of a right-handed shot. Compute the perimeter
      // intersection after moving the stance line so hips stay off the rail.
      const stanceBall = this.options.liveEquipment && active
        ? cueBall.clone().addScaledVector(new THREE.Vector3(aim.z, 0, -aim.x), .215 * CFG.humanScale)
        : cueBall;
      const rootTarget = active
        ? choosePoolRoyalStance(stanceBall, aim, tableW, tableL, Boolean(this.options.realisticMovement),
          this.options.liveEquipment === 'snooker' ? .98 * CFG.humanScale : CFG.desiredShootDistance)
        : new THREE.Vector3(
          (player.seat === 'A' ? -1 : 1) * (tableW / 2 + CFG.edgeMargin * 2),
          0, (player.seat === 'A' ? 1 : -1) * tableL * 0.36
        );
      if (!active) aim.copy(rootTarget).negate().setY(0).normalize();
      let stanceForward = aim;
      let bridgeRoll = 0;
      // When the pinky would overlap a parallel cushion, roll the palm
      // toward the thumb instead of lifting every finger above a low shaft.
      if (active && this.options.liveEquipment === 'pool' && contactScene) {
        const side = Math.abs(aim.x) < .16 && cueBall.x * aim.z > 0;
        const end = Math.abs(aim.z) < .16 && cueBall.z * aim.x < 0;
        if (side || end) {
          const edge = side ? contactScene.inner.halfWidth - Math.abs(cueBall.x)
            : contactScene.inner.halfLength - Math.abs(cueBall.z);
          bridgeRoll = .75 * (1 - THREE.MathUtils.smoothstep(edge / CFG.humanScale, .11, .16));
        }
      }
      // Near a long cushion a hand bridge is available from the side.
      // Walking to the end rail can put both hands beyond the cue butt.
      if (active && state !== 'idle' && this.options.liveEquipment && contactScene &&
          !frame.support && Math.abs(aim.x) < .16) {
        const pool = this.options.liveEquipment === 'pool';
        const edge = (contactScene.inner.halfWidth - Math.abs(cueBall.x)) / CFG.humanScale;
        const endReach = Math.abs(rootTarget.z - cueBall.z) / CFG.humanScale;
        if (edge <= HAND_BRIDGE_METRES && endReach > (pool ? 1.5 : 1.2)) {
          const side = Math.sign(cueBall.x);
          const bridgeSide = side * aim.z > 0;
          // Pool has a wider rail and a longer butt. Leave extra room for
          // the backswing when the shooting arm is on the cushion side.
          const setback = pool ? (bridgeSide ? 1.04 : 1.18) : 1;
          rootTarget.x = side * (tableW / 2 + .215 * CFG.humanScale);
          rootTarget.z = stanceBall.z - aim.z * setback * CFG.humanScale;
          // Turn the shoulders across the rail without rotating the cue.
          stanceForward = stanceBall.clone().sub(rootTarget).setY(0);
          stanceForward.x -= side * (pool ? .64 : .4) * CFG.humanScale;
          stanceForward.normalize();
          if (!pool && bridgeSide) bridgeRoll = .65 * (1 - THREE.MathUtils.smoothstep(edge, .1, .16));
        }
      }
      const yaw = Math.atan2(-stanceForward.x, -stanceForward.z);
      if (!player.initialized) {
        // A local GLB may arrive after the cue has already been addressed.
        // Start at that pose instead of showing a standing rig beside a floating cue.
        if (this.options.liveEquipment && state !== 'idle') {
          human.poseT = 1;
          human.settleT = 1;
        }
        human.root.position.copy(rootTarget);
        human.yaw = yaw;
        player.initialized = true;
        if (this.options.realisticMovement || player.carry) player.movement = createPoolRoyalMovement(rootTarget, yaw);
      }
      // A moving ball must not drag the standing shooter around the perimeter.
      if (active && state === "idle" && (player.movement || this.options.liveEquipment)) {
        rootTarget.copy(player.movement?.root ?? human.root.position);
      }
      // Keep the feet and shoulders facing the old shot while picking up
      // the handle. Turning while bent would swing the shaft through the chest.
      const adjusting = player.movement && player.carry && player.state === 'dragging' &&
        player.movement.root.distanceTo(rootTarget) < .07 * CFG.humanScale &&
        Math.abs(shortestPoolRoyalTurn(player.movement.yaw, yaw)) < .12;
      const pickingUp = !!player.carry && human.poseT > .12 && !adjusting;
      // Both live seats walk at a brisk pace. The gait follows distance so
      // accelerating between shots doesn't speed up the stroke or pickup.
      const motion = player.movement ? advancePoolRoyalMovement(player.movement, rootTarget, yaw,
        tableW, tableL, dt, human.poseT, state === 'striking' || pickingUp, this.options.liveEquipment ? LIVE_BILLIARD_WALK_PACE : 1) : undefined;
      if (player.movement && state === 'dragging' && !player.movement.settled && !adjusting) state = 'idle';
      // The 52-joint rigs need the usual knee bend on both tables to keep
      // their soles planted. Preserve Snooker's original player and camera.
      if (motion && this.options.liveEquipment === 'snooker' && !human.model?.userData.arenaDetail) {
        motion.pelvisDrop = 0;
      }
      if (motion && player.carry) {
        // A new shot may be on the opposite side. Lift with the previous
        // orientation before following the new walk route.
        if (state === 'idle' && player.carry.weight > 0) aim.copy(player.shotAim);
        else if (state === 'dragging') player.shotAim.copy(aim);
        motion.addressPhase = player.carry.advance(dt, state !== 'idle', state === 'striking');
      }
      const handRoot = motion?.root ?? rootTarget;
      const handYaw = motion?.yaw ?? yaw;
      let bridge = resolvePoolRoyalBridgeAnchor({ cueBall, aimForward: aim, clothY });
      let bridgeStyle: BridgeStyle = 'open';
      const idleRight = handRoot.clone().add(new THREE.Vector3(
        CFG.idleRightHandX, CFG.idleRightHandY, CFG.idleRightHandZ
      ).applyAxisAngle(THREE.Object3D.DEFAULT_UP, handYaw));
      const idleLeft = handRoot.clone().add(new THREE.Vector3(
        -0.18 * CFG.scale, 1.08 * CFG.scale, 0.03 * CFG.scale
      ).applyAxisAngle(THREE.Object3D.DEFAULT_UP, handYaw));
      const idleCue = cuePoseFromGrip(idleRight,
        CFG.idleCueDir.clone().applyAxisAngle(THREE.Object3D.DEFAULT_UP, handYaw),
        CFG.idleCueGripFromBack, this.cueAppearance
          ? this.cueAppearance.tip.distanceTo(this.cueAppearance.butt) / this.referenceScale : CFG.cueLength);
      let back = idleCue.back;
      let tip = idleCue.tip;
      if (state !== 'idle') {
        if (frame.cueBack && frame.cueTip) {
          // Inputs are read from the live cue after its existing stroke update.
          back = this.toReference(frame.cueBack);
          tip = this.toReference(frame.cueTip);
        } else {
          const pull = CFG.pullRange * (1 - Math.pow(1 - power, 3));
          const practice = state === 'dragging'
            ? Math.sin(frame.nowMs * 0.012) * 0.035 * CFG.scale * (0.25 + power * 0.75) : 0;
          const strikeT = THREE.MathUtils.clamp(human.strikeClock / CFG.strikeTime, 0, 1);
          const gap = state === 'dragging' ? CFG.idleGap + pull + practice
            : THREE.MathUtils.lerp(CFG.idleGap + pull, CFG.contactGap, 1 - Math.pow(1 - strikeT, 3));
          tip = cueBall.clone().addScaledVector(aim, -(CFG.ballR + gap));
          back = bridge.clone().addScaledVector(aim, 0.014 * CFG.scale)
            .add(new THREE.Vector3(0, CFG.bridgeCueLift, 0))
            .addScaledVector(aim, -(CFG.cueLength - CFG.bridgeDist - CFG.ballR - gap))
            .add(new THREE.Vector3(0, 0.024 * CFG.scale, 0));
        }
      }
      bridge = resolvePoolRoyalBridgeAnchor({ cueBall, aimForward: aim, cueTip: tip, clothY });
      // Turi's measured reach from the wrist to the extended fingertips
      // needs a larger gap to the white. Shift along the shaft before the
      // rail/obstacle checks. The table's rest grip still overrides this.
      if (this.options.liveEquipment && human.model?.userData.playerCharacterId === 'turi') {
        bridge.addScaledVector(aim, -0.07 * CFG.humanScale);
      }
      // The live skin-level solver moves along the actual shaft. The
      // legacy circular footprint can shift sideways and leave the cue unsupported.
      if (active && state !== 'idle' && frame.bridgeBounds && !contactScene) {
        const safety = resolveSafeBridgeAnchor(
          bridge,
          aim,
          this.obstacles,
          {
            halfWidth: frame.bridgeBounds.halfWidth / this.referenceScale,
            halfLength: frame.bridgeBounds.halfLength / this.referenceScale
          },
          CFG.humanScale * 0.12
        );
        bridge = safety.anchor;
        bridgeStyle = safety.style;
      } else if (contactScene && active && state !== 'idle') {
        // Approach the fully fanned pose before reaching the original 12 cm
        // clearance. Measure from the nearest ball's surface, not its centre.
        let clearance = Infinity;
        for (const ball of this.obstacles) {
          clearance = Math.min(clearance, bridge.distanceTo(ball.position) - ball.radius);
        }
        const metres = clearance / CFG.humanScale;
        if (metres <= .12) bridgeStyle = 'compact';
        else if (metres < .16) bridgeStyle = { fan: 1 - THREE.MathUtils.smoothstep(metres, .12, .16) };
      }
      // Use the cloth boundary, independent of decorative rail widths.
      // During a stroke cueBall and aim already refer to its frozen anchor.
      const reachProfile = resolveCueReachProfile({
        cueBall, aimForward: aim,
        tableW: contactScene ? 2 * contactScene.inner.halfWidth : tableW,
        tableL: contactScene ? 2 * contactScene.inner.halfLength : tableL,
        unitsPerMetre: CFG.humanScale
      });
      const equipment = player.reachEquipment;
      const support = active && state !== 'idle' ? frame.support : null;
      // The preview rest uses a centred body. At the live table its
      // handle must stay on the bridge side of the displaced shoulder.
      const handleRoot = equipment && this.options.liveEquipment
        ? rootTarget.clone().addScaledVector(new THREE.Vector3(aim.z, 0, -aim.x), .34 * CFG.humanScale)
        : rootTarget;
      const reachPose = equipment && active && state !== 'idle'
        ? poseCueReachEquipment(equipment, {
          cueBack: back,
          cueTip: tip,
          cueBall,
          aimForward: aim,
          rootTarget: handleRoot,
          clothY,
          profile: reachProfile,
          scale: CFG.scale
        })
        : support?.restGrip && support.restDirection
          ? { restGrip: this.toReference(support.restGrip), restDirection: support.restDirection.clone().normalize() }
          : null;
      if (!reachPose && equipment) hideCueReachEquipment(equipment);
      const supportMode = reachPose ? 'mechanical-rest' : 'hand';
      if (reachPose) bridge = reachPose.restGrip;
      const extension = support?.extensionRear && frame.cueBack
        ? frame.cueBack.distanceTo(support.extensionRear) / this.referenceScale
        : equipment && reachPose ? reachProfile.extensionLength : 0;
      const rearGripOffset = extension * 0.32;
      const rearGrip = state === 'idle' ? undefined : resolvePoolRoyalRearGrip(back, tip, rearGripOffset);
      this.solverScene.add(human.modelRoot);
      this.solverScene.updateMatrixWorld(true);
      // Save the corrected contact (including any slide around a ball)
      // before the base animation resets the skeleton for pickup.
      if (state === 'idle' && player.state !== 'idle' && human.poseT === 1) player.bridgeMotion?.capture();
      updateHumanPose(human, Math.min(dt, 0.033), state, rootTarget, stanceForward, bridge,
        idleRight, idleLeft, back, tip, active ? power : 0, clothY, supportMode,
        reachPose?.restDirection, rearGripOffset, rearGrip, motion);
      const lifting = state === 'idle' && player.carry && player.carry.weight > 0;
      const slope = lifting ? player.lastSlope ?? 0 : (back.y - tip.y) / Math.max(.001, back.distanceTo(tip));
      const raised = lifting ? player.lastRest : !!reachPose;
      if (state !== 'idle' && !player.strokePose) {
        player.lastSlope = slope;
        player.lastRest = raised;
      }
      const bridgeMotion = player.bridgeMotion;
      if (this.options.liveEquipment && raised && !player.strokePose) {
        clearRaisedHandle(human, aim, slope);
        if (reachPose && (!bridgeMotion || human.poseT > .1)) {
          // Fit the final closed grip before blending the wrist in world
          // space. The table removes its rest as soon as the shot ends.
          // Use the displayed pole. Snooker supplies its own table-space
          // handle, while Pool builds the rest in the detached rig space.
          const radius = equipment?.restPole.scale.x ?? (support?.restRadius && support.restRadius > 0
            ? support.restRadius / this.referenceScale : .011 * CFG.scale);
          const contact = player.restHand?.(reachPose.restGrip, reachPose.restDirection,
            radius, bridgeMotion ? 1 : undefined);
          if (bridgeMotion && contact) {
            bridgeMotion.restPole = contact.restPole;
            if (human.poseT < 1) bridgeMotion.capture();
          }
        }
      }
      if (player.strokePose) {
        human.modelRoot.position.copy(player.strokePose.position);
        player.strokePose.bones.forEach((rotation, bone) => bone.quaternion.copy(rotation));
        human.modelRoot.updateMatrixWorld(true);
      } else {
        // Check the heel as well as the nominal cue channel. A flat cloth
        // bridge cannot fit when the heel would sink into a cushion.
        const heel = .105 * CFG.humanScale;
        const onRail = contactScene && (Math.abs(bridge.x - heel * aim.x) >= contactScene.inner.halfWidth ||
          Math.abs(bridge.z - heel * aim.z) >= contactScene.inner.halfLength);
        if (bridgeMotion && !raised) bridgeMotion.restPole = undefined;
        if (!raised) refinePoolRoyalBridge(human, bridge, aim, clothY, bridgeStyle,
          (this.options.realisticMovement || this.options.liveEquipment) && state !== 'idle'
            ? { back, tip, bridgeRoll, radius: (frame.cueRadius ?? (frame.cueBall.y - this.options.clothY) * 0.243) / this.referenceScale }
            : undefined,
          this.options.liveEquipment ? THREE.MathUtils.clamp(.115 + slope * 1.5, .115, .52) : 0,
          onRail && this.options.liveEquipment ? contactScene.railY : clothY, bridgeMotion);
        if (player.feet && player.movement) player.planted = plantPoolRoyalFeet(human, player.feet, player.movement, dt, false);
        if (player.movement && (!bridgeMotion || human.poseT < 1)) {
          relaxPoolRoyalFreeArm(human, player.movement, bridgeMotion);
        }
        if (player.movement && player.walk) player.walk.update(player.movement, Math.min(dt, .05));
      }
      player.handClear = true;
      // Snooker's table-owned rest has already cleared the rails and balls.
      // A second hand correction here would move the wrist off its handle.
      if (active && contactScene && human.poseT > 0.05 && !(support && reachPose)) {
        player.handClear = protectPoolRoyalBridge(human, contactScene, aim, !player.strokePose && !reachPose,
          bridgeMotion?.restPole);
      }
      if (rearGrip && (player.grip || player.carry)) {
        const axis = tip.clone().sub(back);
        const length = axis.length();
        axis.normalize();
        // Follow the handle, not the tapered joint. Use the actual end
        // of the extension when present on the host Snooker table.
        const end = support?.extensionRear
          ? this.toReference(support.extensionRear)
          : back.clone().addScaledVector(axis, -extension);
        // Move the hand toward the butt when the Pool cue climbs over
        // the rail. Otherwise the wrist folds up against the shoulder.
        const lift = this.options.liveEquipment === 'pool' && reachPose
          ? THREE.MathUtils.smoothstep(slope, .07, .22) : 0;
        // The unextended Snooker shaft ends closer to the ball. Gripping
        // too far up this handle forces the forearm back onto the biceps.
        const shortHandle = this.options.liveEquipment === 'snooker' && !support?.extensionRear;
        const inset = shortHandle ? .14 : .3 - .08 * lift;
        const hold = end.addScaledVector(axis, Math.min(length * .26, inset * CFG.humanScale));
        // Same rear cylinder radius as createPoolRoyalCue, scaled to
        // the host ball. The tip radius is smaller than the handle.
        if (player.carry) {
          player.carry.update(handRoot, handYaw, human.walkT, motion?.speed ?? 0,
            carryLength, shaftRadius, railY, player.grip, { hold, axis, back, extension, striking: state === 'striking' });
        } else player.grip?.(hold, axis, shaftRadius);
      } else if (player.carry) {
        player.carry.update(handRoot, handYaw, human.walkT, motion?.speed ?? 0,
          carryLength, shaftRadius, railY, player.grip);
      } else if (motion && ((rearGrip && human.poseT > 0.9) || human.poseT < 0.05)) {
        const wristRotation = human.bones.rightHand!.getWorldQuaternion(new THREE.Quaternion()).normalize();
        const wrist = (rearGrip ?? idleRight).clone().sub(CFG.rightHandCueSocketLocal.clone().applyQuaternion(wristRotation));
        settlePoolRoyalRearGrip(human, wrist, aim);
      }
      if (this.options.liveEquipment) followIdleBall(human, ball, player.gaze, dt, state === "idle");
      this.group.add(human.modelRoot);
      if (player.cue) {
        setCuePose(player.cue, back, tip);
        // While aiming, the gameplay cue is the visible cue; the parked player
        // continues to hold the original upright reference cue.
        player.cue.group.visible = state === 'idle' || !(frame.cueBack && frame.cueTip);
        if (player.cueModel && this.cueAppearance) {
          posePoolRoyalCue(player.cueModel, back, tip, this.cueAppearance.tip, this.cueAppearance.butt);
          player.cueModel.visible = player.cue.group.visible;
          player.cue.group.visible = false;
        }
      }
      if (player.carry) {
        const addressed = active && state !== 'idle' && player.carry.weight === 1;
        this.holders?.show(player.seat, player.carry, addressed);
        if (player.reachEquipment && !addressed) hideCueReachEquipment(player.reachEquipment);
        if (addressed) this.atTable = true;
      }
      player.state = state;
    }
    this.holders?.address(this.atTable ? frame.activeSeat : null);
    const shooter = this.players.find(player => player.seat === frame.activeSeat);
    this.walking = Boolean(shooter?.movement && !shooter.movement.settled);
    this.readyToShoot = Boolean(shooter && (!shooter.carry || this.atTable) && (!shooter.movement ||
      (shooter.movement?.settled && shooter.planted && shooter.handClear && shooter.human.poseT > 0.98)));
    this.eyeView = shooter && frame.state !== 'idle'
      ? poolRoyalEyeView(shooter.human, this.group,
        frame.state === 'striking'
          ? shooter.shotBall.clone().multiplyScalar(this.referenceScale).add(new THREE.Vector3(0, this.options.floorY, 0))
          : frame.cueBall,
        frame.state === 'striking' ? shooter.shotAim : forward,
        Math.max(0.01, frame.cueBall.y - this.options.clothY), Boolean(this.options.realisticMovement || this.options.exactEyeCamera)) : null;
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.opponent?.cancel();
    this.eyeView = null;
    this.readyToShoot = false;
    this.walking = false;
    // The gameplay cue owns shared geometry/materials; do not dispose its copies here.
    for (const player of this.players) {
      player.cueModel?.removeFromParent();
      player.firstPerson?.dispose();
    }
    this.holders?.dispose();
    this.holders = undefined;
    this.cueAppearance = null;
    disposeResources(this.group);
    this.group.removeFromParent();
    this.group.clear();
    this.solverScene.clear();
    this.players.length = 0;
  }
}
