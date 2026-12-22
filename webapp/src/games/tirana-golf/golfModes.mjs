import {advanceGolfHole,aimGolfAt,commitGolfShot,createGolfRound,currentGolfHole,golfSurfaceAt,planGolfShot,takeGolfRelief} from './golfCore.mjs';
const F=Object.freeze;
const cap=(x,a,b)=>Math.min(b,Math.max(a,x));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const aimJitter={easy:.027,normal:.012,pro:.002};
const safeSkill=k=>Object.hasOwn(aimJitter,k)?k:'normal';
const turnReady=r=>r.phase==='ready'||r.phase==='relief';
const quality=(outcome)=>outcome==='water'||outcome==='out-of-bounds';

/** Local opponent submits the very same valid controls as the player. It scores
 * shots by safe approach before committing; no simulated score assignment. */
export function planGolfAiShot(round,skill='normal'){
  if(round.phase!=='ready')throw new Error('AI is not waiting for a shot');
  const h=currentGolfHole(round),start=round.ball,d=distance(start,h.cup),aim=aimGolfAt(start,h.cup);
  const jiggle=aimJitter[safeSkill(skill)]*Math.sin((round.revision+1)*8.13);
  let best=null;
  const candidates=new Set();
  function tryShot(club,heading,power){
    power=cap(power,.025,1);
    const id=club+':'+heading.toFixed(5)+':'+power.toFixed(5);
    if(candidates.has(id))return;
    candidates.add(id);
    const shot=planGolfShot(round,{club,heading,power});
    const d2=distance(shot.rest,h.cup);
    const surface=quality(shot.outcome)?shot.outcome:golfSurfaceAt(h,shot.rest.x,shot.rest.z);
    const score=shot.outcome==='holed'?-100:quality(shot.outcome)?1000+d2:d2+(surface==='rough'?1.7:surface==='sand'?3.8:surface==='green'?-.65:0);
    if(best===null||score<best.score)best={score,shot};
  }
  if(round.lie==='green'&&d<24){
    const p=Math.sqrt(Math.max(.002,d)*2*1.34)/(7.5*.92);
    for(const dx of [-.055,-.023,0,.023,.055,jiggle])
      for(const f of [.88,.95,1,1.035,1.09])tryShot('putter',aim+dx,p*f);
  }else{
    for(const [club,max] of [['wedge',83],['iron',123],['driver',161]]){
      if(club==='driver'&&(d<70||round.lie==='sand'))continue;
      if(club==='iron'&&d<28)continue;
      const p=cap((d/(max*(round.lie==='rough'?.70:round.lie==='sand'?.53:1)))**.61,.027,1);
      for(const dx of [jiggle,-.12,.12])
        for(const f of [.71,.88,1,1.1,1.30])tryShot(club,aim+dx,p*f);
    }
    if(d<16)for(const p of [.20,.35,.50,.65,.84,1])tryShot('putter',aim,p);
  }
  for(let i=0;i<2&&best.score>=0;i++){
    const {club,heading,power}=best.shot.controls,step=i===0?.025:.009;
    for(const dH of [-step,0,step])
      for(const dP of [-step,0,step])tryShot(club,heading+dH,power+dP);
  }
  const selected=best.shot;
  if(skill==='pro')return selected;
  // Less experienced rivals vary the release a little; still one legal swing
  // with the same physics rather than an authored score or random pinfall.
  const strength=skill==='easy'?1:.35;
  const wobble=Math.sin((round.revision+1)*6.63);
  const {club,heading,power}=selected.controls;
  const nudge=planGolfShot(round,{club,heading:heading+wobble*strength*(club==='putter'?.021:.038),
    power:cap(power*(1+Math.cos((round.revision+1)*4.81)*strength*.039),.025,1)});
  return nudge;
}

export function createGolfVsAiMatch({holeIds,skill='normal'}={}){
  return F({mode:'vs-ai',skill:safeSkill(skill),turn:'player',phase:'playing',winner:null,revision:0,
    player:createGolfRound(holeIds?{holeIds}:undefined),rival:createGolfRound(holeIds?{holeIds}:undefined)});
}
export function activeGolfVsAiRound(match){return match?.turn?match[match.turn]:null;}
function assertVsAi(match,state='playing'){
  if(match?.mode!=='vs-ai'||match.phase!==state)throw new Error('Golf match is not in the requested phase');
}
function settleMatch(match,played){
  const side=match.turn,other=side==='player'?'rival':'player';
  const next={...match,[side]:played,revision:match.revision+1};
  if(played.phase==='relief')return F(next);
  if(turnReady(next[other]))return F({...next,turn:other});
  if(turnReady(played))return F(next);
  const done=next.player.phase==='round-complete'&&next.rival.phase==='round-complete';
  return F({...next,turn:null,phase:done?'complete':'between-holes',winner:done
    ? next.player.totalStrokes<next.rival.totalStrokes?'player':next.player.totalStrokes>next.rival.totalStrokes?'rival':'draw'
    :null});
}
export function planGolfVsAiTurn(match,input){
  assertVsAi(match);
  const round=activeGolfVsAiRound(match);
  const shot=match.turn==='rival'?planGolfAiShot(round,match.skill):planGolfShot(round,input);
  return F({side:match.turn,matchRevision:match.revision,shot});
}
export function commitGolfVsAiTurn(match,plan){
  assertVsAi(match);
  if(plan?.side!==match.turn||plan.matchRevision!==match.revision)throw new Error('Stale golf turn');
  return settleMatch(match,commitGolfShot(activeGolfVsAiRound(match),plan.shot));
}
export function takeGolfVsAiRelief(match){
  assertVsAi(match);
  return settleMatch(match,takeGolfRelief(activeGolfVsAiRound(match)));
}
export function advanceGolfVsAiHole(match){
  assertVsAi(match,'between-holes');
  return F({...match,player:advanceGolfHole(match.player),rival:advanceGolfHole(match.rival),turn:'player',
    phase:'playing',revision:match.revision+1});
}

export const GOLF_CAREER_KEY='tonplaygram:tirana-golf:career';
export const GOLF_CAREER=F([
  F({id:'farke-first-card',title:'Hedhja e parë në Farkë',holeId:'farke-approach',maxStrokes:6}),
  F({id:'lake-card',title:'Krahu i liqenit',holeId:'artificial-lake-edge',maxStrokes:5}),
  F({id:'farke-ridge-final',title:'Finalja në Farkë',holeId:'farke-ridge',maxStrokes:5}),
]);
const integer=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
function status(status){return {status};}
function readCareer(storage){
  let raw;
  try{raw=storage.getItem(GOLF_CAREER_KEY);}catch{return status('unavailable');}
  if(raw===null)return {status:'fresh',data:{version:1,attemptSeq:0,cleared:[],active:null,last:null}};
  let data;
  try{data=JSON.parse(raw);}catch{return status('invalid');}
  if(!data||typeof data!=='object'||Array.isArray(data))return status('invalid');
  if(data.version!==1)return status('unsupported');
  if(!integer(data.attemptSeq,1,Number.MAX_SAFE_INTEGER)||!Array.isArray(data.cleared)||data.cleared.length>GOLF_CAREER.length)
    return status('invalid');
  const validRun=id=>typeof id==='string'&&id.length<=80&&/^\d{1,16}:[a-zA-Z0-9_-]{8,64}$/.test(id)&&integer(Number(id.split(':')[0]),1,data.attemptSeq);
  const valid=(r,i)=>r&&GOLF_CAREER[i]&&validRun(r.runId)&&r.missionId===GOLF_CAREER[i]?.id&&r.holeId===GOLF_CAREER[i].holeId&&
    integer(r.strokes,1,200)&&integer(r.penalties,0,r.strokes-1)&&r.passed===(r.strokes<=GOLF_CAREER[i].maxStrokes);
  if(data.cleared.some((r,i)=>!valid(r,i)||!r.passed)||new Set(data.cleared.map(r=>r.runId)).size!==data.cleared.length)return status('invalid');
  if(data.last!==null){
    const i=GOLF_CAREER.findIndex(m=>m.id===data.last?.missionId);
    if(!valid(data.last,i)||i>data.cleared.length||(data.last.passed&&i>=data.cleared.length))return status('invalid');
  }
  if(data.active!==null){
    const active=data.active,i=GOLF_CAREER.findIndex(m=>m.id===active?.missionId);
    if(!active||!validRun(active.runId)||Number(active.runId.split(':')[0])!==data.attemptSeq||i<0||i>data.cleared.length||
      active.runId===data.last?.runId||data.cleared.some(r=>r.runId===active.runId))return status('invalid');
  }else if(data.last===null)return status('invalid');
  return {status:'ok',data};
}
function view(state){
  if(!state.data)return state;
  const {data}=state;
  return {status:state.status,active:data.active,last:data.last,missions:GOLF_CAREER.map((m,i)=>({...m,
    status:i<data.cleared.length?'completed':i===data.cleared.length?'available':'locked',firstResult:data.cleared[i]??null}))};
}
const save=(storage,data)=>{
  try{storage.setItem(GOLF_CAREER_KEY,JSON.stringify(data));return true;}catch{return false;}
};
export function readGolfCareer(storage){return view(readCareer(storage));}
export function beginGolfCareer(storage,missionId){
  const state=readCareer(storage);
  if(!state.data)return status(state.status);
  const i=GOLF_CAREER.findIndex(m=>m.id===missionId);
  if(i<0)return status('unknown-mission');
  if(i>state.data.cleared.length)return status('locked-mission');
  if(state.data.attemptSeq===Number.MAX_SAFE_INTEGER)return status('unsupported');
  let token;
  try{
    token=typeof globalThis.crypto.randomUUID==='function'?globalThis.crypto.randomUUID():
      [...globalThis.crypto.getRandomValues(new Uint8Array(16))].map(n=>n.toString(16).padStart(2,'0')).join('');
  }catch{return status('unavailable');}
  const attemptSeq=state.data.attemptSeq+1,runId=attemptSeq+':'+token,active={runId,missionId};
  const data={...state.data,attemptSeq,active},mission=GOLF_CAREER[i];
  if(!save(storage,data))return status('unavailable');
  return {status:'started',runId,mission,round:createGolfRound({holeIds:[mission.holeId]}),progress:view({status:'ok',data})};
}
/** Device-local mission progress only. Server competition must replay controls
 * independently; a browser storage record is not online score authority. */
export function completeGolfCareer(storage,runId,round){
  const state=readCareer(storage);
  if(!state.data)return status(state.status);
  const {active,last,cleared}=state.data;
  if(last&&last.runId===runId)return {status:'duplicate',result:last,progress:view(state)};
  if(!active||active.runId!==runId)return status('stale-run');
  const i=GOLF_CAREER.findIndex(m=>m.id===active.missionId),mission=GOLF_CAREER[i],card=round?.scorecard?.[0];
  if(round?.phase!=='round-complete'||round.holeIds?.length!==1||round.scorecard?.length!==1||
    round.holeId!==mission.holeId||card?.holeId!==mission.holeId||card.strokes!==round.totalStrokes||
    card.penalties!==round.penalties||!integer(card.strokes,1,200)||!integer(card.penalties,0,card.strokes-1))return status('invalid-round');
  const result={runId,missionId:mission.id,holeId:mission.holeId,
    strokes:card.strokes,penalties:card.penalties,passed:card.strokes<=mission.maxStrokes};
  const data={...state.data,active:null,last:result,cleared:result.passed&&cleared.length===i?[...cleared,result]:cleared};
  if(!save(storage,data))return status('unavailable');
  return {status:'recorded',result,progress:view({status:'ok',data})};
}
