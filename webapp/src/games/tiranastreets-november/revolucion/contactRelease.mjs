import { resetBaton } from './batonSequence.mjs';

// A successful resistance and an interrupted escort both release the
// current grip and require a fresh approach after the same recovery time.
export const respiteTime = 1.6;

export function stopSpray(c) {
  c.pepper.ownerId = -1;
  c.pepper.age = c.pepper.range = 0;
}

export function releasePlayer(c) {
  stopSpray(c);
  resetBaton(c.baton);
  if (c.alert) c.alertRest = respiteTime;
  c.alert = c.pressedIn = false;
  c.officer = c.ownerId = -1;
  c.phase = 'idle';
  c.risk = c.distress = 0;
  c.tug = c.resistance = c.pressAge = 0;
  c.pressed = false;
  c.holdAge = -1;
  c.warned = c.stung = false;
  c.contested = c.braced = false;
}

export function breakFree(s,officer) {
  const c = s.contact;
  if (officer.duel) officer.duel.reach = 0;
  c.releasedId = officer.id;
  c.waitForRelease = !!s.resistHeld;
  releasePlayer(c);
  c.respite = 1;
  s.notice = 'Broke free · Regroup';
  s.noticeTime = respiteTime;
  s.events.push('rally');
}
