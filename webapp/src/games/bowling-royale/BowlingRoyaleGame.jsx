import React,{useEffect,useRef,useState} from 'react';
import {createBowlingMatch,commitBowlingDelivery,simulateBowlingRoll,planBowlingAi,scoreBowlingFrames,bowlingCareerTelemetry} from './bowlingCore.mjs';
import {createBowlingScene} from './bowlingScene.mjs';
import './bowlingRoyaleGame.css';
import {bowlingLaunchPercent,startBowlingTouch,moveBowlingTouch,finishBowlingTouch} from './bowlingTouch.mjs';

const PLAYER='local', AI='ai';
const fresh=()=>createBowlingMatch({players:[{id:PLAYER,name:'Ti'},{id:AI,name:'Rivali AI'}]});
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
function BowlingMatch({onExit,onComplete}){
 const [match,setMatch]=useState(fresh), [shot,setShot]=useState(center),[busy,setBusy]=useState(false),[feedback,setFeedback]=useState('Rrëshqit përpara për të hedhur.'),[webgl,setWebgl]=useState('starting'),[revision,setRevision]=useState(0),[hero,setHero]=useState('loading'),[turnReady,setTurnReady]=useState(true);
 const host=useRef(null), scene=useRef(null), state=useRef(match), mounted=useRef(false), locked=useRef(false), seed=useRef(27), drag=useRef(null);
 const [muted,setMuted]=useState(false),muteRef=useRef(false);
 const onCompleteRef=useRef(onComplete);
 onCompleteRef.current=onComplete;
 useEffect(()=>{
  mounted.current=true;let candidate;
  setWebgl('starting');setHero('loading');setTurnReady(true);
  try {
   candidate=createBowlingScene(host.current,()=>{if(mounted.current)setWebgl('lost');},globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false,{championship:true,muted:muteRef.current,onTurnReady:ready=>{if(mounted.current)setTurnReady(ready);},onHeroStatus:status=>{if(mounted.current)setHero(status);}});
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
  if(locked.current||!renderer||(actor===PLAYER&&hero!=='original')||before.complete||before.players[before.activePlayer]?.id!==actor)return;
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
  if(!isAi||webgl!=='ready'||busy||match.complete||!turnReady)return;
  const ticket=setTimeout(()=>{
   const now=state.current;
   if(now!==match)return;
   deliver(planBowlingAi({standingMask:now.standingMask,seed:seed.current+now.deliveryCount,difficulty:'normal'}),AI);
  },430);
  return ()=>clearTimeout(ticket);
 },[isAi,webgl,busy,match,turnReady]);

 function newMatch(){
  if(locked.current)return;
  const reset=fresh();state.current=reset;seed.current+=79;setMatch(reset);setShot(center);setFeedback('Rrëshqit përpara për të hedhur.');
 }
 const disabled=busy||isAi||match.complete||webgl!=='ready'||hero!=='original'||!turnReady;
 const point=e=>({x:e.clientX,y:e.clientY,t:e.timeStamp,pointerId:e.pointerId,pointerType:e.pointerType,isPrimary:e.isPrimary});
 const clearGesture=()=>{if(drag.current){drag.current=null;scene.current?.focus({...shot,isAi});}};
 useEffect(()=>{
  window.addEventListener('blur',clearGesture);
  window.addEventListener('resize',clearGesture);
  document.addEventListener('visibilitychange',clearGesture);
  return ()=>{
   window.removeEventListener('blur',clearGesture);window.removeEventListener('resize',clearGesture);
   document.removeEventListener('visibilitychange',clearGesture);
  };
 },[shot,isAi]);
 const begin=e=>{
  if(disabled||locked.current||drag.current)return;
  const g=startBowlingTouch(point(e),e.currentTarget.getBoundingClientRect());
  if(!g)return;
  e.preventDefault();
  e.currentTarget.setPointerCapture(e.pointerId);
  drag.current=g;scene.current?.focus({start:g.start,aim:g.start*.616});
 };
 const move=e=>{
  if(disabled||e.pointerType!=='touch')return;
  const preview=moveBowlingTouch(drag.current,point(e));
  if(preview)scene.current?.focus(preview);
 };
 const end=e=>{
  if(e.pointerType!=='touch'||drag.current?.pointerId!==e.pointerId)return;
  const g=drag.current;drag.current=null;
  const result=disabled||locked.current?null:finishBowlingTouch(g,point(e),e.currentTarget.getBoundingClientRect());
  if(result?.shot){void scene.current?.unlockAudio();deliver(result.shot,PLAYER);return;}
  if(result?.placement!==undefined){
   const start=result.placement;setShot({...center,start,aim:start*.616});return;
  }
  scene.current?.focus({...shot,isAi});
 };
 const cancel=e=>{if(drag.current?.pointerId===e.pointerId)clearGesture();};
 const winner=match.players.find(p=>p.id===match.winner);
 return <main className="bowg">
  <header className="bowg-header">
   {onExit&&<button className="bowg-back" type="button" onClick={onExit} aria-label="Kthehu në lobby">‹</button>}
   <div className="bowg-brand"><small>TONPLAYGRAM ARENA</small><h1>Bowling Royale</h1></div>
   <span className="bowg-mode">VS AI</span>
   <button className="bowg-sound" type="button" aria-label="Hesht tingujt" aria-pressed={muted} onClick={()=>{const next=!muteRef.current;muteRef.current=next;setMuted(next);scene.current?.setMuted(next);if(!next)void scene.current?.unlockAudio();}}>{muted?'🔇':'🔊'}</button>
  </header>
  <ScoreCard match={match}/>
  <section className="bowg-floor" aria-label="Pista e bowlingut">
   <div className="bowg-lane" ref={host} aria-describedby="bowg-gesture-help"
     onPointerDown={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={cancel} onLostPointerCapture={cancel}/>
   {!disabled&&<div className="bowg-launch-mark" aria-hidden="true" style={{left:bowlingLaunchPercent(shot.start)+'%'}}>↑</div>}
   <div className="bowg-label">
    <small>{match.complete?'PËRFUNDUAR':('RAUNDI '+(match.frameIndex+1)+' / 10')}</small>
    <strong>{match.complete?'Rezultati final':!turnReady?'Ndërrimi i lojtarëve…':isAi?'Radha e rivalit':'Radha jote'}</strong>
   </div>
   {(webgl==='lost'||webgl==='unavailable')&&<div className="bowg-overlay"><p>Pista 3D nuk mund të shfaqet.</p><button type="button" onClick={()=>setRevision(n=>n+1)}>Ringarko pistën</button></div>}
   {webgl==='ready'&&hero==='unavailable'&&<div className="bowg-overlay"><p>Modeli i Turit nuk u ngarkua.</p><button type="button" onClick={()=>setRevision(n=>n+1)}>Provo përsëri</button></div>}
   {match.complete&&<div className="bowg-overlay"><p>{winner?.id===PLAYER?'Fitove!':winner?'Fitoi rivali.':'Barazim.'}</p><button type="button" onClick={newMatch}>Luaj përsëri</button></div>}
  </section>
  <section className="bowg-controls" aria-label="Kontrollet e hedhjes">
   <p className="bowg-feedback" role="status">{webgl==='ready'&&hero==='loading'?'Turi po bëhet gati për hedhjen…':feedback}</p>
   <p className="bowg-gesture-help" id="bowg-gesture-help">Rrëshqit anash për pozicionin. Për të hedhur, rrëshqit lart nga shigjeta. Lakoje lëvizjen për efekt.</p>
  </section>
 </main>;
}
export default function BowlingRoyaleGame({onExit,mode='ai',onComplete}={}){
 if(mode!=='ai')return <main className="bowg bowg-not-ready"><p>Kjo mënyrë nuk është ende e disponueshme.</p>{onExit&&<button type="button" onClick={onExit}>Kthehu</button>}</main>;
 return <BowlingMatch onExit={onExit} onComplete={onComplete}/>;
}
