import { toLocal, toWorld, walkCity } from './cityWalk.mjs';

export const relaySeconds = 105;
export const relayHoldSeconds = 1.25;
export const relayRadius = 1.6;
export const relayStartDistrict = 2;
export const relayStops = Object.freeze([
  { district:2, label:'Parku Rinia', x:2, z:-13 },
  { district:2, label:'Shëtitorja', x:2, z:-65 },
  { district:1, label:'Piramida', x:2, z:-9 }
].map(({district,label,x,z}) => Object.freeze({
  district, label,
  // Resolve the existing walk surface instead of making a separate course.
  world: Object.freeze(toWorld(district, walkCity(district, {x,z}, {x,z}, true)))
})));

export function startRelay() {
  return {
    index:0, time:relaySeconds, progress:0, fedBack:0,
    status: /** @type {'running'|'complete'|'timeout'|'interrupted'} */ ('running')
  };
}

export function relayView(run, march) {
  const stop = relayStops[run.index], tour = march.tour, camera = march.session?.camera;
  if (!stop || !tour || !camera || run.status !== 'running') return null;
  const player = march.player;
  const local = toLocal(tour.district, stop.world);
  const dx = local.x - player.x, dz = local.z - player.z;
  const distance = Math.hypot(dx, dz);
  const yaw = Math.atan2(-dx, -dz);
  const heading = -yaw - camera.yaw;
  const forward = Math.atan2(Math.sin(heading), Math.cos(heading));
  const driving = (tour.ride?.active ?? -1) >= 0;
  const spectating = camera.kind === 'spectator' || camera.kind === 'overview';
  const settled = Math.hypot(player.vx,player.vz) < .34;
  const blocked = driving || spectating || !tour.walking || !!march.contact.risk || !!march.stagger ||
    !!tour.report?.lens || !!tour.care?.treatment || !!tour.traffic?.hit;
  return { stop, distance, forward, yaw, settled, blocked, driving, nearby:distance <= relayRadius };
}

export function stepRelay(run, march, {held, moving}, dt) {
  if (run.status !== 'running' || !(dt > 0)) return false;
  run.fedBack = Math.max(0, run.fedBack - dt);
  if (march.outcome) {
    run.status = 'interrupted';
    run.progress = 0;
    return false;
  }
  run.time = Math.max(0, run.time - dt);
  if (!run.time) {
    run.status = 'timeout';
    run.progress = 0;
    return false;
  }
  const read = relayView(run, march);
  if (!read || !read.nearby || read.blocked || !read.settled || !held || moving) {
    run.progress = 0;
    return false;
  }
  run.progress = Math.min(relayHoldSeconds, run.progress + dt);
  if (run.progress < relayHoldSeconds) return false;
  run.index++;
  run.fedBack = .8;
  run.progress = 0;
  if (run.index === relayStops.length) run.status = 'complete';
  else if (march.tour) march.tour.destination = relayStops[run.index].district;
  return true;
}

export function relayMedal(timeRemaining) {
  return timeRemaining >= 41 ? 'Ar' : timeRemaining >= 23 ? 'Argjend' : 'Bronz';
}
