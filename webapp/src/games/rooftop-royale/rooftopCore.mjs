/** Fictional rooftop sports courses, in game units. No mapping to real buildings. */
const course=(id,name,limit,rows)=>Object.freeze({id,name,limit,roofs:Object.freeze(
  rows.map(([x,start,end,width,y,gate],i)=>Object.freeze({
    i,x,start,end,width,y,gate:gate||null,
  })),
)});
export const ROOFTOP_COURSES=Object.freeze([
  course('atrium','Atrium Circuit',60,[
    [0,0,19,13,0],[.8,22,40,11,.15,'checkpoint'],[-.7,43.3,60,11,.42],
    [.5,63.3,80,11,.13,'checkpoint'],[0,83.4,102,12,.30,'finish'],
  ]),
  course('terraces','Terrace Circuit',57,[
    [0,0,18,12,0],[1.8,22,38,10,.35,'checkpoint'],[-1.7,42.4,58,9,.76],
    [1.7,62.2,78,9,.48,'checkpoint'],[-.5,82.5,102,10,.95,'finish'],
  ]),
  course('skyline','Skyline Circuit',54,[
    [0,0,17,11,0],[-2.1,21.5,35.5,8,.50,'checkpoint'],[2.6,40.4,54.5,8,.83],
    [-2.2,59.2,75,8,1.18,'checkpoint'],[.6,79.7,99.5,9,1.55,'finish'],
  ]),
]);
export const SKILL_STEP=1/60;
export const FALL_PENALTY=1.5;
const GRAVITY=22.5, JUMP_SPEED=10.4, MAX_STEER=4.8, TOES=.13, LIP_GRACE=.18;
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const toward=(value,target,amount)=>value+clamp(target-value,-amount,amount);
export function roofAt(course,x,z){
  return course.roofs.find(r=>z>=r.start&&z<=r.end&&Math.abs(x-r.x)<=r.width/2-TOES)??null;
}
function makeRunner(roof,rival=false){
  return {x:roof.x+(rival?.9:-.9),z:roof.start+2.5,y:roof.y,vx:0,vy:0,vz:0,roof:roof.i,
    grounded:true,lipGrace:LIP_GRACE,checkpoint:roof.i,checkpoints:0,falls:0,finishedAt:null,reset:0};
}
export function createRooftopRun({mode='time-trial',courseId='atrium'}={}){
  const course=ROOFTOP_COURSES.find(c=>c.id===courseId)??ROOFTOP_COURSES[0];
  const cleanMode=mode==='ai'||mode==='vs-ai'?'ai':mode==='career'?'career':'time-trial';
  return {course,mode:cleanMode,t:0,status:'ready',player:makeRunner(course.roofs[0]),
    rival:cleanMode==='ai'?makeRunner(course.roofs[0],true):null,result:null};
}
export function startRooftopRun(state){if(state.status==='ready')state.status='running';}
function respawn(r,course,rival){
  const roof=course.roofs[r.checkpoint];
  Object.assign(r,{...makeRunner(roof,rival),checkpoints:r.checkpoints,falls:r.falls+1,reset:r.reset+1});
}
function updateRunner(r,course,input,dt,t,rival=false){
  if(r.finishedAt!==null)return;
  const steer=clamp(Number.isFinite(input.steer)?input.steer:0,-1,1);
  const px=r.x,pz=r.z,py=r.y;
  const on=roofAt(course,px,pz);
  const move=rival?8.10:input.brake?4.95:8.65;
  r.lipGrace=r.grounded&&on?LIP_GRACE:Math.max(0,r.lipGrace-dt);
  r.vx=toward(r.vx,steer*MAX_STEER,dt*(r.grounded?25:13));
  r.vz=toward(r.vz,move,dt*14);
  if(input.jump&&r.lipGrace>0){r.vy=JUMP_SPEED;r.grounded=false;r.lipGrace=0;}
  r.x+=r.vx*dt;r.z+=r.vz*dt;
  const floor=roofAt(course,r.x,r.z);
  if(r.grounded&&on&&floor?.i===on.i){r.y=floor.y;r.vy=0;}
  else{
    r.grounded=false;r.vy-=GRAVITY*dt;r.y+=r.vy*dt;
    if(floor&&r.vy<=0&&py>=floor.y-.0001&&r.y<=floor.y){
      r.y=floor.y;r.vy=0;r.grounded=true;r.roof=floor.i;
    }
  }
  if(r.grounded&&floor){
    if(floor.gate==='checkpoint'&&floor.i>r.checkpoint&&r.z>floor.start+1.15){
      r.checkpoint=floor.i;r.checkpoints++;
    }
    const total=course.roofs.filter(v=>v.gate==='checkpoint').length;
    if(floor.gate==='finish'&&r.z>=floor.end-4&&r.checkpoints===total)r.finishedAt=t;
  }
  // An invalid landing returns to the last tagged pad (no prolonged fall).
  if(r.y < -3.5||r.z>course.roofs.at(-1).end+6||Math.abs(r.x)>23)respawn(r,course,rival);
}
function rivalInput(r,course){
  const roof=course.roofs[r.roof],next=course.roofs[r.roof+1];
  const approaching=next&&r.z>roof.end-4;
  const target=approaching||!r.grounded&&next?next.x:roof.x;
  return {steer:clamp((target+(r.grounded?.34:0)-r.x)*.66,-1,1),
    jump:!!(next&&r.grounded&&r.z>=roof.end-.7)};
}
export function tickRooftopRun(state,input={},dt=SKILL_STEP){
  if(state.status!=='running'||!Number.isFinite(dt)||!(dt>0))return state;
  const step=Math.min(dt,SKILL_STEP);
  state.t+=step;
  updateRunner(state.player,state.course,input,step,state.t);
  if(state.rival)updateRunner(state.rival,state.course,rivalInput(state.rival,state.course),step,state.t,true);
  const elapsed=state.t+state.player.falls*FALL_PENALTY;
  if(state.player.finishedAt!==null||elapsed>=state.course.limit){
    const status=state.player.finishedAt!==null?'finished':'timeout';
    state.status=status;
    state.result=Object.freeze({mode:state.mode,courseId:state.course.id,status,seconds:Math.min(elapsed,state.course.limit),
      penalties:state.player.falls,checkpoints:state.player.checkpoints,
      totalCheckpoints:state.course.roofs.filter(r=>r.gate==='checkpoint').length,
      placement:status==='finished'&&state.rival?(state.rival.finishedAt!==null&&state.rival.finishedAt<=state.player.finishedAt?2:1):null,
    });
  }
  return state;
}
