import { nearbyActors } from './crowdSim.mjs';

export const starSprint = 3;
export const starFade = .85;
const touch = 1.15;
const radius = 3.8;
const directions = ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'];
const distance2 = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;

// The glove is an extra live-session collectible. It never consumes a
// wearable slot or changes the saved Story print collection.
/** @param {ReturnType<typeof import('./session.mjs').startSession> | null} session */
export function startStarMist(session) {
  if (!session) return null;
  const phase = (session.config.seed >>> 0) % 360 * Math.PI / 180;
  const stars = [[3.1, -7.45], [-1.25, -10.7], [.2, -15.4]].map(([x, z], i) => ({
    x, z, homeX: x, homeZ: z, phase: phase + i * 2.1, cleared: -1
  }));
  return { glove: { x: 3.4, z: -2.45, taken: false }, stars, score: 0 };
}

/** @param {ReturnType<typeof import('./campaign.mjs').begin>} s */
export function starStatus(s) {
  const mist = s.starMist;
  const view = s.session?.camera;
  if (!mist || !view || s.tour?.walking || view.kind === 'spectator') return '';
  let target = null;
  if (!mist.glove.taken) target = mist.glove;
  else for (const star of mist.stars) {
    if (star.cleared < 0 && (!target || distance2(star, s.player) < distance2(target, s.player))) target = star;
  }
  const label = mist.glove.taken ? 'Mjegull ' + mist.score + '/' + mist.stars.length : 'Glove';
  if (!target) return label + ' · Mist clear';
  const heading = Math.atan2(target.x - s.player.x, s.player.z - target.z) - view.yaw;
  const arrow = directions[(Math.round(heading * 4 / Math.PI) % 8 + 8) % 8];
  return label + ' · ' + Math.ceil(Math.sqrt(distance2(s.player, target))) + ' m ' + arrow;
}

// A star gives both groups a short break. Their own state machines decide
// where to walk and when to rejoin. Do not interrupt the practice partner.
function clearStar(s, mist, star) {
  star.cleared = s.elapsed;
  mist.score++;
  s.boost += starSprint;
  s.events.push('pickup');
  s.gearNotice = 'Mjegull ' + mist.score + '/' + mist.stars.length + ' · Sprint +' + starSprint + 's';
  s.gearNoticeTime = 1.8;
  nearbyActors(s.session.crowd, star, radius, a => {
    if (a.id === s.duel.partner || distance2(a, star) > radius ** 2) return;
    a.starBreak = 1.45 + .35 * Math.sin(a.phase);
    a.tension = Math.max(0, a.tension - 18);
    a.morale = Math.min(100, a.morale + 10);
    a.stamina = Math.min(100, a.stamina + 15);
  });
}

export function stepStarMist(s, dt) {
  const mist = s.starMist;
  if (!mist || !(dt > 0) || mist.score === mist.stars.length) return;
  const active = s.session.camera.kind !== 'spectator';
  if (active && !mist.glove.taken && distance2(mist.glove, s.player) <= touch ** 2) {
    mist.glove.taken = true;
    s.events.push('pickup');
    s.gearNotice = s.session.config?.career ? 'Dorashkat · Kthim automatik i gazit' : 'Builder’s glove · Clear the mist';
    s.gearNoticeTime = 2.5;
  }
  // Positions belong to the simulation clock so rendering and touch
  // detection agree after a pause, camera change or low frame rate.
  for (const star of mist.stars) {
    if (star.cleared >= 0) continue;
    star.x = star.homeX + .69 * Math.sin(s.elapsed * .52 + star.phase);
    star.z = star.homeZ + .37 * Math.sin(s.elapsed * .73 - star.phase);
    if (active && mist.glove.taken && distance2(star, s.player) <= touch ** 2) clearStar(s, mist, star);
  }
}
