// Local-only game progress. No wallet, reward ledger or online authority.
export const CAREER_VERSION=1;
const storagePrefix='tonplaygram:private-royale:career:';
const bowl=(id,title,description,goal)=>Object.freeze({id,title,description,goal:Object.freeze(goal)});
const roof=(id,title,description,courseId,maxFalls)=>Object.freeze({
  id,title,description,courseId,goal:Object.freeze({courseId,checkpoints:2,maxFalls}),
});
const PLANS=Object.freeze({
  'bowling-royale':Object.freeze([
    bowl('bowling-first-series','First Series','Finish 10 frames and score at least 65.',{minScore:65,minMarks:0,minStrikes:0}),
    bowl('bowling-lane-reader','Lane Reader','In one full series, score 85 and make at least two strikes or spares in total.',{minScore:85,minMarks:2,minStrikes:0}),
    bowl('bowling-club-final','Club Final','In one full series, score 110 and land at least two strikes.',{minScore:110,minMarks:0,minStrikes:2}),
  ]),
  'rooftop-royale':Object.freeze([
    roof('rooftop-atrium','First Ascent','Finish Atrium after passing both checkpoints.', 'atrium',null),
    roof('rooftop-terraces','Cross the Terraces','Finish Terraces through both checkpoints with at most two falls.', 'terraces',2),
    roof('rooftop-skyline','Skyline Final','Finish Skyline through both checkpoints without a fall.', 'skyline',0),
  ]),
});
export function getCareerPlan(gameId){return Object.hasOwn(PLANS,gameId)?PLANS[gameId]:undefined;}
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const cause=status=>({status});
const key=gameId=>storagePrefix+gameId;
const fresh=()=>({version:CAREER_VERSION,revision:0,attemptSeq:0,completed:[],activeRun:null,lastResult:null});

function validRunId(runId,gameId,attemptSeq){
  if(typeof runId!=='string'||runId.length>110||!runId.startsWith(gameId+':'))return false;
  const parts=runId.split(':');
  const seq=Number(parts[1]);
  return parts.length===3&&String(seq)===parts[1]&&int(seq,1,attemptSeq)&&/^[a-zA-Z0-9_-]{8,64}$/.test(parts[2]);
}
function normalizeTelemetry(gameId,mission,value){
  if(!object(value))return undefined;
  if(gameId==='bowling-royale'){
    const {score,pins,strikes,spares,framesPlayed}=value;
    if(framesPlayed!==10||!int(score,0,300)||!int(pins,0,120)||pins>score||
       !int(strikes,0,10)||!int(spares,0,10)||strikes+spares>framesPlayed)return undefined;
    return {score,pins,strikes,spares,framesPlayed};
  }
  const {courseId,finished,checkpoints,totalCheckpoints,elapsedMs,falls}=value;
  if(courseId!==mission.courseId||typeof finished!=='boolean'||totalCheckpoints!==mission.goal.checkpoints||
     !int(checkpoints,0,totalCheckpoints)||(finished&&checkpoints!==totalCheckpoints)||
     !int(elapsedMs,1,3600000)||!int(falls,0,2400))return undefined;
  return {courseId,finished,checkpoints,totalCheckpoints,elapsedMs,falls};
}
function passedGoal(gameId,mission,value){
  const g=mission.goal;
  return gameId==='bowling-royale'
    ?value.score>=g.minScore&&value.strikes+value.spares>=g.minMarks&&value.strikes>=g.minStrikes
    :value.finished&&value.checkpoints===g.checkpoints&&(g.maxFalls===null||value.falls<=g.maxFalls);
}
function normalizeResult(gameId,missions,result,attemptSeq){
  if(!object(result)||!validRunId(result.runId,gameId,attemptSeq)||typeof result.passed!=='boolean')return undefined;
  const mission=missions.find(m=>m.id===result.missionId);
  if(!mission)return undefined;
  const telemetry=normalizeTelemetry(gameId,mission,result.telemetry);
  if(!telemetry||passedGoal(gameId,mission,telemetry)!==result.passed)return undefined;
  return {runId:result.runId,missionId:mission.id,passed:result.passed,telemetry};
}
function read(storage,gameId){
  const plan=getCareerPlan(gameId);
  if(!plan)return cause('unknown-game');
  let raw;
  try{raw=storage.getItem(key(gameId));}catch{return cause('unavailable');}
  if(raw===null)return {status:'fresh',state:fresh(),plan};
  let s;
  try{s=JSON.parse(raw);}catch{return cause('invalid');}
  if(!object(s))return cause('invalid');
  if(s.version!==CAREER_VERSION)return cause('unsupported');
  if(!int(s.revision,1,Number.MAX_SAFE_INTEGER-1)||!int(s.attemptSeq,1,s.revision)||
     !Array.isArray(s.completed)||s.completed.length>plan.length)return cause('invalid');
  const completed=[];
  const runIds=new Set();
  for(let i=0;i<s.completed.length;i++){
    const result=normalizeResult(gameId,plan,s.completed[i],s.attemptSeq);
    if(!result||!result.passed||result.missionId!==plan[i].id||runIds.has(result.runId))return cause('invalid');
    completed.push(result);runIds.add(result.runId);
  }
  const lastResult=s.lastResult===null?null:normalizeResult(gameId,plan,s.lastResult,s.attemptSeq);
  if(lastResult===undefined)return cause('invalid');
  const lastIndex=lastResult?plan.findIndex(m=>m.id===lastResult.missionId):-1;
  if(lastResult&&(lastResult.passed?lastIndex>=completed.length:lastIndex>completed.length))return cause('invalid');
  const rawRun=s.activeRun;
  let activeRun=null;
  if(rawRun!==null){
    if(!object(rawRun)||!validRunId(rawRun.runId,gameId,s.attemptSeq)||
       Number(rawRun.runId.split(':')[1])!==s.attemptSeq||runIds.has(rawRun.runId)||
       rawRun.runId===lastResult?.runId)return cause('invalid');
    const idx=plan.findIndex(m=>m.id===rawRun.missionId);
    if(idx<0||idx>completed.length)return cause('invalid');
    activeRun={runId:rawRun.runId,missionId:rawRun.missionId};
  }else if(!lastResult)return cause('invalid');
  return {status:'ok',plan,state:{version:CAREER_VERSION,revision:s.revision,attemptSeq:s.attemptSeq,completed,activeRun,lastResult}};
}
function view(snapshot){
  const {plan,state}=snapshot;
  if(!plan||!state)return snapshot;
  const active=state.activeRun;
  const mission=active&&plan.find(m=>m.id===active.missionId);
  return {status:snapshot.status,activeRun:mission?{...active,...(mission.courseId?{courseId:mission.courseId}:{})}:null,
    lastResult:state.lastResult,
    missions:plan.map((m,i)=>({...m,status:i<state.completed.length?'completed':i===state.completed.length?'available':'locked',
      firstResult:state.completed[i]??null}))};
}
export function readCareerProgress(storage,gameId){return view(read(storage,gameId));}
function randomToken(){
  if(typeof globalThis.crypto?.randomUUID==='function')return globalThis.crypto.randomUUID();
  return [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
}
function save(storage,gameId,state){
  try{storage.setItem(key(gameId),JSON.stringify(state));return true;}catch{return false;}
}
// Exactly one active run per local game profile. A retry explicitly replaces it.
export function beginCareerRun(storage,gameId,missionId){
  const s=read(storage,gameId);
  if(!s.state)return cause(s.status);
  const index=s.plan.findIndex(m=>m.id===missionId);
  if(index<0)return cause('unknown-mission');
  if(index>s.state.completed.length)return cause('locked-mission');
  if(s.state.revision>=Number.MAX_SAFE_INTEGER-1)return cause('unsupported');
  const attemptSeq=s.state.attemptSeq+1;
  let token;
  try{token=randomToken();}catch{return cause('unavailable');}
  const runId=gameId+':'+attemptSeq+':'+token;
  const state={...s.state,revision:s.state.revision+1,attemptSeq,activeRun:{runId,missionId}};
  if(!save(storage,gameId,state))return cause('unavailable');
  const progress=view({...s,status:'ok',state});
  return {status:'started',run:progress.activeRun,progress};
}
export function commitCareerResult(storage,gameId,value){
  const s=read(storage,gameId);
  if(!s.state)return cause(s.status);
  if(!object(value)||!validRunId(value.runId,gameId,s.state.attemptSeq)||typeof value.missionId!=='string')
    return cause('invalid-result');
  const {activeRun,lastResult}=s.state;
  if(lastResult?.runId===value.runId&&lastResult.missionId===value.missionId)
    return {status:'duplicate',result:lastResult,progress:view(s)};
  if(activeRun?.runId!==value.runId||activeRun.missionId!==value.missionId)return cause('stale-run');
  if(s.state.revision>=Number.MAX_SAFE_INTEGER-1)return cause('unsupported');
  const mission=s.plan.find(m=>m.id===value.missionId);
  const telemetry=normalizeTelemetry(gameId,mission,value.telemetry);
  if(!telemetry)return cause('invalid-result');
  const passed=passedGoal(gameId,mission,telemetry);
  const result={runId:value.runId,missionId:mission.id,passed,telemetry};
  const index=s.plan.indexOf(mission);
  const completed=passed&&index===s.state.completed.length?[...s.state.completed,result]:s.state.completed;
  const state={...s.state,revision:s.state.revision+1,activeRun:null,lastResult:result,completed};
  if(!save(storage,gameId,state))return cause('unavailable');
  return {status:'recorded',result,progress:view({...s,status:'ok',state})};
}

// Map the Rooftop runner's public terminal result, not UI counters.
export function rooftopCareerTelemetry(result){
  if(!object(result)||result.mode!=='career'||!['finished','timeout'].includes(result.status)||
     !Number.isFinite(result.seconds)||result.seconds<=0)return null;
  const mission=PLANS['rooftop-royale'].find(m=>m.courseId===result.courseId);
  if(!mission)return null;
  return normalizeTelemetry('rooftop-royale',mission,{
    courseId:result.courseId,finished:result.status==='finished',elapsedMs:Math.round(result.seconds*1000),
    falls:result.penalties,checkpoints:result.checkpoints,totalCheckpoints:result.totalCheckpoints,
  })??null;
}
