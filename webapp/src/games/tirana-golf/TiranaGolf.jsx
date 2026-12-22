import React,{useEffect,useRef,useState} from 'react';
import { GOLF_CLUBS,GOLF_HOLES,createGolfRound,currentGolfHole,planGolfShot,commitGolfShot,takeGolfRelief,
 advanceGolfHole,recommendedGolfClub,aimGolfAt,golfTouchAim,golfTouchPower } from './golfCore.mjs';
import { GOLF_CAREER,readGolfCareer,beginGolfCareer,completeGolfCareer,createGolfVsAiMatch,activeGolfVsAiRound,
 planGolfVsAiTurn,commitGolfVsAiTurn,takeGolfVsAiRelief,advanceGolfVsAiHole } from './golfModes.mjs';
import { createTiranaGolfScene } from './golfScene.mjs';
import './tiranaGolf.css';

const lies={tee:'Tee',fairway:'Fairway',rough:'Bar i lartë',sand:'Rërë',green:'Green',water:'Ujë','out-of-bounds':'Jashtë fushës'};
const message={stopped:'Topi u ndal.',holed:'Në vrimë!',water:'Në ujë. Merr drop me +1 goditje.','out-of-bounds':'Jashtë fushës. Merr drop me +1 goditje.'};
function store(){try{return window.localStorage;}catch{return null;}}
function Cap({text,detail}){return <div className="tg-cap"><small>{text}</small><strong>{detail}</strong></div>;}
export default function TiranaGolf({onExit,onlineComponent,onlineAvailable=Boolean(onlineComponent)}){
 const [page,setPage]=useState('lobby'),[round,setRound]=useState(null),[match,setMatch]=useState(null);
 const [course,setCourse]=useState('farke-approach'),[career,setCareer]=useState(()=>readGolfCareer(store()));
 const [session,setSession]=useState(null),[messageText,messageSet]=useState(''),[cast,setCast]=useState(null);
 const [club,setClub]=useState('iron'),[heading,setHeading]=useState(0),[power,setPower]=useState(.62),[busy,setBusy]=useState(false);
 const [sceneFailed,failScene]=useState(false);
 const host=useRef(null),scene=useRef(null),drag=useRef(null),active=useRef(false),lock=useRef(false);
 const visible=page==='vs-ai'?(activeGolfVsAiRound(match)??match?.player):round;
 const hole=visible?currentGolfHole(visible):null, rival=match?.turn==='rival';
 const controlsEnabled=visible?.phase==='ready'&&!busy&&!rival&&!sceneFailed;
 const score=match?match.player.totalStrokes:visible?.totalStrokes??0;
 const playing=page==='vs-ai'||page==='career'||page==='practice';
 const label={practice:'Stërvitje',career:'Career','vs-ai':'VS AI'}[page];
 const currentDistance=visible&&hole?Math.hypot(hole.cup.x-visible.ball.x,hole.cup.z-visible.ball.z):0;
 const setAim=(h)=>{setHeading(h);scene.current?.setHeading(h);};
 function goHome(){setPage('lobby');setRound(null);setMatch(null);setSession(null);setBusy(false);lock.current=false;messageSet('');failScene(false);setCast(null);}
 function launch(mode,mission){
  messageSet('');
  if(mode==='career'){
   const run=beginGolfCareer(store(),mission.id);
   if(run.status!=='started'){messageSet('Misioni nuk u hap. Kontrollo ruajtjen në këtë pajisje.');return;}
   setSession(run);setRound(run.round);
  }else if(mode==='vs-ai'){
   setMatch(createGolfVsAiMatch({holeIds:[course],skill:'normal'}));
  }else{setRound(createGolfRound({holeIds:[course]}));}
  failScene(false);setBusy(false);lock.current=false;setPage(mode);
 }
 useEffect(()=>{
  if(!playing||!host.current)return;
  active.current=true;
  try{scene.current=createTiranaGolfScene(host.current,{onStatus:setCast});}
  catch{failScene(true);messageSet('Pamja 3D nuk u hap në këtë pajisje.');}
  return ()=>{active.current=false;scene.current?.dispose();scene.current=null;lock.current=false;};
 },[playing]);
 useEffect(()=>{
  if(!visible||!scene.current||!hole)return;
  scene.current.setRound(visible);
  setAim(aimGolfAt(visible.ball,hole.cup));
  setClub(recommendedGolfClub(visible));setPower(visible.lie==='green'?.24:.62);
 },[visible]);
 useEffect(()=>{
  if(!rival||!match||lock.current||!scene.current||sceneFailed)return;
  const scheduled=setTimeout(()=>{
   if(!active.current||lock.current)return;
   if(activeGolfVsAiRound(match)?.phase==='relief'){setMatch(takeGolfVsAiRelief(match));return;}
   const plan=planGolfVsAiTurn(match);
   void showShot(plan.shot,()=>setMatch(commitGolfVsAiTurn(match,plan)),'rival');
  },430);
  return ()=>clearTimeout(scheduled);
 },[match,rival,sceneFailed]);
 useEffect(()=>{
  if(page!=='career'||!session||round?.phase!=='round-complete')return;
  const result=completeGolfCareer(store(),session.runId,round);
  if(result.progress)setCareer(result.progress);
  if(result.result)messageSet(result.result.passed?'Misioni u krye.':'Ritento për të arritur objektivin.');
 },[page,session,round]);
 async function showShot(plan,after,actor='turi'){
  if(lock.current||!scene.current)return;
  lock.current=true;setBusy(true);
  try{
   const played=await scene.current.playShot(plan,{actor});
   if(played&&active.current){after();messageSet(message[plan.outcome]||'');}
  }catch{if(active.current)messageSet('Goditja nuk u regjistrua. Provo përsëri.');}
  finally{if(active.current){lock.current=false;setBusy(false);}}
 }
 function shoot(candidate=power){
  if(lock.current||!controlsEnabled||candidate<.025)return;
  const input={club,heading,power:candidate};
  try{
   if(match){const turn=planGolfVsAiTurn(match,input);scene.current?.unlockAudio();void showShot(turn.shot,()=>setMatch(commitGolfVsAiTurn(match,turn)));}
   else {const shot=planGolfShot(round,input);scene.current?.unlockAudio();void showShot(shot,()=>setRound(commitGolfShot(round,shot)));}
  }catch{messageSet('Zgjidh shkopin, synimin dhe forcën.');}
 }
 function pointerDown(e){
  if(!controlsEnabled||!e.isPrimary||drag.current)return;
  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,heading,power};
  e.currentTarget.setPointerCapture(e.pointerId);
 }
 function pointerMove(e){
  const d=drag.current;if(!d||d.id!==e.pointerId)return;
  const dx=e.clientX-d.x,dy=e.clientY-d.y;
  if(!d.axis&&Math.max(Math.abs(dx),Math.abs(dy))>9)d.axis=Math.abs(dx)>Math.abs(dy)?'aim':'swing';
  if(d.axis==='aim')setAim(golfTouchAim(d.heading,-dx,e.currentTarget.clientWidth));
  if(d.axis==='swing'&&dy>=0)setPower(golfTouchPower(dy,Math.min(226,e.currentTarget.clientHeight*.52)));
 }
 function pointerUp(e){
  const d=drag.current;if(!d||d.id!==e.pointerId)return;
  drag.current=null;
  const length=e.clientY-d.y;
  if(d.axis==='swing'&&length>=14)shoot(golfTouchPower(length,Math.min(226,e.currentTarget.clientHeight*.52)));
 }
 if(page==='online'&&onlineComponent){const Online=onlineComponent;return <Online leave={goHome} course={course}/>;}
 if(!playing)return <section className="tg-lobby" aria-label="Golf Royale">
  <header><button type="button" onClick={onExit} hidden={!onExit}>Kthehu</button><small>TONPLAYGRAM SPORT</small></header>
  <div className="tg-intro"><small>FARKË · LIQENI ARTIFICIAL</small><h1>Golf Royale</h1>
  <p>Fushat e golfit janë fiktive, pranë dy liqeneve të hartës së Tiranës.</p></div>
  <div className="tg-options" aria-label="Zgjidh vendin">
   {GOLF_HOLES.map(item=><button type="button" key={item.id} aria-pressed={course===item.id} onClick={()=>setCourse(item.id)}>{item.name}<small>PAR {item.par}</small></button>)}
  </div>
  <div className="tg-modes">
   <button type="button" onClick={()=>launch('vs-ai')}>VS AI <span>Duel lokal</span></button>
   <button type="button" onClick={()=>setPage(page==='career-menu'?'lobby':'career-menu')}>Career <span>Misione dhe rekord lokal</span></button>
   {onlineComponent&&onlineAvailable&&<button type="button" onClick={()=>setPage('online')}>Online <span>Dhomë private</span></button>}
   <button type="button" onClick={()=>launch('practice')}>Stërvitje <span>Një vrimë, pa rival</span></button>
  </div>
  {page==='career-menu'&&<div className="tg-missions">
    {GOLF_CAREER.map((mission,i)=><button key={mission.id} type="button" disabled={career?.missions?.[i]?.status==='locked'} onClick={()=>launch('career',mission)}>{mission.title}<span>{mission.maxStrokes} goditje maksimum</span></button>)}
  </div>}
  {messageText&&<p className="tg-lobby-msg" role="status">{messageText}</p>}
  <footer>Fusha fiktive. Harta © OpenStreetMap contributors.</footer>
 </section>;
 return <section className="tg-game" aria-label="Fusha e golfit" data-golf-phase={visible?.phase} data-golf-lie={visible?.lie} data-golf-x={visible?.ball.x} data-golf-z={visible?.ball.z}>
   <div ref={host} className="tg-canvas" data-golf-touch role="application" aria-label="Fusha 3D: tërhiq majtas ose djathtas për synim, poshtë për goditje"
     onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}/>
   <header className="tg-hud">
    <div className="tg-title"><button type="button" onClick={goHome} aria-label="Menuja e golfit">‹</button><div><small>{label} · {hole?.site}</small><strong>{hole?.name}</strong></div></div>
    <div className="tg-caps"><Cap text="PAR" detail={hole?.par}/><Cap text="DISTANCA" detail={`${Math.round(currentDistance)} m`}/><Cap text="GODITJE" detail={score}/>{match&&<Cap text="AI" detail={match.rival.totalStrokes}/>}</div>
    <p className="tg-place">Fushë fiktive mbi hartën e Tiranës</p>
   </header>
   {cast?.turi&&cast.turi!=='loaded'&&<small role="status" className="tg-load">{cast.turi==='loading'?'Po ngarkohet Turi…':'Modeli i Turit nuk u ngarkua.'}</small>}
   {sceneFailed&&<div className="tg-alert" role="alert">Pamja 3D nuk u hap.</div>}
   <div className="tg-bottom">
    <p className="tg-feedback" aria-live="polite">{busy?(rival?'Rivali po godet…':'Goditja në lëvizje…'):messageText||lies[visible?.lie]||''}</p>
    {visible?.phase==='relief'&&!rival&&!busy&&<button className="tg-hit" type="button" onClick={()=>{
     if(match)setMatch(takeGolfVsAiRelief(match));else setRound(takeGolfRelief(round));messageSet('Drop u regjistrua.');
    }}>Merr drop · +1 goditje</button>}
    {(match?.phase==='complete'||!match&&visible?.phase==='round-complete')&&!busy&&<div className="tg-finish" role="status"><strong>{match?(match.winner==='draw'?'Barazim':match.winner==='player'?'Fitore ndaj AI':'AI fitoi'):'Vrima u përfundua'}</strong>
     <span>{score} goditje · Par {hole?.par}</span><button type="button" onClick={goHome}>Kthehu te fusha</button></div>}
    {(match?.phase==='between-holes'||!match&&visible?.phase==='hole-complete')&&!busy&&<button className="tg-hit" type="button" onClick={()=>{
      if(match)setMatch(advanceGolfVsAiHole(match));else setRound(advanceGolfHole(round));messageSet('');
    }}>Vrima tjetër</button>}
    {visible?.phase==='ready'&&!match?.winner&&<div className="tg-controls">
      <div className="tg-clubs" aria-label="Shkopinjtë e golfit">
       {Object.entries(GOLF_CLUBS).map(([id,item])=><button type="button" key={id} disabled={!controlsEnabled} aria-pressed={club===id} onClick={()=>setClub(id)}>{item.name}</button>)}
      </div>
      <div className="tg-power"><label htmlFor="golf-power">Forca <b>{Math.round(power*100)}%</b></label><input id="golf-power" type="range" min="0.025" max="1" step=".005" value={power} disabled={!controlsEnabled} onChange={e=>setPower(+e.target.value)}/>
       <button type="button" disabled={!controlsEnabled} onClick={()=>setAim(aimGolfAt(visible.ball,hole.cup))} aria-label="Syno flamurin">◎</button></div>
      <button type="button" className="tg-hit" disabled={!controlsEnabled} onClick={()=>shoot()}>Godit</button>
      <small>Rrëshqit majtas/djathtas për synim · tërhiq poshtë për goditje</small>
    </div>}
   </div>
 </section>;
}
