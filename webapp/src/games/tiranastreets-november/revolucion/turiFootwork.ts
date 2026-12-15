import { MathUtils, type Vector3, type Group } from 'three';

// Distribute a full reversal over several frames even with a fast stick flick.
function follow(current:number, goal:number, dt:number) {
  return current+MathUtils.clamp(MathUtils.damp(current,goal,21,dt)-current,-8*dt,8*dt);
}

// The authored cycle always walks forward. Read the final model basis and
// displacement in city metres so a street changing its local axes, a moving
// camera, or sliding along a wall cannot reverse the footwork.
export function createTuriFootwork(model: Group) {
  const step = {x:0, z:1, pivot:0, phase:0};
  let previousX=0, previousZ=0, yaw=0, ready=false;
  function reset() {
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
    const side=distance>1e-5 ? (m[0]*dx+m[2]*dz)/distance : 0;
    const ahead=distance>1e-5 ? (m[8]*dx+m[10]*dz)/distance : 1;
    const weight=moving*MathUtils.smoothstep(1-ahead,.0005,.045);
    step.x=follow(step.x,side*weight,dt);
    step.z=follow(step.z,1+(ahead-1)*weight,dt);

    // Transfer weight through a pair of short steps instead of spinning
    // both boots on the spot. Advance by angular travel, not frame count.
    const speed=angle/dt;
    const turn=Math.abs(angle)<.48 && Math.abs(speed)<10 ?
      (1-moving)*Math.sign(speed)*MathUtils.smoothstep(Math.abs(speed),.25,2.4) : 0;
    step.pivot=calm ? 0 : MathUtils.damp(step.pivot,turn,19,dt);
    if(turn && !calm)step.phase=(step.phase+Math.abs(angle)*Math.PI/.85)%(2*Math.PI);
    return step;
  };
}

export type Footwork = ReturnType<ReturnType<typeof createTuriFootwork>>;

// Rotate only the stride offset. The ankles keep separate lanes on a
// sidestep, and a backwards stride still rolls over the original toe.
export function placeTuriBoot(step:Footwork, ankle:Vector3, toeZ:number, sign:number) {
  const side=Math.abs(step.x);
  const stride=toeZ-.10;
  // A shuffle has a shorter swing than a forward run. Keep the centre
  // of the planted toe path linear, then ease the outer reach of the leg.
  const cross=toeZ-.016, extension=Math.max(0,Math.abs(cross)-.155);
  const reach=extension ? Math.sign(cross)*(.155+.068*Math.tanh(extension/.068)) : cross;
  ankle.x=MathUtils.lerp(ankle.x,sign*.283,side) + step.x*reach;
  if(ankle.y>.38){
    const lift=.38+.12*Math.tanh((ankle.y-.38)/.12);
    ankle.y=MathUtils.lerp(ankle.y,lift,Math.min(1,side+Math.max(0,-step.z)));
  }
  ankle.z+=MathUtils.clamp(stride,-.42,.42)*(step.z-1)+sign*.072*side;
  if(!step.pivot)return 0;
  const twist=-sign*.29*step.pivot*Math.cos(step.phase);
  const s=Math.sin(twist), c=Math.cos(twist);
  const lift=Math.max(0,sign*Math.sin(step.phase));
  ankle.set(c*ankle.x+s*ankle.z,ankle.y+.065*Math.abs(step.pivot)*lift*lift,c*ankle.z-s*ankle.x);
  return twist;
}
