import { toptaniFocus, toptaniIndex } from './toptani.mjs';
import { openingFocus } from './crowdLayout.mjs';

// The simulation owns the random stream. Rendering, camera motion and pauses
// must never advance it. A queued event takes effect on the next fixed tick.
export const eventNames = {
  gather: 'Gathering', march: 'Moving march', chant: 'Chant', clash: 'Crowd surge',
  disperse: 'Dispersal', arrival: 'New arrivals', rain: 'Downpour', calm: 'Truce'
};

export function startDirector(seed) {
  return { seed: seed >>> 0, event: 'gather', age: 0, duration: 5, count: 0,
    focus: { x: 0, z: -10 }, target: { x: 0, z: -10 } };
}

function random(d) {
  d.seed = (Math.imul(d.seed, 1664525) + 1013904223) >>> 0;
  return d.seed / 4294967296;
}

function choose(d, tension, metrics, action, count) {
  const roll = random(d);
  const crowded = metrics.contacts >= Math.max(2, count * .045);
  if (d.event === 'disperse') return 'gather';
  if (d.event === 'clash') return tension > 66 || metrics.stumbles ? 'disperse' : 'calm';
  if (tension >= 78 || (crowded && tension > 58)) return 'clash';
  if (metrics.meanMorale < 38 || metrics.stumbles > count * .08) return 'disperse';
  if (roll < .13 && d.event !== 'rain') return 'rain';
  if (action && d.event !== 'chant' && metrics.nearby) return 'chant';
  if (d.event === 'arrival' || d.event === 'gather') return 'march';
  if (tension < 26 && d.event !== 'arrival') return 'arrival';
  return roll < .44 ? 'chant' : roll < .75 ? 'gather' : 'march';
}

export function direct(session, request, dt) {
  const d = session.director, { metrics, agents } = session.crowd;
  // A neighbouring district shares the player's config but owns its index.
  const district = session.index ?? session.config?.district;
  const free = session.mode==='free';
  const junction = free && district===toptaniIndex;
  d.age += dt;
  const override = session.mode === 'sandbox' && Object.hasOwn(eventNames, request);
  const breaking = d.age > 2 && session.tension > 89 && d.event !== 'clash' && d.event !== 'disperse';
  const change = override || breaking || d.age >= d.duration;
  if (change) {
    d.event = override ? request : choose(d, session.tension, metrics, session.action, agents.length);
    d.age = 0;
    d.duration = (d.event === 'clash' ? 3 : 5) + random(d) * 4;
    d.count++;
    if (d.event === 'march' || d.event === 'arrival') {
      d.target.z = junction ? toptaniFocus + random(d) * (-40 - toptaniFocus)
        : d.focus.z < -49 ? -10 : d.focus.z - 9 - random(d) * 7;
      d.target.x = random(d) * 6 - 3;
    } else {
      d.target.x = d.focus.x;
      d.target.z = d.focus.z;
    }
    session.weather = d.event === 'rain' ? 'rain' : session.config.weather;
  }
  // Keep participants gathered around the speaker during a call. The
  // event clock still runs and the march continues from the same spot.
  if (junction) d.target.z = Math.max(toptaniFocus, Math.min(-40, d.target.z));
  else if (free) d.target.z = Math.min(openingFocus(district,free), d.target.z);
  if (session.calling || session.holdOpening) return change;
  const dx = d.target.x - d.focus.x, dz = d.target.z - d.focus.z;
  const ratio = Math.min(1, 1.65 * dt / Math.max(.001, Math.hypot(dx, dz)));
  d.focus.x += dx * ratio;
  d.focus.z += dz * ratio;
  return change;
}
