import * as THREE from 'three';

// Keep both ends of the recording fixed. The speed eases down to 45% at
// contact and back to normal at the shoulders, without a timer or extra frames.
export function replayTime(elapsed, duration, focus) {
  const time = THREE.MathUtils.clamp(elapsed, 0, duration);
  if (!Number.isFinite(focus)) return time;
  const delta = time - focus;
  const span = Math.min(550, delta < 0 ? focus : duration - focus);
  if (span <= 0 || Math.abs(delta) >= span) return time;
  return time - 0.55 * delta * (1 - Math.abs(delta) / span) ** 2;
}

// The same snapshots are available for a local stroke and a remote visit.
// Only an active-to-potted transition at a real aperture counts as a pot.
export function createReplayHighlights(frames, centers, radius, foul) {
  const previous = new Map();
  const events = [];
  let contact;
  for (const frame of frames) {
    for (const ball of frame.balls ?? []) {
      const before = previous.get(ball.id);
      previous.set(ball.id, ball);
      if (!before?.active || !before.pos || !ball.pos) continue;
      if (ball.active === false) {
        let nearest = -1;
        let distance = 4 * radius;
        centers.forEach((center, index) => {
          const gap = Math.hypot(center.x - ball.pos.x, center.y - ball.pos.y);
          if (gap < distance) {
            nearest = index;
            distance = gap;
          }
        });
        if (nearest !== -1) {
          events.push({ time: frame.t, index: nearest, foul: Boolean(foul) || ball.id === 'cue' });
        }
      } else if (contact == null && ball.id !== 'cue' &&
        Math.hypot(ball.pos.x - before.pos.x, ball.pos.y - before.pos.y) > radius * 0.01) {
        contact = frame.t;
      }
    }
  }
  const motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const focus = events[0]?.time ?? contact;
  let cursor = 0;
  return (elapsed, duration, now, lighting) => {
    const time = replayTime(elapsed, duration, motion?.matches ? null : focus);
    while (cursor < events.length && events[cursor].time <= time) {
      const event = events[cursor++];
      lighting.pulse(event.index, centers[event.index], now, event.foul);
    }
    lighting.update(now);
    return time;
  };
}

// Fixed GPU storage, with a fading, time-based tail at any capture rate.
export function prepareReplayTrail(trail, height) {
  const geometry = trail.geometry;
  const positions = geometry.getAttribute('position');
  const colors = new THREE.BufferAttribute(new Float32Array(positions.count * 4), 4);
  geometry.setAttribute('color', colors);
  positions.setUsage(THREE.DynamicDrawUsage);
  colors.setUsage(THREE.DynamicDrawUsage);
  trail.frustumCulled = false;
  const lifetime = 540;
  let lastPath, end = 0;
  return (path, time) => {
    trail.visible = false;
    if (!path?.length) return;
    if (path !== lastPath || path[end]?.t > time) end = 0;
    lastPath = path;
    while (end + 1 < path.length && path[end + 1].t <= time) end++;
    let count = 0;
    for (let i = end; i >= 0 && count < positions.count; i--) {
      const sample = path[i];
      const age = time - sample.t;
      if (age < 0 || age > lifetime) break;
      const next = path[i + 1];
      if (i === end && next && next.t > sample.t && age > 0) {
        const alpha = age / (next.t - sample.t);
        positions.setXYZ(count,
          THREE.MathUtils.lerp(sample.pos.x, next.pos.x, alpha), height,
          THREE.MathUtils.lerp(sample.pos.z, next.pos.z, alpha));
        colors.setXYZW(count++, 1, 1, 1, 1);
      }
      const fade = 1 - age / lifetime;
      positions.setXYZ(count, sample.pos.x, height, sample.pos.z);
      colors.setXYZW(count++, 0.25 + fade * 0.75, 0.78 + fade * 0.22, 1, fade * fade);
    }
    if (count < 2) return;
    positions.needsUpdate = colors.needsUpdate = true;
    geometry.setDrawRange(0, count);
    trail.visible = true;
  };
}
