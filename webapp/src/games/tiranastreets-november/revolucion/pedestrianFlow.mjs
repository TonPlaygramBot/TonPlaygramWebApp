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

function room(a,world,x,z) {
  from.x=a.x;
  from.z=a.z;
  from.y=to.y=(a.level ?? 0)+.55;
  to.x=a.x+x;
  to.z=a.z+z;
  return Math.abs(to.x)<8.3 && to.z<2.6 && to.z>-69.6 &&
    (!world || !sweep(world,from,to,.3,null));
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
    if (free && crowd.tick && (crowd.tick+a.id)%6===0) select(a,crowd,world,nearby,clear);
    const b=crowd.agents[plan.other];
    if (plan.remaining && (!b || b.hidden || b.visible===false || b.held ||
        (a.x-b.x)**2+(a.z-b.z)**2>3.6**2 || !clear(world,a,b))) plan.remaining=0;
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
    plan.lean+=(plan.side-plan.lean)*ease;
    plan.glance+=(turn-plan.glance)*ease;
    plan.nod+=(nod-plan.nod)*ease;
  }
}
