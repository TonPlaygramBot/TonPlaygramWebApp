// Assists the walk only. The same controller, obstacles and crowd impulses
// still move Turi. A separate player input is required to start each call.
export const ringRadius = 3.1;

export function canGuide(s) {
  const u = s.session;
  return !!(u?.mode === 'free' && !s.outcome && !u.near && !u.calling &&
    !u.field?.player.rescue && !u.guard && !u.dash && !u.recovering && !u.crowd.metrics.touching &&
    !s.stagger && !s.contact.risk && !s.tour?.walking && !s.tour?.report?.lens &&
    !s.tour?.contest?.zones[s.tour.district].owner &&
    (u.camera.kind === 'follow' || u.camera.kind === 'orbit' || u.camera.kind === 'first') &&
    !s.duel.player.selected && !s.duel.player.action && !s.art &&
    s.cheer.age < 0 && u.item.phase !== 'passing');
}

export function stopGuide(u) {
  if (u) u.guide = null;
}

export function toggleGuide(s) {
  const u = s.session;
  if (u?.guide) return stopGuide(u);
  if (!canGuide(s)) return;
  u.guide = { age:0, stuck:0, x:s.player.x, z:s.player.z };
}

// Run after the camera has converted the stick to street coordinates.
// Do not change the camera yaw, simulate a shove or grant progress.
export function guideMotion(s, input, motion, dt) {
  const u = s.session, g = u.guide;
  if (!g) return;
  if (!canGuide(s) || motion.x || motion.y || input.action || input.actionTap ||
      input.guard || input.dodge || input.use || input.drive || input.art || input.neon ||
      input.cheer || u.action) return stopGuide(u);

  const p = s.player;
  const dx = u.target.x - p.x, dz = u.target.z - p.z;
  const distance = Math.hypot(dx,dz);
  if (distance <= ringRadius) return stopGuide(u);
  // A moving circle cannot drag the player indefinitely. Measure Turi's
  // own progress toward it, so a moving goal can't mask a blocked path.
  const forward = ((p.x-g.x)*dx + (p.z-g.z)*dz)/distance;
  g.x = p.x;
  g.z = p.z;
  g.age += dt;
  g.stuck = Math.max(0, g.stuck + dt - forward * 2);
  if (g.stuck > .8 || g.age >= 8) {
    stopGuide(u);
    s.notice = 'Vazhdo me levën';
    s.noticeTime = 1.8;
    return;
  }
  const speed = Math.min(1, .46 + (distance-ringRadius)*.35);
  motion.x = speed*dx/distance;
  motion.y = -speed*dz/distance;
}
