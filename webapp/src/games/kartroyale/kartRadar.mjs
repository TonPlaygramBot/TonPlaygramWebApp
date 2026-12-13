import { KART_LENGTH } from './racingDimensions.mjs';

function racing(racer) {
  return racer && !racer.retired && !racer.disconnected && !racer.finished &&
    Number.isFinite(racer.x) && Number.isFinite(racer.z) && Number.isFinite(racer.yaw);
}

// Use the same driver-relative axes in cockpit and chase views. At yaw zero
// the driver looks down +Z, so Three's screen right is world -X.
export function kartRadar(frame) {
  if (!frame?.playerId || frame.countdown || frame.freeRoam || frame.openSprint ||
      frame.timeTrial || frame.combat || frame.retired || frame.reversing) return null;
  const me = frame.racers?.find(r => r.id === frame.playerId);
  if (!racing(me)) return null;

  const sin = Math.sin(me.yaw), cos = Math.cos(me.yaw);
  const elevation = r => (r.groundY ?? 0) + (r.jumpHeight ?? 0);
  const trackLength = frame.track?.length;
  const contacts = [];
  let left = false, right = false, closing = false;
  for (const r of frame.racers) {
    if (r.id === me.id || !racing(r)) continue;
    const dx = r.x - me.x, dz = r.z - me.z;
    const x = dz * sin - dx * cos, ahead = dz * cos + dx * sin;
    const overlap = ((me.bodyLength || KART_LENGTH) + (r.bodyLength || KART_LENGTH)) / 2;
    if (Math.abs(x) > 4.5 || ahead > overlap || ahead < -10 ||
        Math.abs(elevation(me) - elevation(r)) > 1.6) continue;

    // Keep nearby hairpins and crossing roads out. A rival a lap down can
    // still be alongside, including on opposite sides of the finish line.
    const gap = r.progress - me.progress;
    if (Number.isFinite(gap) && Number.isFinite(trackLength) &&
        Math.abs(gap - Math.round(gap)) * trackLength > 20) continue;
    const angle = me.yaw - r.yaw;
    if (Math.cos(angle) < 0.35) continue;
    const beside = Math.abs(ahead) <= overlap && Math.abs(x) > .5;
    const closingSpeed = r.speed * Math.cos(me.yaw - (r.velocityYaw ?? r.yaw)) -
      me.speed * Math.cos(me.yaw - (me.velocityYaw ?? me.yaw));
    const catching = ahead < -overlap && closingSpeed > 1.5 && -ahead - overlap < closingSpeed * 1.5;
    if (beside && x < 0) left = true;
    if (beside && x > 0) right = true;
    if (catching) closing = true;
    contacts.push({ id: r.id, x, ahead, angle, beside, catching });
  }
  if (!contacts.length) return null;
  return {
    contacts,
    label: left && right ? 'BOTH SIDES' : left ? 'ON LEFT' : right ? 'ON RIGHT' :
      closing ? 'CLOSING' : 'BEHIND'
  };
}
