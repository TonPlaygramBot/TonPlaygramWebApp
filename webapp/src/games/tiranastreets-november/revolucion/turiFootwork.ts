import { MathUtils, Vector3, type Group } from 'three';

const turnStep=.85; // radians of root travel between alternating footfalls

// Distribute a full reversal over several frames even with a fast stick flick.
function follow(current:number, goal:number, dt:number) {
  return current+MathUtils.clamp(MathUtils.damp(current,goal,21,dt)-current,-6.5*dt,6.5*dt);
}

// The authored cycle always walks forward. Read the final model basis and
// displacement in city metres so a street changing its local axes, a moving
// camera, or sliding along a wall cannot reverse the footwork.
export function createTuriFootwork(model: Group) {
  const step = {x:0, z:1, pivot:0, phase:0, transfer:0, plant:0, sprint:0};
  let previousX=0, previousZ=0, yaw=0, ready=false;
  let side=0, ahead=1, turnGap=0, speed=0, stopped=.12;
  function reset() {
    side=turnGap=speed=step.transfer=step.plant=step.sprint=0;
    stopped=.12;
    ahead=1;
    step.x=step.phase=step.pivot=0;
    step.z=1;
  }
  return (dt:number, moving:number, enabled:boolean, calm:boolean) => {
    model.updateWorldMatrix(true,false);
    const m=model.matrixWorld.elements;
    const dx=m[12]-previousX, dz=m[14]-previousZ;
    const facing=Math.atan2(m[8],m[10]);
    const angle=Math.atan2(Math.sin(facing-yaw),Math.cos(facing-yaw));
    const distance=Math.hypot(dx,dz);
    previousX=m[12]; previousZ=m[14]; yaw=facing;
    const continuous=ready && enabled && dt<.25 && distance<=dt*13+.16;
    ready=enabled;
    if(!continuous)reset();
    if(!continuous || dt<=0)return step;

    // Blend the two signed components independently. A reversal passes
    // through a shorter stride, never a normalized zero vector or a spin.
    // 90/120 Hz displays can sample the same 60 Hz position twice.
    // Keep that direction through a tick or a short stop blend. Otherwise
    // each duplicate pulls the knees forward in the middle of a shuffle.
    stopped=distance>1e-5 ? 0 : stopped+dt;
    step.plant=moving*(1-MathUtils.smoothstep(stopped,.025,.12));
    if(distance>1e-5){
      side=(m[0]*dx+m[2]*dz)/distance;
      ahead=(m[8]*dx+m[10]*dz)/distance;
    }else if(!moving){
      side=0;
      ahead=1;
    }
    const weight=moving*MathUtils.smoothstep(1-ahead,.0005,.045);
    step.x=follow(step.x,side*weight,dt);
    step.z=follow(step.z,1+(ahead-1)*weight,dt);

    // Transfer weight through a pair of short steps instead of spinning
    // both boots on the spot. Advance by angular travel, not frame count.
    // Measure the rate between successive yaw samples. Keep the last
    // rate for duplicate renders, but never accumulate their angles.
    if(Math.abs(angle)>1e-6){
      speed=Math.abs(angle)<.48 ? angle/(dt+turnGap) : 0;
      turnGap=0;
    }else{
      turnGap+=dt;
      if(turnGap>=1/60)turnGap=speed=0;
    }
    const turn=Math.abs(speed)<10 ?
      (1-moving)*Math.sign(speed)*MathUtils.smoothstep(Math.abs(speed),.18,1.1) : 0;
    step.pivot=calm ? 0 : MathUtils.damp(step.pivot,turn,19,dt);
    // The shoulders lead in the current direction. A change of mind
    // reverses the lifted boot's path without flipping its support leg.
    step.transfer=calm ? 0 : MathUtils.damp(step.transfer,Math.abs(turn),19,dt);
    if(turn && !calm)step.phase=(step.phase+angle*Math.PI/turnStep+2*Math.PI)%(2*Math.PI);
    return step;
  };
}

// Use the same distance ratio for the clock and the actual boot path.
// Once cadence reaches its ceiling the lateral sprint needs more reach.
export const strideRatio=(lateral:number,sprint=0)=>1-(.36-.30*sprint)*lateral*lateral;

export type Footwork = ReturnType<ReturnType<typeof createTuriFootwork>>;

// Rotate only the stride offset. The ankles keep separate lanes on a
// sidestep, and a backwards stride still rolls over the original toe.
export function placeTuriBoot(step:Footwork, ankle:Vector3, toeZ:number, sign:number) {
  const side=Math.abs(step.x);
  const stride=toeZ-.10;
  // A shuffle has a shorter swing than a forward run. Keep the centre
  // of the planted toe path linear, then ease the outer reach of the leg.
  const cross=(toeZ-.016)*strideRatio(step.x,step.sprint);
  const limit=.155+.034*step.sprint;
  const extension=Math.max(0,Math.abs(cross)-limit);
  const reach=extension ? Math.sign(cross)*(limit+.068*Math.tanh(extension/.068)) : cross;
  ankle.x=MathUtils.lerp(ankle.x,sign*(.283+.034*step.sprint),side) + step.x*reach;
  if(ankle.y>.38){
    const lift=.38+.12*Math.tanh((ankle.y-.38)/.12);
    ankle.y=MathUtils.lerp(ankle.y,lift,Math.min(1,side+Math.max(0,-step.z)));
  }
  // Cancel the full heel roll in a shuffle. Keep the shorter reach when
  // walking backwards so the knee can still bend at toe-off.
  const depth=.42+.18*side;
  ankle.z+=MathUtils.clamp(stride,-depth,depth)*(step.z-1)+sign*.072*side;
  if(!step.transfer)return 0;
  // In the stance half (1..2), cancel root yaw exactly. During swing,
  // catch up with the new heading while the sole clears the pavement.
  const beat=(step.phase/Math.PI+(sign<0 ? 1 : 0))%2;
  const twist=turnStep*step.transfer*(2*MathUtils.smootherstep(beat,0,1)-beat-.5);
  const s=Math.sin(twist), c=Math.cos(twist);
  const lift=Math.max(0,sign*Math.sin(step.phase));
  ankle.set(c*ankle.x+s*ankle.z,ankle.y+.065*step.transfer*lift*lift,c*ankle.z-s*ankle.x);
  return twist;
}

// Hold the supporting toe in the street frame through the short contact
// interval. The sole keeps the clip's roll and is free before toe-off.
// Limit the correction on a sudden change of direction or a long sprint.
export function createToePlant() {
  const anchor=new Vector3(), delta=new Vector3();
  let planted=false;
  function place(weight:number, ankle:Vector3, toe:Vector3, height:number) {
    if (!weight || height>.165) {
      planted=false;
      return;
    }
    if (!planted && height<.075) {
      anchor.copy(toe);
      planted=true;
    }
    if (!planted) return;
    delta.subVectors(anchor,toe);
    delta.y=0;
    delta.clampLength(0,.065);
    ankle.addScaledVector(delta,weight*(1-MathUtils.smoothstep(height,.07,.165)));
  }
  return {place,reset(){planted=false;}};
}
