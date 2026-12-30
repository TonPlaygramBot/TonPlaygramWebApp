// Presentation-only coherent motion for the established peaceful leisure cast.
// A single translation preserves every companion's spacing. It never searches
// for new paths, chases an entity, or changes the city/navigation simulation.
const STEP=.125, MAX_TRAVEL=2.5, MIN_TRAVEL=.75, WALK_SPEED=.72;
const headings=[0,Math.PI/4,Math.PI/2,3*Math.PI/4,Math.PI,5*Math.PI/4,3*Math.PI/2,7*Math.PI/4];

function translated(p,walk,distance){
 return {x:p.x+(walk?.x??0)*distance,z:p.z+(walk?.z??0)*distance};
}

/** Preflight the bounded scenic out-and-back motion against every anchor. */
export function findCivicFormationWalk(groups,clear){
 if(!groups.length||typeof clear!=='function')return null;
 const anchors=groups.flatMap(group=>group.anchors);
 let best=null;
 for(const angle of headings){
  const walk={x:Math.cos(angle),z:Math.sin(angle),length:0};
  if(Math.abs(walk.x)<1e-9)walk.x=0;
  if(Math.abs(walk.z)<1e-9)walk.z=0;
  for(let d=STEP;d<=MAX_TRAVEL;d+=STEP){
   if(!anchors.every(p=>clear(translated(p,walk,d))))break;
   walk.length=d;
  }
  if(walk.length>=MIN_TRAVEL&&(!best||walk.length>best.length))best=walk;
  if(best?.length===MAX_TRAVEL)break;
 }
 return best&&Object.freeze(best);
}

/** Translate the complete layout, not just the streamed subset. */
export function offsetCivicFormation(groups,walk,distance){
 if(!walk||!distance)return groups;
 return groups.map(group=>({...group,center:translated(group.center,walk,distance),
  anchors:group.anchors.map(p=>translated(p,walk,distance))}));
}

export function createCivicWalkState(){
 return {position:0,direction:1,travelled:0,pause:1.1,lastTime:undefined,heading:0};
}

/** No catch-up after a suspended frame. If any group's current or next
 * position is blocked, the shared cursor waits; never split the formation
 * or leap past an obstacle. The reversed leg is the same preflighted path. */
export function advanceCivicWalk(state,walk,time,reduceMotion,valid){
 const previous=state.lastTime;
 state.lastTime=Number.isFinite(time)?time:undefined;
 const dt=previous===undefined||!Number.isFinite(time)||time<previous?0:Math.min(time-previous,.1);
 const frame={position:state.position,phase:state.travelled*Math.PI*2/.66,heading:state.heading,speed:0,dt,blocked:false};
 if(!walk||reduceMotion||!(dt>0))return frame;
 if(state.pause>0){state.pause=Math.max(0,state.pause-dt);return frame;}
 const next=Math.max(0,Math.min(walk.length,state.position+state.direction*WALK_SPEED*dt));
 if(!valid(state.position)||!valid(next)){frame.blocked=true;return frame;}
 const step=Math.abs(next-state.position);
 if(step>0){
  state.heading=Math.atan2(walk.x*state.direction,walk.z*state.direction);
  state.position=next;state.travelled+=step;
 }
 if(next===0||next===walk.length){state.direction*=-1;state.pause=1.6;}
 return {...frame,position:state.position,phase:state.travelled*Math.PI*2/.66,
  heading:state.heading,speed:step/dt};
}
