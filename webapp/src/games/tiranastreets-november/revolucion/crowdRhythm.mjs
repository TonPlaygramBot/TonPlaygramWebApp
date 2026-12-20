// Local to each gathering. Use the actor's immutable slot and seeded phase,
// never the order of the visible rigs or the active camera.
export function marchRhythm() {
  return { active:false, phase:'steady', age:0, cycle:0, pressure:0, rest:0, returned:0, participants:0 };
}

const parts = ['lead', 'flag', 'sign', 'voice', 'light', 'echo', 'flag', 'sign', 'voice',
  'light', 'echo', 'flag', 'sign', 'voice', 'light', 'echo', 'sign', 'voice'];

export function dressFront(crowd) {
  const line = crowd.agents.filter(a=>a.side>0 && !a.helper);
  // The first helmet stays near the centre. Fill the nearest available
  // places before using the next row, keeping both volunteer slots intact.
  line.sort((a,b)=>a.depth-b.depth || a.id-b.id);
  const front = line.filter(a => a.depth < .5);
  front.sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset));
  const head = front[0] ?? line[0];
  if (!head) return;
  line.splice(line.indexOf(head),1);
  line.unshift(head);
  const size = Math.min(parts.length, line.length);
  for (let i=0; i<size; ++i) {
    line[i].frontRow=i;
    line[i].part=parts[i];
  }
  crowd.rhythm.active=true;
}

// Read the last complete grid. Integrating stress prevents a single crowded
// tick from breaking the march. A new cycle cannot start during a return.
export function stepRhythm(crowd, frame, dt) {
  const r = crowd.rhythm;
  if (!r.active || dt<=0) return;
  const m = crowd.metrics;
  const hot = frame.event==='clash' && (m.stumbles>0 || m.contacts>=Math.max(2,crowd.agents.length*.05));
  r.pressure=Math.max(0,Math.min(2,r.pressure+dt*(hot ? 1 : -1.5)));
  r.age+=dt;
  r.rest=Math.max(0,r.rest-dt);
  const explicit = frame.event==='disperse';
  if (r.phase==='steady' && (explicit || !r.rest && r.pressure>=1.25 && frame.tension>=60)) {
    r.phase='spread';
    r.cycle++;
    r.age=0;
    r.returned=0;
    r.participants=0;
    for (const a of crowd.agents) {
      if (a.side<0 || a.helper || a.held || a.paired) continue;
      r.participants++;
      a.scattered=true;
      // Distinct onset and recovery per person. A delayed member can see
      // neighbours move before they commit to the same motion.
      a.pauseStep=.08+.105*a.phase+.045*Math.min(5,a.depth);
      a.returnDelay=.16+.11*(a.id%4)+.009*(100-a.morale)+.08*a.phase;
    }
  }
  if (r.phase==='steady') return;
  // An extended dispersal can resume mid-return. Continue from the same
  // positions without replacing the group or counting another incident.
  if (r.phase==='return' && explicit) {
    r.phase='spread';
    r.age=0;
  }
  if (r.phase==='spread' && !explicit && r.age>2.1 && (!hot || r.age>=4.4)) {
    r.phase='return';
    r.age=0;
  }
  let returned=0;
  for (const a of crowd.agents) {
    if (!a.scattered) continue;
    const busy=a.paired || a.held || a.helper || a.injury>0 || a.eyeSting>0 ||
      a.state==='stumble' || a.state==='recover' || a.duel?.fall || a.duel?.withdraw;
    a.returning=false;
    if (busy) {
      a.scatter=0;
      continue;
    }
    if (r.phase==='spread') {
      a.scatter=Math.max(a.scatter, Math.min(1,(r.age-a.pauseStep)*2));
    } else {
      if (r.age>a.returnDelay) a.scatter=Math.max(0,a.scatter-dt*.7);
      const dz = a.z-Math.min(2.8,frame.focus.z+a.depth+2-(frame.ground||0)*.68);
      const dx = a.x-(frame.focus.x+a.offset);
      a.returning=a.scatter<.3 && (dx*dx+dz*dz>4);
      if (!a.scatter && !a.returning) returned++;
    }
  }
  r.returned=returned;
  if (r.phase==='return' && (r.age>=7.5 || r.age>1.6 && returned>=r.participants*.85)) {
    for (const a of crowd.agents) {
      a.scattered=a.returning=false;
      a.scatter=0;
    }
    r.phase='steady';
    r.age=r.pressure=0;
    r.rest=6;
  }
}

// Blend temporary goals through the existing body solver without moving the
// underlying formation slots. Injured marchers and care work have priority.
export function rhythmGoal(a, frame) {
  if (!a.scattered || a.helper || a.held || a.paired || a.injury || a.eyeSting) return;
  const amount=a.scatter;
  if (amount>0) {
    const side=a.offset<0 ? -1 : 1;
    a.goal.x=Math.max(-8.2,Math.min(8.2,a.goal.x+side*amount*(.65+.4*Math.sin(a.phase))));
    a.goal.z=Math.min(2.75, a.goal.z+amount*(1.85+.48*Math.cos(a.phase)));
    a.chanting=false;
  } else if (a.returning) {
    a.goal.x+=.35*(frame.focus.x+a.offset-a.goal.x);
    a.goal.z+=.35*(Math.min(2.8,frame.focus.z+2+a.depth-(frame.ground||0)*.68)-a.goal.z);
  }
}

export function frontBeat(a, time) {
  if (!a.part || a.helper || a.dispersing || a.scattered || a.held || a.paired ||
      a.injury || a.eyeSting || a.duel?.action || a.state!=='chant') return 0;
  const phase = (time + 5 - (a.frontRow%3)*.075) % 4.8;
  switch (a.part) {
    case 'lead': return phase<1.25 || phase>4.2 ? 1 : .36;
    case 'flag': return .88;
    case 'sign': return .72;
    case 'voice': return phase<1.8 ? 1 : .22;
    case 'light': return .61+.33*Math.sin(phase*2.62);
    default: return phase>1.5 && phase<3.8 ? 1 : .23;
  }
}

// The lead and the two supporting voices retain their own rhythm. Deeper
// rows answer for one phrase, then rest their arms instead of waving for
// the entire chant. The shared simulation time survives camera changes.
export function marcherBeat(a, time, calm) {
  if (a.state!=='chant' || a.helper || a.held || a.paired || a.scattered || a.dispersing ||
      a.injury || a.eyeSting || a.duel?.action || a.duel?.fall || a.duel?.stun) return 0;
  if (calm) return .72;
  const age = time-a.answerAt;
  if (a.answerAt>=0 && age>=0 && age<1.15) {
    return .96-.64*Math.max(0,(age-.65)*2);
  }
  if (a.part) return frontBeat(a,time);
  const phrase = (time + 4.8 - .1*a.depth + .42*a.phase) % 4.8;
  return phrase<1.56 ? .84 : .16;
}
