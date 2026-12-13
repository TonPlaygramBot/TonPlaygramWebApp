// Last metres of a courier stop. The contract and map pin stay fixed. A
// temporary curb handoff is allowed only if a vehicle covers the stop itself.
export function courierArrival(sim) {
  const stop=sim.dispatch?.target;
  if(!stop || sim.mission.type!=='free')return;
  const {player:p,body:b,world}=sim;
  const gap=Math.hypot(p.x-stop.x,p.z-stop.z);
  if(gap>26||p.health<=0||p.arrest||p.aircraftId||sim.lanaSki?.current)return;
  const floor=world.surface(stop.x,stop.z);
  const point={x:stop.x,z:stop.z,y:floor+1.2};
  const view={id:sim.dispatch.targetId,point,ready:false,hint:'',blocked:false};
  const job=sim.dispatch.active;
  if(job?.kind==='circuit') {
    view.desk=job.stage===0?'collect':job.stage===job.stops.length-1?'return':'deliver';
    view.packages=Math.max(0,job.stops.length-1-Math.max(job.stage,1));
  }
  if(p.carId||gap>=10)return view;
  if(!b.grounded || b.aim){
    view.hint=!b.grounded?'Land first':'Lower aim';
    return view;
  }
  if(Math.abs(b.y-floor)>=1.5){
    view.blocked=true;
    view.hint='At street level';
    return view;
  }
  const eye=sim.eye(), cars=sim.cars();
  const clear=world.clear(eye,point,cars);
  if(!clear){
    // A building, fence or intervening car must not become a shortcut.
    // Check static sight first, then whether the pin itself is inside a car.
    if(world.clear(eye,point)&&!world.clear({...point,y:floor+2},point,cars)){
      const edge=curbPoint(world,eye,cars,point);
      if(edge)view.point=edge;
    }
    if(view.point===point){
      view.blocked=true;
      view.hint='Try another side';
      return view;
    }
  }
  const dx=view.point.x-eye.x,dz=view.point.z-eye.z;
  const length=Math.hypot(dx,dz);
  const right=dx*Math.cos(b.yaw)-dz*Math.sin(b.yaw);
  const ahead=-dx*Math.sin(b.yaw)-dz*Math.cos(b.yaw);
  if(length<.35)view.hint='Step back';
  else if(ahead<-.9*length)view.hint='Turn around';
  else if(ahead<.55*length)view.hint=right>0?'Turn right':'Turn left';
  else if(gap>=4||Math.hypot(length,view.point.y-eye.y)>4)view.hint='Move closer';
  else view.hint=view.point.y<eye.y?'Look down':'Look up';
  return view;
}

// Eight fixed spots prevent a waiting handoff from sliding towards the player.
// Start on the player's side. Validate both the sidewalk and the complete
// path from the original desk so the alternative cannot cross a wall or step.
function curbPoint(world,eye,cars,point){
  const start=Math.round(Math.atan2(eye.z-point.z,eye.x-point.x)*4/Math.PI);
  for(const i of [0,1,-1,2,-2,3,-3,4]){
    const angle=(start+i)*Math.PI/4;
    const x=point.x+1.75*Math.cos(angle),z=point.z+1.75*Math.sin(angle);
    const y=world.surface(x,z);
    if(Math.abs(y+1.2-point.y)>.35||!world.clearance({x,y:y+.08,z},1.78,.32))continue;
    const edge={x,y:y+1.2,z};
    if(!world.clear(point,edge)||!world.clear(eye,edge,cars))continue;
    if(!world.clear({...edge,y:y+.12},edge,cars))continue;
    return edge;
  }
}
