import { circuitDistance, sampleCircuitDistance, cornerSpeedLimit } from './circuitMetrics.mjs';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const DRIFT_MIN_SPEED = 8; // m/s, exclusive
export const DRIFT_TIERS = Object.freeze([.55, 1.15, 1.9]);
export const driftTier = charge => DRIFT_TIERS.filter(t => charge >= t).length;
/** Charge is earned through a moving turn; braking/reversing cancels the reward. */
export function stepDrift(r, input, dt) {
  const active = input.drift === true && !input.brake && !input.reverse && r.speed > DRIFT_MIN_SPEED && Math.abs(r.steering) > .16;
  r.turbo = Math.max(0, r.turbo - dt);
  r.hop = Math.max(0, (r.hop || 0) - dt);
  if (active) {
    if (!r.drifting) r.hop = .24;
    r.driftCharge = Math.min(2.3, r.driftCharge + dt * (.7 + Math.abs(r.steering) * .3));
  } else {
    const tier = driftTier(r.driftCharge);
    if (r.drifting && !input.brake && !input.reverse && tier) {
      r.turbo = [.0, .85, 1.5, 2.2][tier];
      r.boost = Math.min(100, r.boost + tier * 8);
      r.boostEvent = (r.boostEvent || 0) + 1;
    }
    r.driftCharge = 0;
  }
  r.drifting = active;
  return active;
}
const pads = new WeakMap();
const NO_PADS=Object.freeze([]);
export function boostPads(track) {
  if(track.topology==='open')return NO_PADS;
  if (pads.has(track)) return pads.get(track);
  const result = [];
  const sections = clamp(Math.ceil(track.length / 85), 12, 36);
  for (let i = 0; i < sections; i++) {
    // Distribute across the entire route, leaving a braking approach to turns.
    for (let attempt = 0; attempt < 12; attempt++) {
      const p = sampleCircuitDistance(track, track.length * ((i + .15 + attempt * .065) / sections));
      if (cornerSpeedLimit(track, p, 65) < 32) continue;
      if (result.some(other => Math.hypot(other.x-p.x, other.z-p.z) < 28)) continue;
      result.push({ ...p, id: i, length: 6, width: Math.min(4.8, (track.points[p.index].width ?? track.width) * .62) });
      break;
    }
  }
  pads.set(track, result);
  return result;
}
export function stepBoostPads(r, track, time, previousX = r.x, previousZ = r.z) {
  if (r.speed < 2 || r.airborne || r.finished || r.retired || r.disconnected) return;
  for (const pad of boostPads(track)) {
    const dx = r.x - pad.x, dz = r.z - pad.z;
    const along = dx * Math.sin(pad.yaw) + dz * Math.cos(pad.yaw);
    const across = dx * Math.cos(pad.yaw) - dz * Math.sin(pad.yaw);
    const cooldown = r.padCooldowns?.[pad.id] || 0;
    if (time < cooldown || Math.cos(r.velocityYaw - pad.yaw) < .55) continue;
    const oldX = previousX - pad.x, oldZ = previousZ - pad.z;
    const oldAlong = oldX * Math.sin(pad.yaw) + oldZ * Math.cos(pad.yaw);
    const oldAcross = oldX * Math.cos(pad.yaw) - oldZ * Math.sin(pad.yaw);
    // Sweep the travel segment through the pad rectangle, including a long
    // fixed step on slower phones. A parallel near miss must remain a miss.
    let enter = 0, exit = 1;
    for (const [from,to,half] of [[oldAlong,along,pad.length/2],[oldAcross,across,pad.width/2]]) {
      const delta = to-from;
      if (Math.abs(delta)<1e-8) { if (Math.abs(from)>half) exit=-1; }
      else { const a=(-half-from)/delta,b=(half-from)/delta; enter=Math.max(enter,Math.min(a,b));exit=Math.min(exit,Math.max(a,b)); }
    }
    if (enter>exit) continue;
    r.padCooldowns ||= {};
    r.padCooldowns[pad.id] = time + 8;
    r.turbo = Math.max(r.turbo, 1.15);
    r.boost = Math.min(100, r.boost + 24);
    r.boostEvent = (r.boostEvent || 0) + 1;
  }
}
// Drafting requires an actual wake. On folded city routes two karts can
// appear to line up in XZ while racing on different legs of the circuit.
function moving(r) {
  return !r.finished && !r.retired && !r.disconnected && !r.airborne &&
    !r.reversing && !r.wallContact && !(r.collision > 0) && r.speed > 10;
}

function wakeStrength(r, leader, track) {
  if (leader === r || !moving(leader) || Math.cos(leader.yaw - r.yaw) < .92 ||
      Math.abs((leader.groundY ?? 0) - (r.groundY ?? 0)) > 2.5) return 0;
  const dx = leader.x - r.x, dz = leader.z - r.z;
  const sin = Math.sin(leader.yaw), cos = Math.cos(leader.yaw);
  const ahead = dx * sin + dz * cos;
  const offset = Math.abs(dx * cos - dz * sin);
  if (ahead <= 4 || ahead >= 20 || offset >= 2.2) return 0;
  if (track) {
    const distance = circuitDistance(track, leader) - circuitDistance(track, r);
    const gap = distance < 0 ? distance + track.length : distance;
    if (Math.abs(gap - ahead) > 4) return 0;
  }
  // Full rate on the centreline, progressively less tow at the sides
  // and towards the rear of the wake. A pack never stacks multiple tows.
  const lateral = clamp((offset - .55) / 1.65, 0, 1);
  const depth = clamp((ahead - 12) / 8, 0, 1);
  return (1 - .65 * lateral) * (1 - .55 * depth);
}

// Optional local challenge receipt. Keep it out of serialized racer state.
const draftReceipts = new WeakMap();
export const raceDraftReceipt = racer => draftReceipts.get(racer);

export function stepSlipstream(racers, dt, track, captureDraft = false) {
  if (!(dt > 0) || !Number.isFinite(dt)) return;
  for (const r of racers) {
    const timing = r.telemetry;
    const eligible = moving(r) && !r.braking;
    let strength = 0, source;
    if (eligible) {
      for (const leader of racers) {
        const wake = wakeStrength(r, leader, track);
        if (wake > strength) {
          strength = wake;
          source = leader;
        }
        if (strength === 1) break;
      }
    }
    const active = strength > 0;
    const cooling = r.draftCooldown > 0;
    r.draftCooldown = Math.max(0, (r.draftCooldown || 0) - dt);
    if (r.draftCooldown < 1e-8) r.draftCooldown = 0;
    // A brief change of line fades charge. A collision, stop or recovery
    // clears it so that a stale turbo cannot trigger on rejoining.
    r.slipstream = cooling || !eligible ? 0 :
      clamp((r.slipstream || 0) + dt * (active ? strength : -2), 0, 1.5);
    const earned = r.slipstream >= 1.5 - 1e-8;
    if (captureDraft) {
      const prior = draftReceipts.get(r);
      if (source && !cooling) {
        const accumulated = prior?.charging && prior.sourceId === source.id ? prior.charge : 0;
        draftReceipts.set(r, {
          sourceId:source.id,
          charge:Math.min(r.slipstream, accumulated + dt * strength),
          charging:!earned,
        });
      } else draftReceipts.delete(r);
    }
    if (earned) {
      r.turbo = Math.max(r.turbo || 0, 1.1);
      r.boostEvent = (r.boostEvent || 0) + 1;
      r.draftCooldown = 4;
      r.slipstream = 0;
      if (timing) timing.draftBoosts = (timing.draftBoosts || 0) + 1;
    }
    if (timing) {
      timing.draftActive = active;
      timing.draftCooldown = r.draftCooldown;
      if (active) timing.draftSeconds += dt;
    }
  }
}
