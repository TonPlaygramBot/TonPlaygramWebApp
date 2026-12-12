// Free Protest uses the crowd's 0..100 resolve. The legacy chapter actors have
// a different range and never enter this path. No second health meter.
const fatigue = { pad:14, chalk:26, ink:22, bloom:16, flare:31, nova:24 };
const floor = 29;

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
    return false;
  }
  if (v.rejoin > 0) return false;
  const loss = fatigue[action.kind] * (action.group ? .45 : 1);
  actor.resolve = Math.max(0,actor.resolve - loss);
  v.stamina = Math.max(0,v.stamina - loss * .35);
  v.morale = Math.max(0,v.morale - loss * .18);
  v.reaction = Math.max(v.reaction,.26);
  if (actor.resolve > floor && v.health > 35 && v.stamina > 9 && !v.painted) return false;

  v.withdraw = 3.2;
  v.guard = actor.shield = actor.surge = v.yieldTime = 0;
  v.reach = 0;
  v.panelRest = v.withdraw;
  actor.regroup = v.withdraw;
  return true;
}

export function recoverOfficer(actor,dt) {
  const v=actor.duel;
  if (v.withdraw > 0) {
    v.withdraw = Math.max(0,v.withdraw-dt);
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
