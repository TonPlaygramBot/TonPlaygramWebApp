import { resolvePoolRoyalCueStrike, stepPoolRoyalClothSpin, resolvePoolRoyalCushionSpin } from './poolRoyaleSpinUtils.js';
import { predictPoolRoyalImpact } from './poolRoyalProAi.js';

const mag = v => Math.hypot(v.x,v.y);
const unit = v => { const m=mag(v); return m>1e-8 ? {x:v.x/m,y:v.y/m} : {x:0,y:0}; };
const dot = (a,b) => a.x*b.x+a.y*b.y;

// The game uses planar, straight pre-impact spin motion. Follow the same
// cloth model to recover the incoming angular velocity at contact, then
// reuse its existing ball-ball and cushion impulse prediction. No live
// ball, camera, network, rule or cue state is modified.
export function billiardsPhysicalGuide({
  incoming, spin, speed, distance, targetNormal, railNormal, railType='rail',
  radius, restitution, ballFriction, cushionRestitution, railFriction, railResponse,
  cutRestitutionScale=1, cutFrictionScale=1, dt=1/120,
  slidingFriction=.126, rollingFriction=.0098, gravity=9.81,
  spinDamping=.04
}) {
  if (!incoming || !Number.isFinite(speed) || speed<=0 || !(radius>0) ||
      !Number.isFinite(distance) || distance<0 || (!targetNormal&&!railNormal)) return null;
  const forward=unit(incoming);
  if(mag(forward)<1e-8)return null;
  const cloth=(state,step=1)=>stepPoolRoyalClothSpin({
    ...state,radius,dt:dt*step,slidingFriction,rollingFriction,gravity,spinDamping
  });
  let state=resolvePoolRoyalCueStrike({spin,direction:forward,speed,radius});
  let left=distance, steps=0;
  // Bound work; substeps limit travel as in the live pool contact solver.
  // These are preview steps, not a second game loop.
  for(;left>1e-7&&steps<1024;steps++){
    const v=mag(state.velocity);
    if(v<.00259)return null;
    const scale=Math.min(1, radius*.25/v);
    const next=cloth(state,scale);
    const travel=mag(next.velocity)*scale;
    if(!(travel>0))return null;
    if(travel>=left){
      state=cloth(state,scale*left/travel);
      left=0;
    }else{state=next;left-=travel;}
  }
  if(left>1e-7)return null;
  let cue, object;
  if(targetNormal){
    const response=predictPoolRoyalImpact(state,targetNormal,radius,restitution,ballFriction);
    if(!response)return null;
    ({cue,object}=response);
  }else if(railResponse){
    cue=railResponse(state);
    if(!cue)return null;
  }else{
    const n=unit(railNormal),cut=railType==='corner'||railType==='cut';
    const impactFactor=Math.max(0,Math.min(1,Math.abs(dot(unit(state.velocity),n))));
    cue=resolvePoolRoyalCushionSpin({...state,normal:n,radius,
      restitution:cushionRestitution*(cut?cutRestitutionScale*(.72+.28*impactFactor):1),
      friction:railFriction*(cut?cutFrictionScale:1)});
  }
  // Show a useful short chord of actual post-contact travel, not a fabricated
  // tangent/follow blend. A draw can initially have nearly no translation;
  // a short sampled trajectory includes its cloth-induced movement.
  const trace=post=>{
    if(!post)return {direction:{x:0,y:0},strength:0};
    let s=post,x=0,y=0;
    for(let i=0;i<30;i++){
      s=cloth(s);
      x+=s.velocity.x;y+=s.velocity.y;
      if(Math.hypot(x,y)>=radius*2)break;
    }
    const direction=unit({x,y});
    return {direction,strength:Math.min(1, Math.hypot(x,y)/Math.max(radius*2,1e-8))};
  };
  return {cue:trace(cue),object:trace(object),contactCue:cue,contactObject:object??null,approachSteps:steps};
}

// Same 2-D polygon boundary used by the uploaded Snooker pocket test.
export function firstGuidePocketPolygonDistance(origin, direction, pockets){
  let nearest=Infinity;
  for(const pocket of pockets??[]){
    const polygon=pocket.polygon??[];
    for(let i=0;i<polygon.length;i++){
      const a=polygon[i],b=polygon[(i+1)%polygon.length];
      const sx=b.x-a.x,sy=b.y-a.y,den=direction.x*sy-direction.y*sx;
      if(Math.abs(den)<1e-10)continue;
      const ax=a.x-origin.x,ay=a.y-origin.y;
      const t=(ax*sy-ay*sx)/den,u=(ax*direction.y-ay*direction.x)/den;
      if(t>=0&&u>=0&&u<=1)nearest=Math.min(nearest,t);
    }
  }
  return nearest;
}

// Scene-local one-entry memo. Exact identity/numeric keys only: no rounding
// that can leave a stale direction as the ball or cue moves. Cache null too.
export function createBilliardsGuideMemo() {
  let key = null, value;
  return {
    read(next, compute) {
      if (key && key.length === next.length && key.every((v, i) => Object.is(v, next[i]))) return value;
      value = compute();
      key = next.slice();
      return value;
    },
    clear() { key = null; value = undefined; }
  };
}

/** Only admit isolated direct contacts on the inner cloth. The existing
 * general guide remains responsible for rails, jaws, cluster and break cases. */
export function canUseFixedTargetGuide({
  cue, target, balls, radius, speed, railLimitX, railLimitY
}) {
  if (!cue?.active || !target?.active || !cue.pos || !target.pos || !Array.isArray(balls) ||
      !balls.includes(cue) || !balls.includes(target) ||
      !(radius>0) || !(speed>0) || !Number.isFinite(railLimitX) || !Number.isFinite(railLimitY)) return false;
  const a=cue.pos,b=target.pos;
  // Full half-tick overshoot + short post-contact chord on either side.
  const wallMargin=4*radius+speed*.5;
  const inside=p=>Math.abs(p.x)<railLimitX-wallMargin && Math.abs(p.y)<railLimitY-wallMargin;
  if(!inside(a)||!inside(b))return false;
  const dx=b.x-a.x,dy=b.y-a.y,len2=dx*dx+dy*dy;
  if(len2<=4*radius*radius)return false;
  const clearance=5*radius+speed*.5;
  for(const ball of balls){
    if(!ball?.active||ball===cue||ball===target)continue;
    const p=ball.pos;
    if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.y))return false;
    const t=Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/len2));
    if(Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)<=clearance)return false;
  }
  return true;
}

/** Visual-only prediction for the fixed 120Hz Snooker clock. The actual
 * scene's detached-ball motion callback supplies velocity and position for
 * each half-tick (including stop/rolling behavior). Unlike the geometric
 * aiming ray, the outgoing lines must use the discrete contact normal. */
export function billiardsFixedTargetGuide({
  incoming, spin, speed, radius, targetOffset, restitution, ballFriction,
  contactEpsilon, stepMotion, maxSteps=2048, traceSteps=60
}) {
  const forward=unit(incoming);
  if (mag(forward)<1e-8 || !(speed>0) || !(radius>0) ||
      !targetOffset || !Number.isFinite(targetOffset.x) || !Number.isFinite(targetOffset.y) ||
      typeof stepMotion !== 'function') return null;
  const initial=resolvePoolRoyalCueStrike({spin,direction:forward,speed,radius});
  let state={...initial,position:{x:0,y:0}};
  const contactRadius=2*radius+contactEpsilon;
  const centerProjection=dot(targetOffset,forward);
  let response=null, steps=0;
  for(;steps<maxSteps;steps++) {
    state=stepMotion(state);
    const offset={x:targetOffset.x-state.position.x,y:targetOffset.y-state.position.y};
    if(mag(offset)<=contactRadius) {
      response=predictPoolRoyalImpact(state,unit(offset),radius,restitution,ballFriction);
      break;
    }
    // This selected target cannot be hit after the planar path passes its
    // center. Suppress outgoing guides rather than claim a ghost collision.
    if(dot(state.position,forward)>centerProjection || mag(state.velocity)===0) break;
  }
  if(!response) return null;
  const trace=post=>{
    let s={...post,position:{x:0,y:0}};
    for(let i=0;i<traceSteps;i++){
      s=stepMotion(s);
      if(mag(s.position)>=radius*2)break;
    }
    return {direction:unit(s.position),strength:Math.min(1,mag(s.position)/(radius*2))};
  };
  return {cue:trace(response.cue),object:trace(response.object),contactCue:response.cue,
    contactObject:response.object,approachSteps:steps+1};
}
