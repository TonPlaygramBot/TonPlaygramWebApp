import React,{useEffect,useRef,useState} from 'react';
import {createBowlingMatch,commitBowlingDelivery,simulateBowlingRoll,planBowlingAi,scoreBowlingFrames,bowlingCareerTelemetry} from './bowlingCore.mjs';
import {createBowlingScene} from './bowlingScene.mjs';
import './bowlingRoyaleGame.css';

const PLAYER='local', AI='ai';
const fresh=()=>createBowlingMatch({players:[{id:PLAYER,name:'Ti'},{id:AI,name:'Rivali AI'}]});
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const center={start:0,aim:0,power:.65,spin:0};

function ScoreCard({match}){
 return <section className="bowg-scores" aria-label="Rezultati me dhjetë raunde">
  <div className="bowg-scorehead"><span>Lojtari</span>{Array.from({length:10},(_,i)=><span key={i} aria-current={!match.complete&&i===match.frameIndex?'step':undefined}>{i+1}</span>)}<span>Total</span></div>
  {match.players.map((p,index)=><div className="bowg-scoreline" key={p.id} data-active={!match.complete&&index===match.activePlayer}>
    <span>{p.name}</span>
    {scoreBowlingFrames(p.frames).map(({symbols,pending},i)=><span key={i} data-pending={pending}>{Array.isArray(symbols)?symbols.join(' '):symbols||'·'}</span>)}
    <strong>{p.score??0}</strong>
  </div>)}
 </section>;
}
function Range({label,value,min,max,step,render,onChange,disabled}){
 return <label className="bowg-range"><span>{label}<b>{render(value)}</b></span><input type="range" min={min} max={max} step={step} value={value} disabled={disabled} onChange={e=>onChange(Number(e.target.value))}/></label>;
}
function BowlingMatch({onExit,onComplete}){
 const [match,setMatch]=useState(fresh), [shot,setShot]=useState(center),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('Zgjidh drejtimin dhe fuqinë.'),[webgl,setWebgl]=useState('starting'),[revision,setRevision]=useState(0);
 const host=useRef(null), scene=useRef(null), state=useRef(match), mounted=useRef(false), locked=useRef(false), seed=useRef(27), drag=useRef(null);
 const onCompleteRef=useRef(onComplete);
 onCompleteRef.current=onComplete;
 useEffect(()=>{
  mounted.current=true;let candidate;
  setWebgl('starting');
  try {
   candidate=createBowlingScene(host.current,()=>{if(mounted.current)setWebgl('lost');},globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false,{championship:true});
   scene.current=candidate;candidate.rack(state.current.standingMask);setWebgl('ready');
  } catch(e) { console.warn('Bowling Royale renderer failed to start',e);setWebgl('unavailable'); }
  return ()=>{mounted.current=false;drag.current=null;scene.current=null;candidate?.dispose();};
 },[revision]);
 const current=match.players[match.activePlayer], isAi=current?.id===AI;
 useEffect(()=>{
  if(webgl!=='ready'||busy||match.complete)return;
  scene.current?.rack(match.standingMask);
  scene.current?.focus({...shot,isAi});
 },[isAi,match,shot,busy,webgl]);

 async function deliver(delivery,actor){
  const before=state.current,renderer=scene.current;
  if(locked.current||!renderer||before.complete||before.players[before.activePlayer]?.id!==actor)return;
  locked.current=true;setBusy(true);setFeedback(actor===AI?'Rivali po hedh…':'Topi në lëvizje…');
  try {
   const result=simulateBowlingRoll({...delivery,matchDeliveryCount:before.deliveryCount},before.standingMask);
   const completed=await renderer.bowl(result,actor===AI);
   if(!completed||!mounted.current||renderer!==scene.current||state.current!==before)return;
   const next=commitBowlingDelivery(before,result);state.current=next;setMatch(next);
   const strike=before.standingMask===1023&&result.knockedCount===10;
   const spare=!strike&&result.standingMask===0;
   setFeedback(result.gutter?'Topi ra në kanal.':strike?'Strike!':spare?'Spare!':result.knockedCount===1?'1 gur u rrëzua.':result.knockedCount+' gurë u rrëzuan.');
   if(next.complete){
    const telemetry=bowlingCareerTelemetry(next,PLAYER);
    if(telemetry)onCompleteRef.current?.(telemetry);
   }
  } catch(e) {console.error('Bowling delivery failed',e);if(mounted.current)setFeedback('Hedhja nuk u ruajt. Provo përsëri.');}
  finally {locked.current=false;if(mounted.current)setBusy(false);}
 }
 useEffect(()=>{
  if(!isAi||webgl!=='ready'||busy||match.complete)return;
  const ticket=setTimeout(()=>{
   const now=state.current;
   if(now!==match)return;
   deliver(planBowlingAi({standingMask:now.standingMask,seed:seed.current+now.deliveryCount,difficulty:'normal'}),AI);
  },430);
  return ()=>clearTimeout(ticket);
 },[isAi,webgl,busy,match]);

 function newMatch(){
  if(locked.current)return;
  const reset=fresh();state.current=reset;seed.current+=79;setMatch(reset);setShot(center);setFeedback('Zgjidh drejtimin dhe fuqinë.');
 }
 const disabled=busy||isAi||match.complete||webgl!=='ready';
 const nudge=(event)=>{
  const bounds=host.current.getBoundingClientRect();
  const value=clamp((event.clientX-bounds.x-bounds.width*.5)/(bounds.width*.33),-1,1);
  setShot(s=>({...s,start:value}));
 };
 const stop=e=>{if(drag.current===e.pointerId)drag.current=null;};
 const winner=match.players.find(p=>p.id===match.winner);
 return <main className="bowg">
  <header className="bowg-header">
   {onExit&&<button className="bowg-back" type="button" onClick={onExit} aria-label="Kthehu në lobby">‹</button>}
   <div className="bowg-brand"><small>TONPLAYGRAM ARENA</small><h1>Bowling Royale</h1></div>
   <span className="bowg-mode">VS AI</span>
  </header>
  <ScoreCard match={match}/>
  <section className="bowg-floor" aria-label="Pista e bowlingut">
   <div className="bowg-lane" ref={host} onPointerDown={e=>{if(disabled||drag.current!==null||e.button>0)return;drag.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);nudge(e);}} onPointerMove={e=>{if(!disabled&&drag.current===e.pointerId)nudge(e);}} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop}/>
   <div className="bowg-label">
    <small>{match.complete?'PËRFUNDUAR':('RAUNDI '+(match.frameIndex+1)+' / 10')}</small>
    <strong>{match.complete?'Rezultati final':isAi?'Radha e rivalit':'Radha jote'}</strong>
   </div>
   {(webgl==='lost'||webgl==='unavailable')&&<div className="bowg-overlay"><p>Pista 3D nuk mund të shfaqet.</p><button type="button" onClick={()=>setRevision(n=>n+1)}>Ringarko pistën</button></div>}
   {match.complete&&<div className="bowg-overlay"><p>{winner?.id===PLAYER?'Fitove!':winner?'Fitoi rivali.':'Barazim.'}</p><button type="button" onClick={newMatch}>Luaj përsëri</button></div>}
  </section>
  <section className="bowg-controls" aria-label="Kontrollet e hedhjes">
   <p className="bowg-feedback" role="status">{feedback}</p>
   <div className="bowg-tune">
    <Range label="Pozicioni" value={shot.start} min={-1} max={1} step={.02} render={v=>v===0?'Qendër':Math.round(Math.abs(v)*100)+'% '+(v<0?'M':'D')} onChange={start=>setShot(s=>({...s,start}))} disabled={disabled}/>
    <Range label="Drejtimi" value={shot.aim} min={-1} max={1} step={.02} render={v=>v===0?'Drejt':Math.round(Math.abs(v)*100)+'% '+(v<0?'M':'D')} onChange={aim=>setShot(s=>({...s,aim}))} disabled={disabled}/>
    <Range label="Fuqi" value={shot.power} min={0} max={1} step={.01} render={v=>Math.round(v*100)+'%'} onChange={power=>setShot(s=>({...s,power}))} disabled={disabled}/>
    <Range label="Efekti" value={shot.spin} min={-1} max={1} step={.02} render={v=>v===0?'Pa efekt':Math.round(Math.abs(v)*100)+'% '+(v<0?'M':'D')} onChange={spin=>setShot(s=>({...s,spin}))} disabled={disabled}/>
   </div>
   <button type="button" className="bowg-roll" disabled={disabled} onClick={()=>deliver(shot,PLAYER)}>{busy?'Në lojë…':isAi?'Prit rivalin':'Hidh topin'}</button>
  </section>
 </main>;
}
export default function BowlingRoyaleGame({onExit,mode='ai',onComplete}={}){
 if(mode!=='ai')return <main className="bowg bowg-not-ready"><p>Kjo mënyrë nuk është ende e disponueshme.</p>{onExit&&<button type="button" onClick={onExit}>Kthehu</button>}</main>;
 return <BowlingMatch onExit={onExit} onComplete={onComplete}/>;
}
