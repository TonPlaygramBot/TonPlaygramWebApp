// Career support follows the local formation, never the lead at a different
// gathering. A retreat takes priority over a run that hasn't ended yet.
export function supportWithdrawing(s) {
  if (!s.session?.config?.career) return false;
  const line=s.session.crowd.line;
  return !!(line?.time || line?.departed || line?.recallPatrols || line?.advance>0);
}

export function supportAdvancing(s) {
  if (!s.session?.config?.career || supportWithdrawing(s)) return false;
  const {line,run,agents}=s.session.crowd;
  if (line?.advance<0 || s.session.pyramidOpening?.phase==='disperse') return true;
  if (run) for (const id of run.members) {
    const a=agents[id];
    if (a?.side<0 && a.rush?.role==='run') return true;
  }
  return false;
}

// A short, bounded window in the existing contact log covers the gap
// between lowering the throwing arm and the projectile reaching a shield.
export function witnessedAttack(s,e) {
  if (!(e.age>=0 && e.age<.65) || e.kind==='bloom' || e.variant==='mist' || e.variant==='feint' ||
      (e.result!=='hit' && e.result!=='blocked')) return false;
  const actors=s.duel.actors;
  return (e.author===-1 || actors[e.author]?.faction==='marcher') &&
    (actors[e.target]?.faction==='police' || e.vehicle!=null || e.quad!=null || e.van || e.drone);
}
