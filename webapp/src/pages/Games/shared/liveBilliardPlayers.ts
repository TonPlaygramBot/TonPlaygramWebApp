import { applyBilliardPlayerView, royalCueLineView } from './royalCameraControls.ts';
import * as THREE from 'three';
import type { PlayerFrame, PlayerSeat, PoolRoyalHumanPlayers } from './PoolRoyalHumanPlayers.ts';
import { selectedPlayerUrl } from '../../../games/tiranastreets-november/playerCatalog.mjs';

type AddressRequest = {
  seat: PlayerSeat;
  deadline: number;
  last?: { root: THREE.Vector3; yaw: number; weight: number; pose: number };
  frames?: number;
};

type Table = {
  game: 'pool' | 'snooker';
  initialSeat?: PlayerSeat;
  detailedOpponent?: { current: boolean };
  floorY: number; clothY: number; railY: number;
  tableW: number; tableL: number; playW: number; playL: number;
  ballY: number; ballR: number; cueRadius: number;
  cueStick: THREE.Object3D; cueTipLocal: THREE.Vector3; cueButtLocal: THREE.Vector3;
  renderer: THREE.WebGLRenderer;
};
type Ball = { active: boolean; pos: { x: number; y: number }; lift?: number };
type Frame = {
  activeSeat: PlayerSeat;
  localSeat: PlayerSeat;
  camera: THREE.Camera;
  now: number;
  cue: Ball;
  balls: Ball[];
  anchor: THREE.Vector3;
  striking: boolean;
  placing?: boolean;
  power: number;
  hidden: boolean;
  protectAim?: boolean;
  playerHeight?: number;
  support?: PlayerFrame['support'];
};

// A shallow player lens can end up behind the back of Turi's head or
// directly in the butt of a raised cue. Lift only the displayed camera.
// Rotate by the change in pitch to leave the white at the same screen height.
export function clearPoolSightline(source: THREE.PerspectiveCamera, lens: THREE.PerspectiveCamera,
  ball: THREE.Vector3, eye: THREE.Vector3, rear: THREE.Vector3, radius: number, elbow?: THREE.Vector3) {
  const dx = source.position.x - ball.x, dz = source.position.z - ball.z;
  const distance = Math.hypot(dx, dz);
  if (distance < 6 * radius || source.position.y < ball.y) return null;
  const along = (p: THREE.Vector3) => ((p.x - ball.x) * dx + (p.z - ball.z) * dz) / distance;
  const across = (p: THREE.Vector3) => Math.abs((p.x - ball.x) * dz - (p.z - ball.z) * dx) / distance;
  const shaft = along(rear);
  const offset = across(rear) / radius;
  // During the first aim and quick turns the cue can lead the camera.
  // Outside the normal shaft corridor only the actual elbow may lift
  // the view. Fade that protection out before an oblique user view.
  const aligned = offset <= 3;
  if (shaft < 6 * radius || distance > 2.2 * shaft || (!aligned && (!elbow || offset >= 7))) return null;
  const head = along(eye), height = source.position.y - ball.y;
  const clearance = (p: THREE.Vector3, depth: number, margin: number) =>
    (p.y - ball.y + margin) * distance / depth + .22 * Math.max(0, distance - depth);
  let required = aligned ? clearance(rear, shaft, 2.5 * radius) : height;
  if (aligned && head > 6 * radius && head < distance + 4 * radius && across(eye) < 5 * radius) {
    required = Math.max(required, clearance(eye, head, 5 * radius));
  }
  // On a steep break the head sits off-axis but the shooting elbow can
  // rise directly between the camera and the white. Use the live joint:
  // a fixed eye margin would lift even an unobstructed side-on view.
  if (elbow) {
    const depth = along(elbow);
    const proximity = Math.max(
      THREE.MathUtils.smoothstep(across(elbow) / radius, 2.5, 4),
      THREE.MathUtils.smoothstep(offset, 5, 7)
    );
    if (depth > 6 * radius && depth < distance + 4 * radius && proximity < 1) {
      const arm = clearance(elbow, depth, 4 * radius);
      required = THREE.MathUtils.lerp(Math.max(required, arm), required, proximity);
    }
  }
  if (!(required > height)) return null;
  lens.copy(source, false);
  lens.position.y = ball.y + required;
  lens.rotateX(Math.atan2(height, distance) - Math.atan2(required, distance));
  lens.updateMatrixWorld(true);
  return lens;
}

// Lifting a shallow shot can put the far rail above a short landscape
// viewport. Dolly along the white's ray so the contact pixel, angle and
// projection survive captureRoyalPlayerView and the release camera handoff.
export function fitPoolAimRails(lens: THREE.PerspectiveCamera, ball: THREE.Vector3,
  tableWorld: THREE.Matrix4, size: Pick<Table, 'tableW' | 'tableL' | 'playW' | 'playL' | 'railY' | 'ballY' | 'ballR'>,
  point = new THREE.Vector3()) {
  if (lens.aspect <= 1 || lens.view?.enabled) return;
  // On the seven-foot table tableL stops at the cushion, unlike tableW.
  const rim = Math.max(0, size.tableW - size.playW);
  const halfLength = Math.max(size.tableL, size.playL + rim) / 2;
  const height = Math.max(size.railY, size.ballY + size.ballR);
  // In view space, y * focal + z * limit is positive above the top
  // margin (4%). This plane test works even on corners behind the lens.
  const focal = lens.projectionMatrix.elements[5], limit = .92;
  let excess = 0;
  for (let corner = 0; corner < 4; corner++) {
    point.set(corner & 1 ? size.tableW / 2 : -size.tableW / 2, height,
      corner & 2 ? halfLength : -halfLength)
      .applyMatrix4(tableWorld).applyMatrix4(lens.matrixWorldInverse);
    excess = Math.max(excess, point.y * focal + point.z * limit);
  }
  if (excess <= 0) return;
  point.copy(ball).applyMatrix4(lens.matrixWorldInverse);
  const room = -(point.y * focal + point.z * limit);
  if (room <= 0) return;
  // Limit the pullback so an unusually close aim still leaves a playable ball.
  lens.position.lerp(ball, -Math.min(.9, excess / room));
  lens.updateMatrixWorld(true);
}

// Open up the automatic aim view during the walk. Rotate the whole
// camera-to-white ray, including the camera orientation, around the white.
// The ball keeps its exact touch pixel even with a non-centred mobile lens.
export function frameBilliardApproach(source: THREE.PerspectiveCamera, lens: THREE.PerspectiveCamera,
  ball: THREE.Vector3, width: number, weight: number) {
  if (source !== lens) lens.copy(source, false);
  const arm = lens.position.sub(ball);
  const span = arm.length();
  const horizontal = Math.hypot(arm.x, arm.z);
  if (horizontal > 1e-6 && span > 0) {
    const amount = 1 - THREE.MathUtils.smoothstep(weight, .36, 1);
    const elevation = Math.atan2(arm.y, horizontal);
    const axis = new THREE.Vector3(-arm.z / horizontal, 0, arm.x / horizontal);
    const lift = new THREE.Quaternion().setFromAxisAngle(axis, Math.max(0, 1.01 - elevation) * amount);
    arm.applyQuaternion(lift).setLength(span + Math.max(0, width * 1.86 - span) * amount);
    lens.quaternion.premultiply(lift);
  }
  arm.add(ball);
  lens.updateMatrixWorld(true);
  return lens;
}

/** Render-only attachment. The table, the cue, ball positions and the shot
 * anchor all use table-local coordinates. Never push a pose back into the shot. */
export function createLiveBilliardPlayers(table: THREE.Object3D, setup: Table) {
  let players: PoolRoyalHumanPlayers | undefined;
  let owner: PlayerSeat | undefined;
  let generation = 0;
  let ready = false;
  let previous = 0;
  let disposed = false;
  let opponentRequested = false;
  const { cueStick, ballY, ballR, cueRadius, game } = setup;
  const bounds = { halfWidth: setup.playW / 2, halfLength: setup.playL / 2 };
  const ball = new THREE.Vector3(), tip = new THREE.Vector3(), back = new THREE.Vector3();
  const direction = new THREE.Vector3(), target = new THREE.Vector3();
  const eye = new THREE.Vector3(), rear = new THREE.Vector3(), elbow = new THREE.Vector3(), lens = new THREE.PerspectiveCamera();

  const playerLens = new THREE.PerspectiveCamera();
  const cueLength = setup.cueTipLocal.distanceTo(setup.cueButtLocal);

  // Reuse active obstacle records across strokes on the same table.
  const obstacles: NonNullable<PlayerFrame['bridgeObstacles']> = [];

  function clear() {
    generation++;
    players?.dispose();
    players = undefined;
    ready = false;
    previous = 0;
  }

  function disable() {
    if (owner) clear();
    owner = undefined;
  }

  function hide() {
    if (players) { players.group.visible = false; players.releaseCue(); }
    previous = 0;
  }

  function fail(error: unknown) {
    clear();
    console.warn('3D players unavailable for this table.', error);
  }

  async function load(seat: PlayerSeat) {
    clear();
    owner = seat;
    const request = generation;
    try {
      const { PoolRoyalHumanPlayers } = await import('./PoolRoyalHumanPlayers.ts');
      if (request !== generation) return;
      // One optional source for the lifetime of this table, even after
      // disabling/re-enabling players, cancellation or a local seat change.
      const detailedOpponent = !opponentRequested && setup.detailedOpponent?.current;
      if (detailedOpponent) opponentRequested = true;
      const next = new PoolRoyalHumanPlayers(table, {
        detailedOpponent,
        floorY: setup.floorY, clothY: setup.clothY,
        tableW: setup.tableW, tableL: setup.tableL,
        // The longer snooker bed should not stretch its players. Match the
        // standing height to the floor-to-cloth ratio of the pool rig.
        targetHeight: game === 'snooker' ? (setup.clothY - setup.floorY) * 1.88 : undefined,
        renderer: setup.renderer, localPlayer: { seat, modelUrl: selectedPlayerUrl() },
        carryCue: { stick: cueStick, tip: setup.cueTipLocal, butt: setup.cueButtLocal },
        liveEquipment: game, realisticMovement: game === 'pool', exactEyeCamera: true,
        onError: error => console.warn('3D player model unavailable.', error)
      });
      players = next;
      next.group.visible = false;
      const loaded = await next.ready;
      if (request === generation) ready = loaded;
    } catch (error) {
      if (request === generation) fail(error);
    }
  }

  function waitingView(camera: THREE.PerspectiveCamera, height: number, lowering = 0) {
    const sight = royalCueLineView(ball, direction, cueLength, ballR, players?.eyeView?.position, lowering);
    const view = applyBilliardPlayerView(camera, playerLens, table, sight, height);
    fitPoolAimRails(view, target, table.matrixWorld, setup, rear);
    return view;
  }

  function draw(frame: Frame) {
    if (disposed) return;
    if (frame.localSeat !== owner) void load(frame.localSeat);
    if (frame.hidden || (!frame.cue?.active && !frame.striking) ||
        (frame.activeSeat !== 'A' && frame.activeSeat !== 'B')) return hide();
    try {
      const { now, striking, activeSeat, camera } = frame;
      if (striking) ball.copy(frame.anchor).setY(ballY);
      else ball.set(frame.cue.pos.x, ballY, frame.cue.pos.y);
      // Use the final rendered endpoints including lift, side spin and pullback.
      tip.copy(setup.cueTipLocal).multiply(cueStick.scale).applyQuaternion(cueStick.quaternion).add(cueStick.position);
      back.copy(setup.cueButtLocal).multiply(cueStick.scale).applyQuaternion(cueStick.quaternion).add(cueStick.position);
      direction.subVectors(tip, back).setY(0).normalize();
      const state = frame.placing || !cueStick.visible ? 'idle' : striking ? 'striking' : 'dragging';
      const localAim = frame.protectAim && activeSeat === frame.localSeat &&
        state === 'dragging' && (camera as THREE.PerspectiveCamera).isPerspectiveCamera;
      table.localToWorld(target.copy(ball));
      if (!players || !ready) {
        if (localAim && frame.playerHeight !== undefined && frame.playerHeight < 1)
          return waitingView(camera as THREE.PerspectiveCamera, frame.playerHeight);
        return;
      }
      const dt = previous ? THREE.MathUtils.clamp((now - previous) / 1000, 0, .05) : 1 / 30;
      previous = now;
      let count = 0;
      for (const b of frame.balls) {
        if (!b.active) continue;
        const obstacle = obstacles[count] ??= { position: new THREE.Vector3(), radius: ballR };
        obstacle.position.set(b.pos.x, ballY + (b.lift ?? 0), b.pos.y);
        count++;
      }
      obstacles.length = count;
      players.update(dt, {
        activeSeat, state, cueBall: ball, aimForward: direction, nowMs: now,
        power: frame.power, cueBack: back, cueTip: tip, cueRadius, support: frame.support,
        bridgeBounds: bounds, bridgeRailY: setup.railY,
        bridgeObstacles: obstacles
      });
      let corrected: THREE.PerspectiveCamera | null = null;
      if (localAim) {
        const shooter = players.players.find(player => player.seat === activeSeat);
        const eyes = shooter?.human.model?.getObjectByName('LeftEye');
        // A walking head is not a sightline. Keep the cue ball on the player's
        // selected line immediately, then hand back to the planted eye pose.
        // protectAim already excludes manual, replay, AI and placement views.
        if (!players.atTable && frame.playerHeight !== undefined && frame.playerHeight < 1) {
          const lowering = shooter?.state === 'dragging' && shooter.movement?.settled
            ? shooter.carry?.weight : 0;
          corrected = waitingView(camera as THREE.PerspectiveCamera, frame.playerHeight, lowering);
        } else if (eyes && shooter && (players.atTable || frame.playerHeight === undefined)) {
          if (!players.eyeView || frame.playerHeight !== 0) {
            eyes.getWorldPosition(eye);
            const scale = table.getWorldScale(rear).x;
            corrected = clearPoolSightline(camera as THREE.PerspectiveCamera, lens, target, eye,
              table.localToWorld(rear.copy(back)), ballR * scale,
              shooter?.human.bones.rightLowerArm?.getWorldPosition(elbow));
            if (!players.atTable && shooter.carry) {
              corrected = frameBilliardApproach(corrected ?? camera as THREE.PerspectiveCamera,
                lens, target, setup.tableW * scale, shooter.carry.weight);
            }
            if (corrected) fitPoolAimRails(corrected, target, table.matrixWorld, setup, rear);
          }
          if (players.eyeView && frame.playerHeight !== undefined && frame.playerHeight < 1) {
            corrected = applyBilliardPlayerView(corrected ?? camera as THREE.PerspectiveCamera,
              playerLens, table, players.eyeView, frame.playerHeight, ball, direction, shooter.carry?.weight);
          }
        }
      }
      players.updateCameraVisibility(corrected ?? camera, target, frame.localSeat);
      return corrected;
    } catch (error) {
      fail(error);
    }
  }
  // Begin loading alongside the table. The opening break never waits on a download.
  if (setup.initialSeat) void load(setup.initialSeat);
  return {
    draw, hide, disable,
    // A full walk around the long rail takes more than the short fallback
    // used when the character stalls. Renew only on actual movement, with a
    // separate bound for a path that oscillates without ever settling.
    extendAddress(request: AddressRequest) {
      const actor = players?.players.find(p => p.seat === request.seat);
      if (!ready || !players?.group.visible || !actor?.movement || !actor.carry) return;
      const { root, yaw } = actor.movement;
      const weight = actor.carry.weight, pose = actor.human.poseT;
      request.frames = (request.frames ?? 0) + 1;
      if (request.frames > 900) return;
      const last = request.last;
      if (!last || root.distanceToSquared(last.root) > 1e-6 ||
          Math.abs(yaw - last.yaw) > .002 || Math.abs(weight - last.weight) > .002 ||
          Math.abs(pose - last.pose) > .002) {
        request.last = { root: last?.root.copy(root) ?? root.clone(), yaw, weight, pose };
        request.deadline = performance.now() + 650;
      }
    },
    get actorsLoaded() { return ready && players?.players.length === 2; },
    // A release may race a replay handoff, a placement or a new aim between
    // rendered frames. Validate the pose actually drawn for this visit.
    addressedFor(seat: PlayerSeat, pos: {x: number; y: number}, aim: {x: number; y: number}) {
      if (!ready || !players || players.players.length !== 2) return true;
      if (!players.group.visible || !players.atTable || !players.readyToShoot ||
          !players.players.some(p => p.seat === seat && p.state === 'dragging')) return false;
      const length = Math.hypot(aim.x, aim.y);
      return length > 1e-6 && Math.hypot(ball.x - pos.x, ball.z - pos.y) <= ballR * .001 &&
        direction.x * aim.x + direction.z * aim.y >= length * Math.cos(Math.PI / 360);
    },
    get players() { return ready && players?.group.visible ? players.players : undefined; },
    get atTable() { return !ready || !players?.group.visible || players.atTable; },
    get readyToShoot() { return Boolean(players?.readyToShoot); },
    dispose() { disposed = true; disable(); }
  };
}
