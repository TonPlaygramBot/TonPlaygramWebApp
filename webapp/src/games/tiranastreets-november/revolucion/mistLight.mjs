// One reusable event per Free Protest street. This is independent of the
// three permanent star bonuses and of the ball's inventory/animation.
export const mistRadius = 2;
export const mistLifetime = 7;
export const signalDuration = .78;
const idleDuration = 9 - signalDuration;

export function startLight() {
  return {
    phase:'idle', source:'drone', emitter:-1, age:0, x:0,y:0,z:0, fromX:0,fromY:0,fromZ:0,toX:0,toZ:0,
    chime: /** @type {{kind:string,x:number,z:number}|null} */ (null)
  };
}
function near(s,light) {
  return Math.hypot(s.player.x-light.x,s.player.z-light.z) < mistRadius;
}
export function lightPrompt(s) {
  const l=s.duel.light;
  if (!s.starMist?.glove.taken || s.tour?.walking || s.session.item.phase==='passing') return '';
  return l.phase==='held' ? 'Lësho yllin' : l.phase==='cloud' && near(s,l) ? 'Merr yllin' : '';
}
function startArc(l,source,target,phase) {
  l.fromX=source.x; l.fromY=source.y ?? 1.46; l.fromZ=source.z;
  l.toX=target.x; l.toZ=target.z;
  l.phase=phase; l.age=0;
}

// Sample past positions directly from the same curve for the star's wake.
// This keeps the sparkle spacing identical after pauses and skipped draws.
export function sampleLight(l, age, out) {
  const t=Math.min(1,Math.max(0,age)/(l.phase==='return' ? .8 : 1.65));
  out.x=l.fromX+(l.toX-l.fromX)*t;
  out.z=l.fromZ+(l.toZ-l.fromZ)*t;
  out.y=l.fromY+(.78-l.fromY)*t+Math.sin(t*Math.PI)*1.55;
  return t;
}

function endLight(l) {
  l.phase='idle';
  l.age=0;
  l.emitter=-1;
  l.chime=null;
  l.source=l.source==='drone'?'fnsh':'drone';
}

// A signal still attached to the actor is cancelled on the contact tick.
// Once the star has departed it completes its own independent animation.
export function cancelDroneSignal(l) {
  if (l?.source==='drone' && l.phase==='signal') endLight(l);
}

const available = a => a.unit==='fnsh' && !a.hidden && !a.dispersing && !a.duel.painted && !a.duel.fall;

export function stepLight(s,input,dt) {
  if (!(dt>0)) return input;
  const l=s.duel.light;
  const {camera,director,item}=s.session;
  l.age+=dt;
  const opening=l.phase==='idle';
  if (opening) {
    if (l.age<idleDuration) return input;
    if (director.event==='disperse' || camera.kind==='spectator') {
      l.age=idleDuration; // Do not skip the signal when play resumes.
      return input;
    }
    l.age-=idleDuration;
    l.emitter=l.source==='drone' ? -1 : s.duel.actors.findIndex(available);
    l.phase='signal';
  }
  if (l.phase==='signal') {
    // The glow follows the same visible actor throughout the introduction.
    // Losing that actor cancels the cue rather than moving it to a neighbour.
    const drone=l.source==='drone';
    const source=drone ? s.duel.drone : s.duel.actors[l.emitter];
    if (!source || (drone ? !source.active || source.painted : !available(source)) ||
        director.event==='disperse' || camera.kind==='spectator') {
      endLight(l);
      return input;
    }
    l.x=source.x;
    l.y=drone ? source.y-.25 : 2.14;
    l.z=source.z;
    if (opening) l.chime={kind:drone?'starDrone':'starCrown',x:l.x,z:l.z};
    if (l.age+1e-8<signalDuration) return input;
    startArc(l,l,director.focus,'arrive');
  }
  const use=input.use && lightPrompt(s);
  const p=s.duel.player;
  const stopped=s.stagger || p.stun || p.fall;
  if (use && !stopped && !p.action) {
    if (l.phase==='cloud') {
      if (item.phase==='equipped') { item.phase='packed'; item.poseAge=-1; }
      l.phase='held'; l.age=0;
      s.events.push('pickup');
    } else {
      startArc(l,l,{x:l.x+Math.sin(camera.yaw)*7,z:l.z-Math.cos(camera.yaw)*7},'return');
      s.boost+=2;
      s.events.push('rally');
    }
  }
  if (l.phase==='held') {
    const yaw=camera.yaw;
    l.x=s.player.x+.54*Math.sin(yaw)+.37*Math.cos(yaw);
    l.y=1.12; l.z=s.player.z-.54*Math.cos(yaw)+.37*Math.sin(yaw);
    if (stopped || l.age>=mistLifetime || p.action || p.selected || s.art) l.phase='fade';
  } else if (l.phase==='cloud') {
    if (!s.starMist.glove.taken && near(s,l)) {
      s.stamina=Math.max(0,s.stamina-dt*7);
    }
    if (l.age>=mistLifetime) l.phase='fade';
  } else {
    if (sampleLight(l,l.age,l)===1) {
      l.phase=l.phase==='return'?'fade':'cloud';
      l.age=0;
      if (l.phase==='cloud') l.chime={kind:'starCloud',x:l.x,z:l.z};
    }
  }
  if (l.phase==='fade') endLight(l);
  return use ? {...input,use:false} : input;
}
