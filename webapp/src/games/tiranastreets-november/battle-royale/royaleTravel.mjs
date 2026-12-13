// A short-lived tangent follows the same side of a wall around a corner.
// Recomputing this angle relative to a receding goal made bots ping-pong.
const gap=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const step=(floor,actor,angle,stride)=>{
 const q={x:actor.x,y:actor.y,z:actor.z};
 floor.move(q,Math.cos(angle)*stride,Math.sin(angle)*stride,1.78,.28);
 return q;
};
export function travelToRing(floor,bot,goal,stride,now,neighbors){
 const d=gap(bot,goal),heading=Math.atan2(goal.z-bot.z,goal.x-bot.x);
 const x=Math.cos(heading),z=Math.sin(heading);
 let steer=0;
 // Yield only to entrants ahead at the same level. Offsetting the heading
 // keeps separation within the original step and the swept movement rules.
 for(const other of neighbors){
  if(other===bot||other.health<=0||Math.abs(other.y-bot.y)>1.1)continue;
  const dx=other.x-bot.x,dz=other.z-bot.z;
  if(Math.abs(dx)>1.6||Math.abs(dz)>1.6||dx*x+dz*z<0)continue;
  const separation=dx*x+dz*z,side=dx*z-dz*x;
  if(separation>=1.6||Math.abs(side)>=.85)continue;
  const sign=side===0?1:Math.sign(side);
  steer+=sign*(1-separation/1.6)*(1-Math.abs(side)/.85);
 }
 const angle=heading+Math.max(-.75,Math.min(.75,steer));
 const straight=step(floor,bot,angle,stride);
 // A blocked diagonal slide can appear to make progress but moves back
 // along the obstruction. Leave the tangent only on a clear stride.
 const freeStride=Math.hypot(bot.x+Math.cos(angle)*stride-straight.x,bot.z+Math.sin(angle)*stride-straight.z)<.035;
 if(freeStride&&d-gap(straight,goal)>Math.min(d,stride)*.35){
  bot.wallRun=null;
  return straight;
 }
 const tangent=bot.wallRun;
 if(tangent&&now<tangent.expires){
  const q=step(floor,bot,tangent.angle,stride);
  if(gap(bot,q)>stride*.4)return q;
 }
 const side=bot.side?1:-1;
 for(const turn of [side,-side]){
  const angle=heading+turn*Math.PI/2;
  const q=step(floor,bot,angle,stride);
  if(gap(bot,q)<=stride*.4)continue;
  bot.wallRun={angle,expires:now+2.6};
  return q;
 }
 bot.wallRun=null;
 return straight;
}
