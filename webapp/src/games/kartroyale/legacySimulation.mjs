import {gradeAcceleration} from '../tirana-east/cityTerrain.mjs';
import {rushTumbling} from './rocketRush.mjs';
import { initializeRaceItems, shouldAIUseRaceItem, stepRaceItems } from './raceItems.mjs';
import {KART_LENGTH, kartBodyWidth, kartPassingRoom} from './racingDimensions.mjs';
import { stepDrift, stepBoostPads, stepSlipstream } from './arcadeRules.mjs';
import {KARTS,defaultKartForSlot} from './vehicleCatalog.mjs';
import {localBattleRival,localTrackRival,rivalRampApproach,rivalDefensiveSide,rivalAllowsBoost,rivalMayStartPass,rivalCornerCorrection} from './localRaceRivals.mjs';
import {CIRCUIT_PACE,circuitPower,circuitSteering} from './circuitDrive.mjs';
import {rivalPace} from './rivalPace.mjs';
import {PASS_SECONDS,planRacecraft,aiRecoveryPose,planLocalRecoveries} from './racecraft.mjs';
import {createRaceTelemetry,recordTimingGate,stepRaceTelemetry} from './raceTelemetry.mjs';
export {KARTS};
import { TIRANA_ROUTES } from './tirana-routes.mjs';
import { resolveWallContact, resolveKartContact, damageRacer } from './collisions.mjs';
import { resampleCircuit } from './grandRouteCore.mjs';
import { circuitDistance, pointAhead, cornerSpeedLimit, sampleCircuitDistance } from './circuitMetrics.mjs';
import { roadBumps, resetSuspension, stepSuspension } from './roadFeel.mjs';
import { drivePedals } from './drivePedals.mjs';
import { resetJump, stepJumps } from './jumpRamps.mjs';
import { surfaceGrip } from './racingSurface.mjs';
export { damageRacer };
export const STEP = 1 / 60,
  LAPS = 3;
export const RACING_PACE = Object.freeze({cruise:31,turbo:41});
export const AI_PACE = Object.freeze({rookie:.9,street:1,pro:1.04});
export const COLORS = [
  '#baff29',
  '#44caff',
  '#ff679d',
  '#a98aff',
  '#ffb64d',
  '#f3f6f2'
];
export const RACE_LIMIT = 1500;
export const normalizeKart = (id) =>
  KARTS.some((k) => k.id === id) ? id : 'apex';
export function equipKart(r, id) {
  const kartId=normalizeKart(id), kart=KARTS.find(k=>k.id===kartId);
  r.bodyLength=KART_LENGTH;
  r.bodyWidth=kartBodyWidth(kartId);
  r.kartId=kartId; r.shieldMax=kart.shield; r.shield=kart.shield;
  r.ammunition=kart.ammunition; r.fireCooldown=0;
  return r;
}
export const TRACK_ALIASES = {
  harbor: 'skanderbeg',
  neon: 'blloku',
  canyon: 'lana',
  alpine: 'pyramid',
  coast: 'stadium',
  // Retired selections migrate saves to explicit city circuits, not fake rural copies.
  farke: 'pyramid',
  surrel: 'skanderbeg',
  liqeni: 'stadium'
};
export const normalizeTrack = (id) => TRACK_ALIASES[id] || id;
export const TRACKS = [
  {
    id: 'skanderbeg',
    name: 'Skënderbej Circuit',
    district: 'TIRANA · CITY CENTRE',
    accent: '#ed3f45'
  },
  {
    id: 'blloku',
    name: 'Blloku Sprint',
    district: 'TIRANA · BLLOKU',
    accent: '#ffd26f'
  },
  {
    id: 'lana',
    name: 'Lana Riverside',
    district: 'TIRANA · LANA',
    accent: '#5de1d4'
  },
  {
    id: 'pyramid',
    name: 'Pyramid Loop',
    district: 'TIRANA · PIRAMIDA',
    accent: '#bece54'
  },
  {
    id: 'stadium',
    name: 'Nënë Tereza Run',
    district: 'TIRANA · SHESHI ITALIA',
    accent: '#7dcaff'
  }
].map((config) => ({
  ...config,
  // A full five-lane event ribbon gives the larger vehicles believable room
  // while preserving every mapped Tirana street centreline coordinate.
  width: 20,
  sky: '#adc8d2',
  ground: '#a6a58e',
  ...TIRANA_ROUTES.find((r) => r.id === config.id)
}));
export const CUPS = [
  {
    name: 'Rookie Cup',
    track: 'skanderbeg',
    difficulty: 'rookie',
    target: 3,
    reward: 150
  },
  {
    name: 'Street Cup',
    track: 'blloku',
    difficulty: 'street',
    target: 3,
    reward: 250
  },
  {
    name: 'Royale Cup',
    track: 'lana',
    difficulty: 'pro',
    target: 1,
    reward: 500
  }
];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cache = new Map();
export function makeTrack(id = 'skanderbeg') {
  id = normalizeTrack(id);
  const config = TRACKS.find((t) => t.id === id) || TRACKS[0];
  if (cache.has(config.id)) return cache.get(config.id);
  // Retain every mapped corner exactly. The previous two-pass corner cutting
  // visibly rounded Tirana intersections and could move the racing line away
  // from the checked-in road centreline.
  const { points, length } = resampleCircuit(config.points, 360);
  const xs = points.map((p) => p.x),
    zs = points.map((p) => p.z);
  const bounds = [
    Math.min(...xs),
    Math.min(...zs),
    Math.max(...xs),
    Math.max(...zs)
  ];
  const result = {
    ...config,
    points,
    length,
    bounds,
    center: { x: (bounds[0] + bounds[2]) / 2, z: (bounds[1] + bounds[3]) / 2 },
    x: (bounds[2] - bounds[0]) / 2,
    z: (bounds[3] - bounds[1]) / 2,
    bend: 0
  };
  cache.set(config.id, result);
  return result;
}
export function nearestPoint(track, x, z, hint) {
  let best = { index: 0, distance: Infinity, lane: 0, x: 0, z: 0, yaw: 0 },
    distanceSq = Infinity;
  const count=track.points.length;
  const local=Number.isInteger(hint)&&hint>=0&&hint<count;
  const window=Math.min(24,Math.floor((count-1)/2));
  for (let step = 0; step < (local?window*2+1:count); step++) {
    const i=local?(hint-window+step+count)%count:step;
    const p = track.points[i],
      q = track.points[(i + 1) % track.points.length],
      dx = q.x - p.x,
      dz = q.z - p.z;
    const u = clamp(
      ((x - p.x) * dx + (z - p.z) * dz) / (dx * dx + dz * dz || 1),
      0,
      1
    );
    const px = p.x + dx * u,
      pz = p.z + dz * u,
      d = (x - px) ** 2 + (z - pz) ** 2;
    if (d < distanceSq) {
      distanceSq = d;
      best = {
        index: i,
        width: (p.width ?? track.width) + ((q.width ?? track.width) - (p.width ?? track.width)) * u,
        distance: Math.sqrt(d),
        lane: (x - px) * -Math.cos(p.yaw) + (z - pz) * Math.sin(p.yaw),
        x: px,
        z: pz,
        yaw: p.yaw
      };
    }
  }
  // At bridges and parallel carriageways the route's current segment wins.
  // A genuinely displaced vehicle may still recover onto the nearest road.
  if(local&&best.distance>track.width*1.5)return nearestPoint(track,x,z);
  return best;
}
export function createRacer(track, id, name, slot = 0, ai = false, startPose = null) {
  const p = startPose ?? sampleCircuitDistance(track, -18 - Math.floor(slot / 2) * 9),
    index = p.index,
    lane = startPose ? 0 : (slot % 2 ? 1 : -1) * Math.min(1.65, (track.points[index].width ?? track.width) / 4);
  const kart = defaultKartForSlot(slot);
  const racer = {
    id,
    name: String(name).slice(0, 18),
    slot,
    ai,
    color: COLORS[slot % 6],
    x: p.x - Math.cos(p.yaw) * lane,
    z: p.z + Math.sin(p.yaw) * lane,
    yaw: p.yaw,
    velocityYaw: p.yaw,
    speed: 0,
    rollTime: 0, rollAngle: 0, rollDirection: 1, rollCooldown: 0, lift: 0,
    steering: 0,
    yawRate: 0,
    acceleration: 0, throttle: 0, braking: false, lapStartedAt: 0, lapTimes: [],
    telemetry: createRaceTelemetry(), powertrain: {gear:1,rpm:1900,shift:0,shiftId:0},
    boost: 100,
    driftCharge: 0,
    recoveryAt: -10, hop: 0, boostEvent: 0, slipstream: 0, draftCooldown: 0, padCooldowns: {},
    turbo: 0,
    drifting: false,
    lap: 0,
    nextGate: 0,
    gates: 0,
    index,
    progress: startPose ? 0 : p.distance / track.length - 1,
    finished: false,
    finishTime: 0,
    collision: 0,
    health: 100,
    kartId: kart.id,
    shield: kart.shield,
    shieldMax: kart.shield,
    shieldActive: false,
    ammunition: kart.ammunition,
    fireCooldown: 0,
    missileHits: 0,
    retired: false,
    wallContact: false,
    impactId: 0,
    impact: 0,
    impactNx: 0,
    impactNz: 1,
    impactCooldown: 0,
    damageFront: 0,
    damageRear: 0,
    damageSide: 0,
    hitFlash: 0,
    input: { steer: 0, throttle: false, brake: false, drift: false, boost: false, shield: false, fire: false },
    lastInput: 0,
    disconnected: false
  };
  initializeRaceItems(racer);
  equipKart(racer,kart.id);
  resetSuspension(racer);
  resetJump(racer,track);
  racer.brakeHold=0;racer.reversing=false;
  return racer;
}
export function aiInput(r, track, time, difficulty = 'street', racers = [], options, reservations) {
  const n = nearestPoint(track, r.x, r.z, r.index);
  const look = clamp(5 + r.speed * 0.34, 6, 17);
  const p = pointAhead(track, n, look);
  const s = Math.sin(r.yaw), c = Math.cos(r.yaw);
  const role=options?.localTrackRivals===true&&!options?.localBattleRivals
    ? localTrackRival(r,track.id) : localBattleRival(r,options?.localBattleRivals);
  const localCircuit=options?.localTrackRivals===true&&!options?.localBattleRivals;
  const express=localCircuit&&role&&options?.localCircuitDrive===true;
  const pace=role&&localCircuit&&difficulty==='pro'?rivalPace(track,n,r,role):null;
  // A fresh pass needs room to shift across and straighten before the
  // tyres lose grip. Let an existing pass finish its turn-in.
  const ramp=role&&localCircuit?rivalRampApproach(track,n,r):Infinity;
  const canPass=!localCircuit||!role||(!r.airborne&&ramp>=Math.max(20,r.speed*.8)&&
    rivalMayStartPass(role,track,n,r.speed));
  const tactics=planRacecraft(r,{...n,width:n.width??track.width},racers,time,rivalDefensiveSide(role,track,n,r.speed),
    canPass,localCircuit&&role==='sprinter',pace?.lane,
    role&&localCircuit?track:undefined);
  const {lane,blocked}=tactics;
  // Check again each tick. A new arrival or the lead driver pulling away
  // cancels backing up and brakes to a stop before steering resumes.
  if(localCircuit&&role&&(tactics.reverse||r.speed<0)){
    return {aiLane:n.lane,aiPassLane:tactics.aiPassLane,aiPassUntil:tactics.aiPassUntil,
      throttle:false,brake:!tactics.reverse,reverse:!!tactics.reverse,steer:0,drift:false,boost:false};
  }
  // Shorter look-ahead and yaw damping line the wheels up on a narrow pass.
  const aiLane = tactics.slowPass?lane:(r.aiLane ?? n.lane) + (lane - (r.aiLane ?? n.lane)) * .055;
  let turn = tactics.slowPass?wrapAngle(n.yaw-r.yaw-Math.atan2(lane-n.lane,2.1+r.speed*.24)-r.yawRate*.16):wrapAngle(
    Math.atan2(
      p.x - Math.cos(p.yaw) * aiLane - r.x,
      p.z + Math.sin(p.yaw) * aiLane - r.z
    ) - r.yaw
  );
  // Aim directly at the committed lane, then unwind the rack early.
  // Sideways momentum near another kart or a ramp can spoil the pass.
  const straight=Math.cos(n.yaw-p.yaw)>.995;
  const aligning=((tactics.evading||tactics.holdPassingLine)&&straight)||
    (Number.isFinite(ramp)&&!tactics.slowPass&&tactics.aiPassUntil>time);
  if(aligning){
    turn=2*wrapAngle(n.yaw-r.yaw)-Math.atan2(lane-n.lane,2+r.speed*.1)-r.yawRate*.25;
  }else if(pace&&straight&&!tactics.slowPass&&tactics.aiPassUntil<=Math.max(0,time-PASS_SECONDS)){
    // Pro rivals can still point across the road as they accelerate out of
    // a hairpin. Blend in the road heading to unwind the steering before
    // the kart reaches its target lane and overshoots the opposite edge.
    // Preserve the full passing line until the other driver is clear.
    turn+=.72*wrapAngle(n.yaw-r.yaw);
  }
  // Predict the sideways motion while the steering rack settles. Keep
  // the passing lane until clear of another driver on a narrowing.
  if(pace&&straight&&!aligning&&!tactics.slowPass&&!r.airborne&&r.speed>14){
    const direction=Math.sign(n.lane);
    const outward=Math.sin(n.yaw-r.velocityYaw)*direction*r.speed;
    const limit=kartPassingRoom(n.width??track.width,r.bodyWidth);
    const reserve=tactics.aiPassUntil>Math.max(0,time-PASS_SECONDS) ? .22 : 0;
    if(outward>0&&Math.abs(n.lane)+outward*.22>limit+reserve){
      turn+=direction*Math.min(.16,outward*.028);
    }
  }
  // Look far enough ahead to brake from the faster straight-line pace.
  let safeSpeed = pace?.speed ?? cornerSpeedLimit(track, n, Math.max(45, r.speed * r.speed / 40 + 16)) *
    ({ rookie: 1.05, street: 1.14, pro: 1.22 }[difficulty] || 1.14);
  for (const bump of roadBumps(track)) {
    const dx = bump.x - r.x, dz = bump.z - r.z, ahead = dx * s + dz * c;
    if (ahead > 0 && ahead < 45 && Math.abs(dx * c - dz * s) < bump.width / 2)
      safeSpeed = Math.min(safeSpeed, Math.sqrt(24 ** 2 + 36 * Math.max(0, ahead - 6)));
  }
  const cornerCorrection=localCircuit&&rivalCornerCorrection(role,r,time,turn,safeSpeed,tactics.blocked);
  safeSpeed=Math.min(safeSpeed,tactics.speedLimit);
  const tightTurn = Math.abs(turn) > .55;
  // Keep a Pro rival on the brakes while the corner limit is falling.
  // Once released, coast through the remaining gap. A tighter limit
  // from traffic or a bump still owns the normal pedal thresholds.
  const approaching = pace?.approaching && safeSpeed === pace.speed;
  // At the new top speed, look through the next fraction of a second
  // before spending nitro. Let a sprinter take a shorter opening and an
  // inside driver bank the boost for the exit. Traffic still vetoes both.
  const boostWindow=!express||!pace||(
    !approaching && !r.airborne && ramp>r.speed*.85 &&
    pace.runway>Math.max(21,r.speed*(role==='sprinter'?.78:.91)) &&
    (r.speed>9 || role==='sprinter')
  );
  const brakeAt = approaching && r.braking ? safeSpeed - 1.2 : safeSpeed + .55;
  const braking = blocked || (tightTurn && r.speed > 8) || cornerCorrection || r.speed > brakeAt;
  // The full-lock cap is below the slowest planned corner. Avoid
  // immediately accelerating back across it at the next fixed step.
  const accelerating = !braking && r.speed < safeSpeed - (approaching ? 2 : .35) &&
    (!pace || !tightTurn || r.speed < 7.5);
  const recovery=(r.aiStuckTime||0)>3 && time-(r.recoveryAt??-10)>6
    ? aiRecoveryPose(r,n,track,racers,localCircuit&&role?reservations??[]:undefined) : null;
  // A boost pickup would undermine the same clearance check as nitro.
  const saveBoost=localCircuit&&role&&r.raceItem==='boost'&&!tactics.boostSafe;
  const input = {
    useItem: tactics.shield===true || (!saveBoost && shouldAIUseRaceItem(r, racers, track, time)),
    aiLane, aiPassLane:tactics.aiPassLane, aiPassUntil:tactics.aiPassUntil,
    recover:!!recovery, aiRecovery:recovery,
    throttle: accelerating,
    steer: clamp(-turn * (tactics.slowPass?5:cornerCorrection?2.75:3.6), -1, 1),
    brake: braking,
    drift: difficulty === 'pro' && !aligning && !braking && safeSpeed > 28 && (n.width ?? track.width) > 12 &&
      r.speed > 12 && r.speed < 27 && Math.abs(turn) > .06 && Math.abs(turn) < .16,
    boost:
      boostWindow && !braking && tactics.boostSafe && !(r.turbo > .2) && Math.abs(turn) < 0.11 &&
      safeSpeed > 31 &&
      r.boost > (difficulty === 'pro' ? 12 : 28) &&
      difficulty !== 'rookie' && rivalAllowsBoost(role,track,n,r) &&
      (!pace||pace.runway>24||r.speed<18)
  };
  if (tactics.evading) input.aiEvading = true;
  return input;
}
// Positive input steers visually RIGHT in a chase camera looking along +Z.
// Both clients and server use this fixed-step simulation; scores are never accepted.
export function stepRacer(r, raw, track, dt, time, difficulty = 'street', drivingWorld = null, localSteeringPolish = false, landing = undefined, circuitDrive = false) {
  if (r.finished || r.retired || r.disconnected) return;
  if (!Number.isFinite(dt) || dt <= 0) return;
  dt = Math.min(dt, STEP * 3);
  if(drivingWorld&&(r.waterRecovery||0)>0){
    r.waterRecovery=Math.max(0,r.waterRecovery-dt);
    r.speed=0;r.throttle=0;r.boosting=false;r.drifting=false;r.yawRate=0;
    r.impactCooldown=Math.max(0,(r.impactCooldown||0)-dt);
    if(!r.waterRecovery){drivingWorld.recover(r);resetJump(r,track);resetSuspension(r);r.collisionSpin=0;}
    r.lap=0;r.gates=0;r.progress=0;return;
  }
  // A Rush hit lifts the wheels. Keep steering and braking available,
  // but coast through the roll rather than burning boost in mid-air.
  const pedals = r.rush && rushTumbling(r)
    ? {...raw,throttle:false,boost:false,drift:false,reverse:false} : raw;
  const input = drivePedals(r,pedals || {},dt),
    steer = Number.isFinite(input.steer) ? clamp(input.steer, -1, 1) : 0;
  if (r.ai && Number.isFinite(input.aiLane)) {
    r.aiLane=input.aiLane;r.aiPassLane=input.aiPassLane;r.aiPassUntil=input.aiPassUntil;
    r.aiStuckTime=Math.abs(r.speed)<1.2?(r.aiStuckTime||0)+dt:0;
  }
  // Only stepRace supplies a landing. Never accept a pose from player input.
  if(landing===null)r.rejoin={until:time+1.6,blocked:true};
  if (input.recover === true && landing!==null && time - (r.recoveryAt ?? -10) >= 3) {
    if(r.telemetry){r.telemetry.valid=false;r.telemetry.clean=false;}
    if(drivingWorld)drivingWorld.recover(r);
    else {
      const point=r.ai&&input.aiRecovery?input.aiRecovery:landing??track.points[r.index];
      r.x=point.x;r.z=point.z;r.yaw=r.velocityYaw=point.yaw;
      if(landing){
        r.index=landing.index;
        r.progress-=landing.back/track.length;
        r.rejoin={until:time+1.4,lane:landing.lane,back:landing.back};
        r.throttle=0;r.braking=false;r.acceleration=0;r.wallContact=false;r.collision=0;r.hop=0;
      }
      if(r.ai&&input.aiRecovery){
        r.index=point.index;
        // A retreat invalidates the passing line committed at the old position.
        r.aiLane=point.lane;r.aiPassLane=point.lane;r.aiPassUntil=time;
      }
    }
    r.speed = 0; r.yawRate = 0; r.steering = 0; r.drifting = false;
    r.driftCharge = 0; r.turbo = 0; r.recoveryAt = time;
    r.slipstream = 0;
    if (r.telemetry) r.telemetry.draftActive = false;
    r.collisionSpin = 0; r.boosting = false; resetSuspension(r);
    r.brakeHold=0;r.reversing=false;r.aiStuckTime=0;resetJump(r,track);
    // A retreat can change the index. Gates and laps never advance on recovery.
    return;
  }
  const previousSpeed = r.speed, previousX = r.x, previousZ = r.z;
  const throttle = input.throttle === true && !input.brake && !input.reverse;
  r.throttle = (r.throttle || 0) + ((throttle ? 1 : 0) - (r.throttle || 0)) * (1 - Math.exp(-dt * 14));
  r.braking = input.brake === true;
  r.health = Number.isFinite(r.health) ? r.health : 100;
  r.hitFlash = Math.max(0, (r.hitFlash || 0) - dt);
  r.impactCooldown = Math.max(0, (r.impactCooldown || 0) - dt);
  r.fireCooldown = Math.max(0, (r.fireCooldown || 0) - dt);
  const kart = KARTS.find(k => k.id === r.kartId) || KARTS[0];
  // Keep legacy wire fields inert so stale clients cannot enable combat.
  r.shieldMax = 0; r.shield = 0; r.shieldActive = false; r.ammunition = 0;
  // Ease into a turn, but respond faster when the driver releases the stick or
  // countersteers. This avoids carrying the previous turn through a correction.
  // Physics and the visible wheels share the rack on the client and server.
  const previousSteering = r.steering || 0;
  const correcting = steer * previousSteering < 0;
  const cruising = clamp((Math.abs(r.speed) - 8) / 24, 0, 1);
  const rackResponse = r.ai
    ? (!steer ? 18 : correcting ? 14 : 8)
    : localSteeringPolish
      ? (!steer ? 29 : correcting ? 27 : 17 - cruising * 6)
      : (!steer ? 24 : correcting ? 20 : 12 - cruising * 4);
  r.steering =
    previousSteering +
    (steer - previousSteering) * (1 - Math.exp(-dt * rackResponse));
  const responsive = circuitDrive && !r.ai && r.speed >= 0 && !input.reverse;
  const drift = stepDrift(r, r.airborne?{...input,drift:false}:input, dt),
    boost = throttle && input.boost === true && r.boost > 1 && !input.brake && !input.reverse && r.speed >= 0;
  r.boosting = throttle && !input.brake && !input.reverse && (boost || r.turbo > 0);
  const grip = (r.suspension?.grip ?? 1) * surfaceGrip(track) * (r.airborne ? .18 : 1);
  const factor = r.ai
      ? (AI_PACE[difficulty] || AI_PACE.street) +
        r.slot * 0.006
      : 1,
    damageFactor = 1,
    pace = circuitDrive ? CIRCUIT_PACE : RACING_PACE,
    max = (boost || r.turbo > 0 ? pace.turbo : pace.cruise) * kart.speed * factor * damageFactor * ((r.tireDamage || 0) > 0 ? .78 : 1);
  const drag = .9 + .17 * Math.abs(r.speed) + .006 * r.speed * r.speed;
  const sprinter = kart.id === 'oopi' || kart.id === 'aegis';
  const power = circuitDrive ? circuitPower(r.speed, boost || r.turbo > 0, sprinter)
    : boost || r.turbo > 0 ? 31 : sprinter ? 23 : 21;
  const drive = power * kart.speed * factor;
  const acceleration = input.reverse === true ? (r.speed > 0 ? -36 * kart.brake : -7)
    : input.brake ? -Math.sign(r.speed) * 36 * kart.brake
    : throttle ? drive - drag : -Math.sign(r.speed) * drag;
  // Turbo expiry should coast back to cruise speed, never snap down by 50 km/h.
  const speedCeiling = previousSpeed > max ? Math.max(max, previousSpeed - 9 * dt) : max;
  // An open driving world can supply collisions on a flat course too.
  // Only mapped terrain should apply a slope to the forward acceleration.
  const hill=!r.airborne&&!input.brake&&((drivingWorld&&track.terrainMode==='regional')||track.mapVersion?.startsWith('tirana-urban-routes-'))
    ? gradeAcceleration(r.x,r.z,Math.sin(r.yaw),Math.cos(r.yaw),previousSpeed) : 0;
  r.speed = clamp(r.speed + (acceleration+hill) * dt, input.reverse || r.speed < 0 ? -7 : 0, speedCeiling);
  if (!throttle && !input.reverse && Math.sign(r.speed) !== Math.sign(previousSpeed)) r.speed = 0;
  if (input.brake && !input.reverse && Math.sign(r.speed) !== Math.sign(previousSpeed)) r.speed = 0;
  // Nitro is earned primarily by cornering; passive recharge prevents dead ends.
  r.boost = clamp(r.boost + (boost ? -27 : drift ? 16 : 4) * dt, 0, 100);
  const steeringGain = drift ? 1.42 : r.ai ? 1.28 : 1.28 + .06 * (1 - cruising);
  const turn =
    (-r.steering * kart.handling * steeringGain * clamp(r.speed / 10, -1, 1)) /
    (1 + Math.max(0, r.speed - (r.ai || drift ? 22 : 18)) * (r.ai || drift ? .028 : .042));
  // Resist winding up the full ground steering rate in the air; otherwise
  // grip returns before the stored yaw can settle and snaps on first contact.
  const steadyTurn=localSteeringPolish&&!r.ai&&!drift?1-.12*cruising:1;
  const turnTarget = (responsive ? circuitSteering(r,kart.handling,drift) : turn * steadyTurn)
    * (r.airborne ? .40 : 1);
  const yawResponse = r.airborne ? 15 : drift ? 7 : responsive
    ? (correcting || !steer ? 28 : 16) : !steer ? (r.ai ? 18 : 23) : 12;
  r.yawRate =
    (r.yawRate || 0) +
    (turnTarget - (r.yawRate || 0)) * (1 - Math.exp(-dt * yawResponse));
  r.collisionSpin = (r.collisionSpin || 0) * Math.exp(-dt * (localSteeringPolish?9:5));
  r.yaw += (r.yawRate * grip + r.collisionSpin) * dt;
  // Gentle edge assistance preserves screen-relative steering and never teleports.
  // Only turn toward the route when moving forward into its outside edge.
  const guidance = drivingWorld ? null : nearestPoint(track, r.x, r.z, r.index);
  if (guidance && !r.airborne && !input.reverse && !input.brake && r.speed > 2 && guidance.distance > (guidance.width ?? track.width) * .32) {
    const target = pointAhead(track, guidance, Math.max(6, r.speed * .45));
    const correction = wrapAngle(Math.atan2(target.x-r.x,target.z-r.z)-r.yaw);
    if (Math.abs(correction) < 1.4) r.yaw += correction * dt * 1.8;
  }
  // Tire scrub sheds speed in sustained corners; braking restores grip sooner.
  r.speed *= Math.max(0, 1 - Math.abs(r.yawRate) * (drift ? 0.022 : 0.014) * dt);
  // Catch the slide progressively when the driver countersteers. Brake
  // and release restore tyre bite without snapping to the chassis angle.
  const traction = responsive && !r.airborne
    ? drift ? (correcting ? 6.5 : 4) : input.brake ? 19 : 15
    : drift ? 3.1 : input.brake ? 14 : 11;
  r.velocityYaw +=
    wrapAngle(r.yaw - r.velocityYaw) *
    (1 - Math.exp(-dt * traction * grip));
  r.x += Math.sin(r.velocityYaw) * r.speed * dt;
  r.z += Math.cos(r.velocityYaw) * r.speed * dt;
  const near = drivingWorld ? null : nearestPoint(track, r.x, r.z, r.index);
  r.collision = Math.max(0, r.collision - dt);
  if(drivingWorld)drivingWorld.move(r,previousX,previousZ,dt,localSteeringPolish);
  else resolveWallContact(r, near, near.width ?? track.width, dt, true, localSteeringPolish);
  if (r.retired) return;
  if(drivingWorld&&(r.waterRecovery||0)>0){
    resetJump(r,track);resetSuspension(r);r.lap=0;r.gates=0;r.progress=0;return;
  }
  r.acceleration = clamp((r.speed - previousSpeed) / dt, -45, 35);
  stepSuspension(r, track, dt);
  // Suspension absorbs a slow crossing. A fast hit sheds a little momentum.
  r.speed *= Math.exp(-dt * (r.bumpImpact || 0) * .24);
  stepBoostPads(r, track, time, previousX, previousZ);
  stepJumps(r,track,dt,time,previousX,previousZ);
  stepRaceTelemetry(r,dt);
  if(drivingWorld){r.lap=0;r.gates=0;r.progress=0;return;}
  // Sequential quarter-track gates reject shortcuts and finish-line oscillation.
  const count = track.points.length;
  const delta = ((near.index - r.index + count * 1.5) % count) - count / 2;
  let verifiedGate = false;
  if (delta > 0 && delta < 24) {
    const crossed = (r.nextGate * (count / 4) - r.index + count) % count;
    if (crossed > 0 && crossed <= delta) {
      verifiedGate = true;
      recordTimingGate(r,r.nextGate,time);
      r.gates++;
      if (r.nextGate === 0) {
        if (r.lap > 0) (r.lapTimes ||= []).push(Math.max(0, time - r.lapStartedAt));
        r.lapStartedAt = time;
        r.lap++;
        if (r.lap > (track.lapLimit ?? LAPS)) {
          r.finished = true;
          r.finishTime = time;
          r.speed = 0;
        }
      }
      r.nextGate = (r.nextGate + 1) % 4;
    }
  }
  r.index = near.index;
  // Unwrap the projection around the last tick, including long reversals
  // past the start line. A valid gate reanchors the lap. A nearby track
  // segment can never promote a driver to a lap they haven't earned.
  const projected = r.lap - 1 + circuitDistance(track, near) / track.length;
  const offset = verifiedGate ? 0 : Math.min(0, Math.round(r.progress - projected));
  r.progress = r.finished ? (track.lapLimit ?? LAPS) : projected + offset;
}
export function stepRace(racers, track, dt, time, difficulty = 'street', options) {
  const localSteeringPolish=options?.localSteeringPolish===true;
  const previousPositions = racers.map(r => ({x:r.x,z:r.z}));
  // Decide from one shared frame before any racer advances.
  let reservations;
  const inputs = racers.map(r => {
    if(!r.ai)return r.input;
    const input=aiInput(r,track,time,difficulty,racers,options,reservations);
    if(input.aiRecovery&&options?.localTrackRivals)(reservations??=[]).push(input.aiRecovery);
    return input;
  });
  const landings=localSteeringPolish?planLocalRecoveries(racers,inputs,track,time):undefined;
  for (let i = 0; i < racers.length; i++) {
    const r = racers[i];
    if (r.ai) r.input = inputs[i];
    stepRacer(
      r,
      inputs[i],
      track,
      dt,
      time,
      difficulty,
      null,
      localSteeringPolish,
      landings?.get(r),
      localSteeringPolish && options.localTrackRivals===true && options.localCircuitDrive===true
    );
    // Recovery is a discontinuity. Only the landing pose can touch
    // a track hazard, never the space between the two poses.
    if(r.recoveryAt===time){
      previousPositions[i].x=r.x;
      previousPositions[i].z=r.z;
    }
  }
  if(!options?.noRaceItems)stepRaceItems(racers, track, dt, time, previousPositions);
  // A second positional pass prevents multi-kart contacts from leaving bodies
  // interpenetrating or pushed through a track barrier.
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < racers.length; i++)
      for (let j = i + 1; j < racers.length; j++)
        resolveKartContact(racers[i], racers[j], localSteeringPolish);
    for (const r of racers)
      if (!r.retired && !r.finished && !r.disconnected) {
        const near = nearestPoint(track, r.x, r.z, r.index);
        resolveWallContact(r, near, near.width ?? track.width, dt, false, localSteeringPolish);
      }
  }
  // Use final contact state. A bump on the charge tick cancels the reward.
  stepSlipstream(racers, dt, track, options?.captureDraft===true);
}
export const standings = (racers) =>
  [...racers].sort(
    (a, b) =>
      Number(b.finished) - Number(a.finished) ||
      (a.finished && b.finished
        ? a.finishTime - b.finishTime
        : Number(a.disconnected || a.retired) -
            Number(b.disconnected || b.retired) || b.progress - a.progress)
  );
