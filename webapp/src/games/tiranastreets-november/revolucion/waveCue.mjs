// The director can bring the next arcade wave forward on a group beat.
// Keep the opening cue, refill cycle and one shared warning per gathering.
// Use the scene's three stage lanes. Nothing tracks an individual actor.
export const waveSpeed=6.5;
const interval=21;
// The observation comes from a resolved contact. A continuous volley
// cannot restart a current warning or bypass a service trip.
export function recentIncident(s) {
  const u=s.session, elapsed=s.elapsed-s.contact?.incidentAt;
  return elapsed>=0 && elapsed<.65 && u?.mode==='free' && !s.duel.practice && !s.tour?.walking &&
    !s.outcome && !s.contact.risk && !s.contact.respite && !u.crowd.line?.time &&
    u.camera.kind!=='spectator' && u.camera.kind!=='overview' &&
    u.director.event!=='calm' && u.director.event!=='disperse';
}
export function nextWave(s) {
  const u=s.session;
  if (!u?.field || s.elapsed<s.waveRetry || !Number.isFinite(s.nextEffect) || s.tour?.walking ||
      u.camera.kind==='spectator' || u.camera.kind==='overview' ||
      u.director.event==='calm' || u.director.event==='disperse') return false;
  const round=s.duel.chorus;
  if (recentIncident(s) && (!s.previousTruck || s.nextEffect-s.elapsed<=interval-8) &&
      !s.hazards.some(h=>h.type==='water')) return true;
  return !!(round && round.until>s.elapsed && round.members.length &&
    round.contacts+round.blocks>=2 && s.previousTruck &&
    s.nextEffect-s.elapsed<=interval-11 && !s.hazards.some(h=>h.type==='water'));
}

export function scheduleWater(s,truck,reactive) {
  const lane=reactive ? s.session.director.focus.x : 0;
  const x=lane>1 ? 3 : lane< -1 ? -3 : 0;
  s.previousTruck=truck.model;
  s.hazards.push({type:'water',source:truck.model,age:-1.8,hit:false,x,z:truck.homeZ});
  if (s.session) s.nextEffect=s.elapsed+interval;
}

// Read the actual patch for the HUD. An absent source or an expired cue
// can't leave an alert behind. The sign follows the same view as movement.
export function waveNotice(s) {
  const u=s.session;
  if (!u?.field || s.tour?.walking || u.camera.kind==='spectator' || u.camera.kind==='overview') return '';
  const h=s.hazards.find(h=>h.type==='water' && h.age<0);
  if (!h) return '';
  const yaw=Math.atan2(h.x-s.player.x,s.player.z-h.z)-u.camera.yaw;
  const arrow='↑↗→↘↓↙←↖'[(Math.round(4*yaw/Math.PI)+8)%8];
  return arrow+' Valë uji · '+(Math.ceil(-10*h.age)/10).toFixed(1)+' s';
}
