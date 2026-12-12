// One reusable event per Free Protest street. This is independent of the
// three permanent star bonuses and of the ball's inventory/animation.
export function startLight() {
  return { phase:'idle', source:'drone', age:0, x:0,y:0,z:0, fromX:0,fromY:0,fromZ:0,toX:0,toZ:0 };
}
function near(s,light) {
  return Math.hypot(s.player.x-light.x,s.player.z-light.z) < 2;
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
export function stepLight(s,input,dt) {
  const l=s.duel.light;
  const {camera,director,item}=s.session;
  l.age+=dt;
  if (l.phase==='idle') {
    if (l.age<9 || director.event==='disperse' || s.session.camera.kind==='spectator') return input;
    const source=l.source==='drone' ? s.duel.drone :
      s.duel.actors.find(a=>a.unit==='fnsh' && !a.dispersing && !a.duel.painted);
    if (!source || source.painted || source.active===false) {
      l.age=0;
      l.source=l.source==='drone'?'fnsh':'drone';
      return input;
    }
    startArc(l,source,director.focus,'arrive');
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
    if (stopped || l.age>=7 || p.action || p.selected || s.art) l.phase='fade';
  } else if (l.phase==='cloud') {
    if (!s.starMist.glove.taken && near(s,l)) {
      s.stamina=Math.max(0,s.stamina-dt*7);
    }
    if (l.age>=7) l.phase='fade';
  } else {
    const t=Math.min(1,l.age/(l.phase==='return' ? .8 : 1.65));
    l.x=l.fromX+(l.toX-l.fromX)*t;
    l.z=l.fromZ+(l.toZ-l.fromZ)*t;
    l.y=l.fromY+(.78-l.fromY)*t+Math.sin(t*Math.PI)*1.55;
    if (t>=1) { l.phase=l.phase==='return'?'fade':'cloud'; l.age=0; }
  }
  if (l.phase==='fade') {
    l.phase='idle'; l.age=0;
    l.source=l.source==='drone'?'fnsh':'drone';
  }
  return use ? {...input,use:false} : input;
}
