// One run, seven local results. A positive balance belongs to the march.
// The campaign save and the parked district simulation never advance it.
export function startContest(count) {
  return {
    goal:Math.floor(count/2)+1, winner:'', acknowledged:false, police:/** @type {number[]} */ ([]),
    zones:Array.from({length:count},()=>({
      lead:0, owner:'', started:false, marchAway:0, policeAway:0, reason:''
    }))
  };
}

function contribution(a) {
  if (a.hidden || a.visible===false || a.held || a.relocating || a.duel?.withdraw ||
      a.duel?.fall || a.state==='stumble' || a.slipAge>=0 || a.injury>0) return 0;
  // Values in a live crowd are already on the 0..100 scale. Read actor
  // state, never cosmetic particles, repeated hits or camera visibility.
  const ready=.46*(a.duel?.health??100)+.32*a.resolve+.22*a.morale;
  return Math.min(1,ready/85)*(a.eyeSting ? .55 : 1);
}

// Compare fractions so adding marchers or changing the density does not
// award a district just for spawning a larger side.
function measure(s,zone,dt) {
  const u=s.session;
  let march=0, police=0, m=0, p=0;
  zone.marchAway=zone.policeAway=0;
  for (const a of u.crowd.agents) {
    if (a.helper || a.mounted) continue;
    const value=contribution(a);
    if (a.side>0) {
      m++;
      march+=value;
      if (!value) zone.marchAway++;
    } else {
      p++;
      police+=value;
      if (!value) zone.policeAway++;
    }
  }
  if (!m || !p || Math.hypot(s.player.x-u.director.focus.x,s.player.z-u.director.focus.z)>12) return;
  if (u.near || s.duel.score || u.rounds || u.push || s.contact.risk || s.duel.engaged) zone.started=true;
  if (!zone.started) return;
  const diff=(march/m)-(police/p);
  if (Math.abs(diff)>.1) {
    zone.lead+=Math.sign(diff)*Math.min(.4,(Math.abs(diff)-.1)*.78)*dt;
    zone.lead=Math.max(-1,Math.min(1,zone.lead));
  } else {
    zone.lead=Math.sign(zone.lead)*Math.max(0,Math.abs(zone.lead)-dt*.04);
  }
}

// Called once at the end of a live step, after contact and health have
// settled. A physical exit can save an existing objective with dt=0.
export function decideDistrict(s,objective,dt) {
  const t=s.tour, board=t.contest;
  if (!board) return objective;
  const i=t.district, zone=board.zones[i], u=s.session;
  if (zone.owner || u.camera.kind==='spectator' || u.camera.kind==='overview') return false;
  if (dt>0) measure(s,zone,dt);
  const stopped=s.outcome==='arrested' || u.exhausted || s.duel.player.health<=0;
  if (!stopped && !objective && Math.abs(zone.lead)<1-1e-8) return false;
  const won=!stopped && (objective || zone.lead>0);
  zone.owner=won?'marchers':'police';
  zone.reason=s.outcome==='arrested'?'arrest':stopped?'recovery':objective?'objective':'control';
  zone.lead=won?1:-1;
  if (!won) board.police.push(i);
  const tally=won?t.completed.length+1:board.police.length;
  if (!board.winner && tally>=board.goal) {
    board.winner=zone.owner;
    if (!s.outcome) {
      s.outcome=won?'win':'dispersed';
      s.events.push(won?'win':'lose');
    }
  }
  return won;
}

export function contestReadings(t) {
  if (!t.contest) return null;
  const {goal,winner,police,zones}=t.contest, area=zones[t.district];
  return {goal,winner,acknowledged:t.contest.acknowledged,police:[...police],owner:area.owner,reason:area.reason,
    lead:Math.round(area.lead*100),marchAway:area.marchAway,policeAway:area.policeAway};
}
