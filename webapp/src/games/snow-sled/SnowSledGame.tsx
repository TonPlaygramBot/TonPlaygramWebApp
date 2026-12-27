import SnowRecoveryControls from './SnowRecoveryControls';
import React, { useEffect, useRef, useState } from 'react';
import { createSnowRaceHost, type SnowRaceController, type SnowRaceReadout, type TrailFactory, type RaceAudio, type SnowHostMetrics } from './hostController';
import type { SnowSledHostDependencies } from './contracts';
import './snowSled.css';

const ZERO:SnowRaceReadout={phase:'ready',speedKmh:0,elapsed:0,progress:0,countdown:3,steer:0,lateral:0,brake:0,stalled:false,quality:'standard'};
type Screen='lobby'|'loading'|'track'|'error';
const formatFinishTime=(time:number)=>{const ms=Math.floor(Math.max(0,time)*1000);return `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;};
const formatTime=(time:number)=>{const ms=Math.floor(Math.max(0,time)*1000);return `${String(Math.floor(ms/60000)).padStart(2,'0')}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(Math.floor(ms/10)%100).padStart(2,'0')}`;};
type CourseChoice={id:string;label:string;distance:number};
type Props={courses?:readonly CourseChoice[];courseId?:string;onCourseChange?:(id:string)=>void;onExit():void;dependencies:SnowSledHostDependencies;createTrail?:TrailFactory;createAudio?:()=>RaceAudio;onMetrics?:(metrics:SnowHostMetrics)=>void;venueName?:string;recovery?:boolean};
export default function SnowSledGame({onExit,dependencies,createTrail,createAudio,onMetrics,courses,courseId,onCourseChange,venueName='Tirana winter sprint',recovery=false}:Props) {
  const [screen,setScreen]=useState<Screen>('lobby');
  const [aiMode,setAiMode]=useState(false);
  const [elasticLaunch,setElasticLaunch]=useState(true);
  const [readout,setReadout]=useState<SnowRaceReadout>(ZERO);
  const [error,setError]=useState('');
  const [muted,setMuted]=useState(false);
  const mount=useRef<HTMLDivElement>(null);
  const controller=useRef<SnowRaceController|null>(null);
  const load=useRef<AbortController|null>(null);
  const audio=useRef<RaceAudio|null>(null);
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;load.current?.abort();controller.current?.dispose();controller.current=null;audio.current?.dispose();audio.current=null;};},[]);
  const returnLobby=()=>{load.current?.abort();load.current=null;controller.current?.dispose();controller.current=null;audio.current?.dispose();audio.current=null;setReadout(ZERO);setError('');setScreen('lobby');};
  const begin=(ai=false)=>{
    if(screen==='loading'||screen==='track') return;
    setAiMode(ai);
    audio.current?.dispose();audio.current=createAudio?.()??null;audio.current?.setMuted(muted);void audio.current?.unlock();
    setReadout(ZERO);setError('');setScreen('loading');
  };
  useEffect(()=>{
    if(screen!=='loading'||!mount.current)return;
    const abort=new AbortController();load.current=abort;let accepted=false;
    createSnowRaceHost(mount.current,dependencies,abort.signal,r=>{
      if(mounted.current&&!abort.signal.aborted)setReadout(r);
    },message=>{
      if(mounted.current&&!abort.signal.aborted){setError(message);setScreen('error');}
    },createTrail,audio.current??undefined,onMetrics,{aiRace:aiMode,elasticLaunch,recovery}).then(host=>{
      if(abort.signal.aborted||!mounted.current){host.dispose();return;}
      accepted=true;controller.current=host;setScreen('track');host.launch();
    }).catch(cause=>{
      if(!abort.signal.aborted&&mounted.current){setError(cause instanceof Error?cause.message:'Unable to load the snow course.');setScreen('error');}
    });
    return()=>{if(!accepted)abort.abort();};
  },[screen,dependencies,createTrail,aiMode,elasticLaunch]);
  useEffect(()=>{if(screen==='error'){load.current?.abort();controller.current?.dispose();controller.current=null;audio.current?.dispose();audio.current=null;}},[screen]);
  const hold=(side:'left'|'right',e:React.PointerEvent<HTMLButtonElement>)=>{
    if(readout.phase!=='racing')return;e.preventDefault();
    try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}
    controller.current?.steering.touchKey(side,true);
  };
  const release=(side:'left'|'right')=>controller.current?.steering.touchKey(side,false);
  const brakePointer=useRef<number|null>(null);
  const brakeDown=(e:React.PointerEvent<HTMLButtonElement>)=>{if(readout.phase!=='racing'||brakePointer.current!==null)return;e.preventDefault();brakePointer.current=e.pointerId;try{e.currentTarget.setPointerCapture(e.pointerId);}catch{}controller.current?.steering.setBrake(true);};
  const brakeUp=(e:React.PointerEvent<HTMLButtonElement>)=>{if(brakePointer.current===e.pointerId){brakePointer.current=null;controller.current?.steering.setBrake(false);}};
  useEffect(()=>{if(readout.phase!=='racing'){brakePointer.current=null;controller.current?.steering.setBrake(false);}},[readout.phase]);
  useEffect(()=>{const end=(e:TouchEvent)=>{if(e.touches.length===0){brakePointer.current=null;controller.current?.steering.clearTouch();}};const blur=()=>{brakePointer.current=null;controller.current?.steering.clear();};window.addEventListener('touchend',end,{capture:true,passive:true});window.addEventListener('touchcancel',end,{capture:true,passive:true});window.addEventListener('blur',blur);return()=>{window.removeEventListener('touchend',end,true);window.removeEventListener('touchcancel',end,true);window.removeEventListener('blur',blur);};},[]);
  if(screen==='lobby') return <div className="snow-sled-page snow-sled-lobby">
    <header className="snow-lobby-header"><button type="button" onClick={onExit} aria-label="Back to Games" className="snow-icon-btn">‹</button><span>TONPLAYGRAM <em>SPORT</em></span><span className="snow-label">LOCAL</span></header>
    <section className="snow-lobby-copy">
      <span className="snow-eyebrow">WINTER SPORT • TIRANA</span>
      <h1>Snow Sled<br/><span>Racing</span></h1>
      <p>Ride the snowy city streets. Find a clear racing line and race two local AI or the clock.</p>
      <div className="snow-course-card"><span className="snow-course-icon" aria-hidden="true">❄</span><div>{courses?.length&&onCourseChange?<><label htmlFor="snow-course-select"><small>SELECT COURSE</small></label><select className="snow-course-select" id="snow-course-select" aria-label="Select winter sprint" value={courseId} onChange={e=>onCourseChange(e.currentTarget.value)}>{courses.map(course=><option key={course.id} value={course.id}>{course.label} · {course.distance} m</option>)}</select></>:<><small>COURSE 01</small><strong>{venueName}</strong></>}<span>Point-to-point • Touch steering</span><label className="snow-launch-choice"><input type="checkbox" checked={elasticLaunch} onChange={e=>setElasticLaunch(e.currentTarget.checked)}/><span>Elastic start</span></label></div></div>
      <button type="button" className="snow-primary" onClick={()=>begin(true)}>Race 2 local AI <span>↗</span></button>
      <button type="button" className="snow-secondary" onClick={()=>begin(false)}>Start local sprint</button>
      <small className="snow-lobby-note">Local AI race or time trial. Online racing is not available in this version. <a href="/assets/snow-sled/ATTRIBUTION.md" target="_blank" rel="noopener noreferrer" style={{color: "inherit"}}>Asset credits</a>.</small>
    </section>
    <footer>Automatic downhill movement • Swipe to steer • Hold brake to slow down.</footer>
  </div>;
  const racing=screen==='track'&&readout.phase==='racing';
  return <div className="snow-sled-page snow-sled-race" data-race-phase={readout.phase} data-race-speed={readout.speedKmh} data-race-progress={readout.progress} data-race-lateral={readout.lateral} data-race-brake={readout.brake} data-race-steer={readout.steer} data-race-quality={readout.quality} data-race-position={readout.position??''} data-ai-race={aiMode} data-elastic-launch={elasticLaunch} data-checkpoints={readout.gate?.passed??0} data-checkpoint-total={readout.gate?.total??0}>
    <div className="snow-race-mount" ref={mount}/>
    {screen==='track'&&<>
      <header className="snow-race-hud">
        <div className="snow-speed"><span>SPEED</span><strong>{Math.round(readout.speedKmh)} <small>km/h</small></strong></div>
        <div className="snow-hud-actions"><button type="button" className="snow-pause snow-icon-btn" aria-label="Pause race" onClick={()=>controller.current?.pause()} disabled={!racing&&readout.phase!=='countdown'}>Ⅱ</button>{createAudio&&<button type="button" className="snow-icon-btn snow-audio" aria-label={muted?'Unmute race audio':'Mute race audio'} aria-pressed={muted} onClick={()=>{const next=!muted;setMuted(next);audio.current?.setMuted(next);}}>{muted?'♩':'♪'}</button>}</div>
        <div className="snow-time"><span>TIME</span><strong>{formatTime(readout.elapsed)}</strong></div>
        <div className="snow-progress" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(readout.progress*100)}><i style={{width:`${readout.progress*100}%`}}/></div>
        <div className="snow-race-info">{readout.position&&<div className="snow-race-place" aria-label={`Race position ${readout.position} of 3`}><span>PLACE</span><strong>{readout.position}<small>/3</small></strong></div>}{readout.gate&&<div className="snow-race-gate" aria-label={`Checkpoint ${readout.gate.passed} of ${readout.gate.total}`}><span>CP {readout.gate.passed}/{readout.gate.total}</span><strong>{readout.gate.nextLabel}{!readout.gate.finished&&` · ${Math.ceil(readout.gate.nextDistance)} m`}</strong></div>}</div>
      </header>
      {racing&&!readout.recovery&&<div className="snow-steering" aria-label="Steering controls">
        <button type="button" aria-label="Steer left" onPointerDown={e=>hold('left',e)} onPointerUp={()=>release('left')} onPointerCancel={()=>release('left')} onLostPointerCapture={()=>release('left')}>‹</button>
        <button type="button" className={readout.brake?"snow-brake snow-brake-held":"snow-brake"} aria-label="Hold to brake" onPointerDown={brakeDown} onPointerUp={brakeUp} onPointerCancel={brakeUp} onLostPointerCapture={brakeUp}>BRAKE</button>
        <button type="button" aria-label="Steer right" onPointerDown={e=>hold('right',e)} onPointerUp={()=>release('right')} onPointerCancel={()=>release('right')} onLostPointerCapture={()=>release('right')}>›</button>
      </div>}
      {racing&&readout.recovery&&controller.current?.recoveryInput&&<SnowRecoveryControls phase={readout.recovery} input={controller.current.recoveryInput} speed={readout.speedKmh/3.6} canMount={!!readout.recoveryCanMount}/>}
      {racing&&!readout.recovery&&readout.stalled&&<div className="snow-stalled" role="status"><p>Stopped on the route.</p><button type="button" className="snow-secondary" onClick={()=>controller.current?.restart()}>Restart sprint</button></div>}
      {readout.phase==='countdown'&&<div className="snow-countdown" aria-live="polite"><span>{elasticLaunch?'PULLBACK':'READY'}</span><strong>{Math.max(1,readout.countdown)}</strong></div>}
      {readout.phase==='paused'&&<div className="snow-overlay" role="dialog" aria-label="Race paused" aria-modal="true"><section className="snow-panel"><span className="snow-eyebrow">LOCAL SPRINT</span><h2>Paused</h2><button className="snow-primary" type="button" onClick={()=>controller.current?.resume()}>Resume <span>›</span></button><button className="snow-secondary" type="button" onClick={()=>controller.current?.restart()}>Restart race</button><button className="snow-secondary" type="button" onClick={returnLobby}>Return to lobby</button></section></div>}
      {readout.phase==='finished'&&<div className="snow-overlay" role="dialog" aria-label="Sprint finished" aria-modal="true"><section className="snow-panel snow-result-panel"><span className="snow-eyebrow">{elasticLaunch?'ELASTIC START • FINISH':'GRAVITY START • FINISH'}</span><h2>Finish!</h2><p className="snow-result-time">{formatFinishTime(readout.elapsed)}</p>{readout.position?<><p>Place {readout.position} of 3</p><ol className="snow-race-results">{readout.standings?.map((r,i,all)=>{const before=all[i-1];const tied=r.finished&&before?.finished&&formatFinishTime(r.elapsed)===formatFinishTime(before.elapsed);const delta=tied?r.elapsed-before.elapsed:0;return <li key={r.id}><span>{r.position}. {r.label}</span><strong>{r.finished?formatFinishTime(r.elapsed):'Unfinished'}{tied&&<small className="snow-result-delta"> {delta>0?'(+<1 ms)':'(tie)'}</small>}</strong></li>})}</ol><p className="snow-result-timing-note">Finish order uses simulated crossing times, displayed to milliseconds. Deltas compare the preceding racer.</p></>:<p>Local sprint complete.</p>}<button className="snow-primary" type="button" onClick={()=>controller.current?.restart()}>Race again <span>↗</span></button><button className="snow-secondary" type="button" onClick={returnLobby}>Return to lobby</button></section></div>}
    </>}
    {screen==='loading'&&<div className="snow-overlay" role="status" aria-live="polite"><section className="snow-panel"><div className="snow-loader" aria-hidden="true"/><h2>Loading course</h2><p>Preparing the Tirana scene and sports assets.</p><button className="snow-secondary" type="button" onClick={returnLobby}>Cancel</button></section></div>}
    {screen==='error'&&<div className="snow-overlay" role="alert"><section className="snow-panel"><h2>Course unavailable</h2><p>{error}</p><button className="snow-primary" type="button" onClick={returnLobby}>Return to lobby</button></section></div>}
  </div>;
}
