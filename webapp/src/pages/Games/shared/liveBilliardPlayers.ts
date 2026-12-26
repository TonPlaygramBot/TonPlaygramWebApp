import * as THREE from 'three';
import type { PlayerFrame, PlayerSeat, PoolRoyalHumanPlayers } from './PoolRoyalHumanPlayers.ts';
import { TURI_MODEL_URL } from '../../../config/playerCharacter.js';

type Table = {
  game: 'pool' | 'snooker';
  initialSeat?: PlayerSeat;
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
  support?: PlayerFrame['support'];
};

/** Render-only attachment. The table, the cue, ball positions and the shot
 * anchor all use table-local coordinates. Never push a pose back into the shot. */
export function createLiveBilliardPlayers(table: THREE.Object3D, setup: Table) {
  let players: PoolRoyalHumanPlayers | undefined;
  let owner: PlayerSeat | undefined;
  let generation = 0;
  let ready = false;
  let previous = 0;
  let disposed = false;
  const { cueStick, ballY, ballR, cueRadius, game } = setup;
  const bounds = { halfWidth: setup.playW / 2, halfLength: setup.playL / 2 };
  const ball = new THREE.Vector3(), tip = new THREE.Vector3(), back = new THREE.Vector3();
  const direction = new THREE.Vector3(), target = new THREE.Vector3();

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
    if (players) players.group.visible = false;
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
      const next = new PoolRoyalHumanPlayers(table, {
        floorY: setup.floorY, clothY: setup.clothY,
        tableW: setup.tableW, tableL: setup.tableL,
        // The longer snooker bed should not stretch its players. Match the
        // standing height to the floor-to-cloth ratio of the pool rig.
        targetHeight: game === 'snooker' ? (setup.clothY - setup.floorY) * 1.88 : undefined,
        renderer: setup.renderer, localPlayer: { seat, modelUrl: TURI_MODEL_URL },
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

  function draw(frame: Frame) {
    if (disposed) return;
    if (frame.localSeat !== owner) void load(frame.localSeat);
    if (!players || !ready) return;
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
      const dt = previous ? THREE.MathUtils.clamp((now - previous) / 1000, 0, .05) : 1 / 30;
      previous = now;
      const state = frame.placing || !cueStick.visible ? 'idle' : striking ? 'striking' : 'dragging';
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
      players.updateCameraVisibility(camera, table.localToWorld(target.copy(ball)), frame.localSeat);
    } catch (error) {
      fail(error);
    }
  }
  // Begin loading alongside the table. The opening break never waits on a download.
  if (setup.initialSeat) void load(setup.initialSeat);
  return {
    draw, hide, disable,
    get players() { return ready && players?.group.visible ? players.players : undefined; },
    get readyToShoot() { return Boolean(players?.readyToShoot); },
    dispose() { disposed = true; disable(); }
  };
}
