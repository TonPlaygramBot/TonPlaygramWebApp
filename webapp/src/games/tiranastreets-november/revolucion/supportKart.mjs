import { clearPath, sweep } from './arcadePhysics.mjs';
import { toLocal } from './cityWalk.mjs';
import { eligible, noPatient, patient } from './fieldTeams.mjs';

// A small return shuttle for the first-aid team. The entrance bay ends
// before the first truck and leaves a path to the street pickups. The
// passenger side faces the gathering. Reverse out on the same clear strip.
const home = -1.8, stop = -15;
const radius = 11;

export function createSupportKart() {
  return {x:-7.48,z:home,speed:0,distance:0,signal:0,phase:'ready',supporting:0};
}

function occupied(s,k,z) {
  const dir = Math.sign(z-k.z);
  // One short sweep ahead of the full width, including the side seat.
  const x = k.x+.23;
  if (sweep(s,{x,z:k.z},{x,z:z+dir*.14},.995,null)) return true;
  function inPath(p,margin) {
    return !p.hidden && p.visible!==false && Math.abs(p.x-x)<1+margin &&
      Math.abs(p.z-z)<1.05+margin && dir*(p.z-k.z)>-.01;
  }
  if (inPath(s.player,.65)) return true;
  for (const p of s.session.field.press.crew) if (inPath(p,.55)) return true;
  for (const a of s.session.crowd.agents) if (inPath(a,.55)) return true;
  const {district,ride} = s.tour;
  for (const id of ride.near) if (inPath(toLocal(district,ride.parked[id]),1.25)) return true;
  return false;
}

const needsHelp = p=>eligible(p) && Math.abs(p.level??0)<.35;
const marcherNeedsHelp = p=>p.side>0 && needsHelp(p);

// Reinforce an existing, uninterrupted volunteer visit. The field team
// remains the sole owner of assignment, interruption, completion and rewards.
function currentPatient(s,k,h) {
  if (!h.aiding || h.patient===noPatient) return;
  const p=patient(s,h.patient);
  if (!p || p.assigned!==h.id || !(p.help>0) || !needsHelp(p) ||
      (p.x-k.x)**2 + (p.z-k.z)**2 > radius*radius || !clearPath(s,k,p)) return;
  return p;
}

export function stepSupportKart(s,dt) {
  const u=s.session, f=u?.field;
  if (!(dt>0) || s.outcome || s.paused || !f || u.mode!=='free' || !s.tour?.ride || s.tour.walking) return;
  const k=f.kart ??= createSupportKart();
  // Follow the public gathering, never a particular participant. Injuries
  // change the signal and request a stop, not the vehicle's heading.
  const present = needsHelp(f.player) || f.press.crew.some(needsHelp) ||
    u.crowd.agents.some(marcherNeedsHelp);
  const busy=present || u.director.event==='arrival' || u.director.event==='march' ||
    u.director.event==='clash' || u.director.event==='disperse';
  const goal=busy ? Math.max(stop,Math.min(home,u.director.focus.z+4)) : home;
  const delta=goal-k.z;
  const direction=Math.sign(delta);
  const wanted=direction*Math.min(direction<0?3.7:1.8,Math.sqrt(8*Math.abs(delta)));
  const speed=k.speed+Math.max(-dt*4,Math.min(dt*4,wanted-k.speed));
  const z=k.z+(Math.sign(speed)===direction && Math.abs(delta)<=Math.abs(speed*dt)?delta:speed*dt);
  const blocked=z!==k.z && occupied(s,k,z);
  if (!blocked) k.z=z;
  k.distance=home-k.z;
  k.speed=blocked || k.z===goal ? 0 : speed;
  k.phase=blocked?'yield':k.speed<0?'arrive':k.speed>0?'return':busy?'support':'ready';
  k.signal=Math.max(0,Math.min(1,k.signal+(present && !k.speed ? 3 : -5)*dt));
  k.supporting=0;
  if (present && !k.speed && k.signal>=.5) {
    for (const id of f.helpers) {
      const p=currentPatient(s,k,u.crowd.agents[id]);
      if (!p) continue;
      p.help+=dt*.5;
      k.supporting++;
    }
  }
}
