import { sweep } from './arcadePhysics.mjs';

// Decisions use the previous tick's grid, before either body has moved.
// One retained plan per actor, with no ownership of the underlying route.
export function passingState() {
  return {
    other:-1, task:'walk', remaining:0, side:0, offsetX:0, offsetZ:0, brake:0,
    glance:0, nod:0, lean:0, progress:0
  };
}

const clamp=(x,low,high)=>Math.max(low,Math.min(high,x));
const down=a=>a.state==='stumble' || a.state==='recover' || a.slipAge>=0 || a.duel?.fall>0;
const needsSpace=a=>down(a) || a.injury>0 || a.receiving || a.relocating || a.aiding>0 ||
  a.together>0 || a.supportFor>=0 || a.duel?.withdraw>0;
const busy=a=>a.hidden || a.visible===false || a.paired || a.held || a.divert || a.lightStep ||
  a.touching || a.duel?.action || a.duel?.reach || a.duel?.stun || a.duel?.reaction;
const from={x:0,y:0,z:0}, to={x:0,y:0,z:0};
// Turi isn't a grid agent. Keep his plan distinct from an empty slot (-1)
// without inserting him into the neighbourhood lists or changing his input.
const playerId=-2;
export const yieldingToPlayer=plan=>plan.other===playerId;

function room(a,world,x,z) {
  from.x=a.x;
  from.z=a.z;
  from.y=to.y=(a.level ?? 0)+.55;
  to.x=a.x+x;
  to.z=a.z+z;
  return Math.abs(to.x)<8.3 && to.z<2.6 && to.z>-69.6 &&
    (!world || !sweep(world,from,to,.3,null));
}

// A marcher can see an oncoming walker even at rest. Predict closest
// approach, then step across the walking line, never along it. Sample the
// same pre-move grid as ordinary passing so actor order cannot move a gap.
function makeRoom(a,p,crowd,world,nearby,clear) {
  if (a.side<=0 || !p || a.dispersing || a.careRest) return false;
  const dx=p.x-a.x, dz=p.z-a.z;
  const d2=dx*dx+dz*dz;
  if (d2>5.8**2 || d2<.01) return false;
  const plan=a.passing;
  const continuing=yieldingToPlayer(plan) && plan.remaining>0;
  const speed=Math.hypot(p.vx,p.vz);
  // If Turi is standing on this walker's destination, stop short of it.
  // Continually selecting a new side here would make the walker orbit him.
  const occupied=speed<=.48 && d2<1.9**2 && a.goal && !a.baySide &&
    (p.x-a.goal.x)**2+(p.z-a.goal.z)**2<.85**2;
  let vx=a.vx-p.vx, vz=a.vz-p.vz;
  // Keep the intended route during a pass around a stationary person.
  // Predicting from our own sidestep would alternate pass / walk every
  // few ticks as soon as that same sidestep starts to work.
  if (continuing && speed<=.48 && a.goal && !a.baySide && !occupied) {
    const x=a.goal.x-a.x, z=a.goal.z-a.z;
    const pace=a.pace/Math.max(.2,Math.hypot(x,z));
    vx=x*pace-p.vx;
    vz=z*pace-p.vz;
  }
  const speed2=vx*vx+vz*vz;
  if (!occupied) {
    if (!(speed2>.48**2)) return false;
    const t=(dx*vx+dz*vz)/speed2;
    if (t<=0 || t>.84 || (dx-t*vx)**2+(dz-t*vz)**2>1) return false;
  }
  if (!clear(world,a,p)) return false;

  const relative=Math.sqrt(speed2)||1;
  const rx=speed>.48 ? p.vz/speed : -vz/relative;
  const rz=speed>.48 ? -p.vx/speed : vx/relative;
  const across=rx*dx+rz*dz;
  let side=continuing && plan.side ? plan.side : Math.abs(across)>.05 ? -Math.sign(across) : a.id%2 ? 1 : -1;
  const fits=dir=>{
    const x=rx*dir*.94, z=rz*dir*.94;
    if (!room(a,world,x,z)) return false;
    let open=true;
    nearby(crowd,a,2,b=>{
      if (open && (a.x+x-b.x)**2+(a.z+z-b.z)**2<.8**2 && clear(world,a,b)) open=false;
    });
    return open;
  };
  if (occupied) side=0;
  else if (!fits(side)) {
    // Don't reverse through the same person halfway into a sidestep.
    side=(!continuing || !plan.side) && fits(-side) ? -side : 0;
  }
  if (!continuing) plan.progress=0;
  plan.other=playerId;
  plan.remaining=.32;
  plan.task=side ? 'pass' : 'wait';
  plan.side=side;
  const brake=speed>.48 ? .72 : .25;
  plan.brake=occupied ? clamp((1.9-Math.sqrt(d2))/.74,0,1) : side ? brake : .95;
  plan.offsetX=rx*side;
  plan.offsetZ=rz*side;
  return true;
}

// Pick the closest predicted approach in a short time horizon. Passing on
// one's right is reciprocal for oncoming walkers. At a crossing, only one
// yields. Stable actor identity breaks exact ties. A stationary neighbour
// can acknowledge an unsteady companion without leaving their assigned job.
function select(a,crowd,world,nearby,clear) {
  const plan=a.passing;
  const speed=Math.hypot(a.vx,a.vz);
  const ux=speed>.25 ? a.vx/speed : -Math.sin(a.yaw);
  const uz=speed>.25 ? a.vz/speed : -Math.cos(a.yaw);
  let other, best=Infinity, brake=0, side=0;
  nearby(crowd,a,3.2,b=>{
    if (a.side!==b.side || b.hidden || b.visible===false || b.paired || b.held) return;
    const dx=b.x-a.x, dz=b.z-a.z;
    const d2=dx*dx+dz*dz;
    if (d2>10.24 || d2<.01) return;
    const along=ux*dx+uz*dz, across=ux*dz-uz*dx;
    const care=needsSpace(b);
    if (along<-.2 || (speed<.48 && !care)) return;
    const vx=a.vx-b.vx, vz=a.vz-b.vz;
    const approach=vx*dx+vz*dz, v2=vx*vx+vz*vz;
    const time=clamp(approach/(v2||1),0,.83);
    const miss=(dx-vx*time)**2+(dz-vz*time)**2;
    const crossing=Math.abs(ux*b.vz-uz*b.vx)>.57;
    const oncoming=ux*b.vx+uz*b.vz<-.36;
    const passing=speed>=.48 && approach>.14 && miss<(care ? 1.4 : .91)**2 && along>.14;
    if (!passing && !(care && d2<2.8**2)) return;
    if (passing && !care && !oncoming && crossing && a.id<b.id) return;
    const score=(care ? 0 : 4)+time+.15*miss+.04*d2-(b.id===plan.other ? .35 : 0);
    if (score>=best || !clear(world,a,b)) return;
    other=b;
    best=score;
    // For a single-file queue, neither weaving nor overtaking helps.
    const queue=!oncoming && !crossing && !care && ux*b.vx+uz*b.vz>.25;
    side=!passing || queue || crossing && !oncoming && !care ? 0 : across>.13 ? -1 : 1;
    brake=!passing ? 0 : side ? (care ? .38 : .22) : (queue ? .56 : .78);
  });
  if (!other) return;
  if (side && plan.remaining && plan.other===other.id && plan.side) side=plan.side;
  if (side) {
    const fits=dir=>room(a,world,.38*ux-.79*uz*dir,.38*uz+.79*ux*dir);
    if (!fits(side)) {
      if (fits(-side)) side=-side;
      else { side=0; brake=.92; }
    }
  }
  const existing=plan.other===other.id && plan.remaining>0;
  plan.other=other.id;
  plan.remaining=.32;
  if (!existing) plan.progress=0;
  plan.side=side;
  plan.task=side ? 'pass' : brake ? 'wait' : 'check';
  plan.brake=brake;
  plan.offsetX=-uz*side;
  plan.offsetZ=ux*side;
}

export function readPassing(crowd,frame,dt,nearby,clear) {
  const world=frame.blockers;
  for (const a of crowd.agents) {
    const plan=a.passing;
    const free=!busy(a) && !needsSpace(a) && !a.helper && !a.stance && !a.surge &&
      !a.closing && !a.distress && !a.playerTouch && world?.contact?.ownerId!==a.id &&
      world?.contact?.approachId!==a.id && !a.duel?.yieldTime;
    if (!free || !plan.remaining || !crowd.tick) plan.remaining=0;
    else plan.remaining=Math.max(0,plan.remaining-dt);
    if (free && crowd.tick && (crowd.tick+a.id)%6===0 &&
        !makeRoom(a,frame.player,crowd,world,nearby,clear)) select(a,crowd,world,nearby,clear);
    const player=yieldingToPlayer(plan);
    const b=player ? frame.player : crowd.agents[plan.other];
    if (plan.remaining && (!b || b.hidden || b.visible===false || b.held ||
        (a.x-b.x)**2+(a.z-b.z)**2>(player ? 6**2 : 3.6**2) || !clear(world,a,b))) plan.remaining=0;
    if (!plan.remaining) {
      plan.task='walk';
      plan.other=-1;
      plan.side=plan.offsetX=plan.offsetZ=plan.brake=0;
    }
    plan.progress+=dt;
    const ease=1-Math.exp(-10*dt);
    const look=plan.remaining ? Math.atan2(a.x-b.x,a.z-b.z)-a.yaw : 0;
    const turn=clamp(Math.atan2(Math.sin(look),Math.cos(look)),-.65,.65);
    const nod=plan.task==='check' ? .29*Math.sin(Math.PI*Math.min(1,plan.progress/.74)) : 0;
    const lean=player ? plan.offsetX*Math.cos(a.yaw)-plan.offsetZ*Math.sin(a.yaw) : plan.side;
    plan.lean+=(lean-plan.lean)*ease;
    plan.glance+=(turn-plan.glance)*ease;
    plan.nod+=(nod-plan.nod)*ease;
  }
}
