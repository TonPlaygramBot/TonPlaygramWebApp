import { debit } from './impactCost.mjs';

// Free Protest uses the crowd's 0..100 resolve. The legacy chapter actors have
// a different range and never enter this path. No second health meter.
const fatigue = { pad:22, staff:30, bat:30, chalk:36, ink:36, bloom:16, flare:44, nova:24 };
// Withdraw before the actor reaches complete exhaustion. A return restores
// 66 resolve, with a separate grace period and a lower exit threshold.
const floor = 45;
export const flareRetreat = 5.6;
export const burnDelay = 3;
const burnCost = 36;
export const fireLimit = 3;
export const novaBraceTime = .58;

export function pressureOfficer(s, actor, action, blocked) {
  if (s.session?.mode !== 'free' || actor?.faction !== 'police' || actor.held ||
      actor.hidden || !Number.isFinite(actor.resolve) || actor.visible === false || !actor.duel) return false;
  const v=actor.duel;
  if (v.withdraw>0) {
    // A fresh, unblocked burst can prolong an existing fire twice. Never
    // restart the reaction, reuse a zone, or refresh an ordinary retreat.
    const sources=v.flareSources;
    if (v.flareCue>0 && !blocked && action.kind==='flare' && !action.group && action.author===-1 &&
        Number.isInteger(action.id) && sources?.length && sources.length<fireLimit && !sources.includes(action.id)) {
      sources.push(action.id);
      v.flareCue+=1.5;
      v.withdraw+=1.5;
      v.panelRest=actor.regroup=v.withdraw;
      actor.resolve=Math.max(0,actor.resolve-8);
      v.stamina=Math.max(0,v.stamina-5);
    }
    return false;
  }
  if (action.group) {
    if (actor.paired || action.round <= v.groupLoad) return false;
    v.groupLoad = action.round;
  } else {
    if (action.author !== -1) return false;
    if (action.volley) {
      if (v.volleyLoad >= action.volley.id) return false;
      v.volleyLoad = action.volley.id;
    }
  }
  if (blocked) {
    // Ordinary blocks and group reactions already debit stamina in impact().
    if (!action.group && ['nova','flare','bloom'].includes(action.kind))
      v.stamina = Math.max(0,v.stamina - 7);
    if (v.stamina < 9) {
      v.guard = actor.shield = 0;
      v.panelRest = Math.max(v.panelRest,.85);
    }
    // A Nova block absorbs half the base strain. The volley/round latch above
    // covers every light, even when the panel lowers between two pulses.
    if (action.kind !== 'nova') return false;
    v.novaBrace = novaBraceTime;
  }
  if (v.rejoin > 0) return false;
  // Only a direct player hit gets the extra strain. Shielded contacts
  // and chorus responses retain their previous costs and recovery.
  const strain = !blocked && !action.group && action.kind==='nova' ? 27 : fatigue[action.kind];
  const loss = strain * (action.group ? .45 : 1) * (blocked ? .5 : 1);
  actor.resolve = Math.max(0,actor.resolve - loss);
  if (!blocked) {
    v.stamina = Math.max(0,v.stamina - loss * .35);
    v.morale = Math.max(0,v.morale - loss * .18);
    v.reaction = Math.max(v.reaction,.26);
  }
  // A personal Flaka contact signals an immediate, longer retreat. Group
  // echoes still use the normal fatigue threshold.
  const flare = !action.group && action.kind === 'flare';
  if (!flare && actor.resolve > floor && v.health > 35 && v.stamina >= 22 && !v.painted) return false;

  v.withdraw = flare ? flareRetreat : 3.2;
  v.flareCue = flare ? v.withdraw : 0;
  v.flareAge = 0;
  if (flare) {
    v.flareSources=[action.id ?? -1];
    actor.extinguishing=null;
  }
  v.novaBrace = 0;
  v.guard = actor.shield = actor.surge = v.yieldTime = 0;
  v.reach = 0;
  v.panelRest = v.withdraw;
  actor.regroup = v.withdraw;
  actor.regroupGoal.z=Math.max(-69.5,actor.z-3.4);
  return true;
}

export function recoverOfficer(actor,dt) {
  if (!(dt > 0)) return;
  const v=actor.duel;
  if (v.withdraw > 0) {
    // The extinguisher shortens flareCue and additional bursts extend it.
    // Neither changes the time actually spent burning. Cap the clock at
    // the threshold so even a long sleeping-district step debits only once.
    if (v.flareCue>0 && v.flareAge<burnDelay) {
      v.flareAge+=Math.min(dt,v.flareCue);
      if (v.flareAge>=burnDelay-1e-9) {
        v.flareAge=burnDelay;
        if (!actor.immune && !actor.condition?.grace) debit(v,burnCost,1);
      }
    }
    v.withdraw = Math.max(0,v.withdraw-dt);
    if (v.withdraw < 1e-9) v.withdraw = 0;
    if (v.flareCue) v.flareCue = Math.max(0,Math.min(v.withdraw,v.flareCue-dt));
    if (!v.flareCue && v.flareSources?.length) v.flareSources.length=0;
    v.guard = actor.shield = 0;
    if (!v.withdraw) {
      // A short grace period makes one withdrawal finite even in a busy crowd.
      v.rejoin = 2.4;
      actor.resolve = Math.max(66,actor.resolve);
      actor.stamina = Math.max(48,actor.stamina);
      actor.morale = Math.max(45,actor.morale);
      v.health = Math.max(60,v.health);
    }
  } else if (v.rejoin > 0) v.rejoin = Math.max(0,v.rejoin-dt);
}
