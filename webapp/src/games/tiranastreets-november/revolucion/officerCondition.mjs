// Free Protest uses the crowd's 0..100 resolve. The legacy chapter actors have
// a different range and never enter this path. No second health meter.
const fatigue = { pad:22, chalk:36, ink:36, bloom:16, flare:44, nova:24 };
// Withdraw before the actor reaches complete exhaustion. A return restores
// 66 resolve, with a separate grace period and a lower exit threshold.
const floor = 45;
export const flareRetreat = 5.6;
export const novaBraceTime = .58;

export function pressureOfficer(s, actor, action, blocked) {
  if (s.session?.mode !== 'free' || actor?.faction !== 'police' || actor.held ||
      actor.hidden || !Number.isFinite(actor.resolve) || actor.visible === false || !actor.duel || actor.duel.withdraw > 0) return false;
  const v=actor.duel;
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
    // A Nova block absorbs half the strain. The volley/round latch above
    // covers every light, even when the panel lowers between two pulses.
    if (action.kind !== 'nova') return false;
    v.novaBrace = novaBraceTime;
  }
  if (v.rejoin > 0) return false;
  const loss = fatigue[action.kind] * (action.group ? .45 : 1) * (blocked ? .5 : 1);
  actor.resolve = Math.max(0,actor.resolve - loss);
  if (!blocked) {
    v.stamina = Math.max(0,v.stamina - loss * .35);
    v.morale = Math.max(0,v.morale - loss * .18);
    v.reaction = Math.max(v.reaction,.26);
  }
  // A personal Flaka contact signals an immediate, longer retreat. Group
  // echoes still use the normal fatigue threshold. Neither refreshes a retreat.
  const flare = !action.group && action.kind === 'flare';
  if (!flare && actor.resolve > floor && v.health > 35 && v.stamina >= 22 && !v.painted) return false;

  v.withdraw = flare ? flareRetreat : 3.2;
  v.flareCue = flare ? v.withdraw : 0;
  v.novaBrace = 0;
  v.guard = actor.shield = actor.surge = v.yieldTime = 0;
  v.reach = 0;
  v.panelRest = v.withdraw;
  actor.regroup = v.withdraw;
  return true;
}

export function recoverOfficer(actor,dt) {
  if (!(dt > 0)) return;
  const v=actor.duel;
  if (v.withdraw > 0) {
    v.withdraw = Math.max(0,v.withdraw-dt);
    if (v.withdraw < 1e-9) v.withdraw = 0;
    if (v.flareCue) v.flareCue = v.withdraw;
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
