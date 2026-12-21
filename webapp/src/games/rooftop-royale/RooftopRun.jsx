import React,{useEffect,useRef,useState} from 'react';
import {createRooftopRun,startRooftopRun,tickRooftopRun,SKILL_STEP,FALL_PENALTY} from './rooftopCore.mjs';
import {makeRooftopScene} from './rooftopScene.mjs';
import './rooftopRun.css';
import {TIRANA_MAP_CREDIT} from './rooftopTiranaMap.mjs';

const asClock=t=>{
  const s=Math.max(0,Math.ceil(t));
  return [Math.floor(s/60),s%60].map(v=>String(v).padStart(2,'0')).join(':');
};
const viewOf=s=>({remaining:s.course.limit-s.t-s.player.falls*FALL_PENALTY,status:s.status,falls:s.player.falls,
  gap:s.player.grounded&&s.player.roof<s.course.roofs.length-1?s.course.roofs[s.player.roof].end-s.player.z:null,
  roof:s.player.roof,c:s.player.checkpoints,total:s.course.roofs.filter(r=>r.gate==='checkpoint').length,result:s.result,
  rival:s.rival?.finishedAt!==null&&s.rival?'AI finished':s.rival?'AI rival':null,
});
const pointFor={ArrowLeft:'left',ArrowRight:'right',KeyA:'left',KeyD:'right',ArrowDown:'brake',KeyS:'brake'};
export default function RooftopRun({mode='time-trial',courseId='atrium',onExit,onFinish}={}){
  const stage=useRef(null),controller=useRef(null),finishRef=useRef(onFinish);
  finishRef.current=onFinish;
  const [round,setRound]=useState(0);
  const [view,setView]=useState(()=>viewOf(createRooftopRun({mode,courseId})));
  const [problem,setProblem]=useState('');
  const [assets,setAssets]=useState(null);
  const [applied,setApplied]=useState(false);
  const neutral=createRooftopRun({mode,courseId});
  const name=neutral.course.name;
  useEffect(()=>{
    if(mode==='online')return undefined;
    const state=createRooftopRun({mode,courseId});
    const keys=new Set(),points=new Map();
    let pendingJump=false,handle=0,last=0,carry=0,ui=0,stopped=false,delivered=false,assetsLoaded=false;
    let scene;setView(viewOf(state));setProblem('');setApplied(false);setAssets(null);
    const clear=()=>{keys.clear();points.clear();pendingJump=false;last=0;carry=0;};
    try{scene=makeRooftopScene(stage.current,state.course,!!state.rival);}
    catch{setProblem('The 3D view couldn’t start on this device.');return undefined;}
    scene.assetsReady.then(value=>{if(!stopped){assetsLoaded=true;setAssets(value);}}).catch(error=>{if(!stopped)setProblem(error.message);});
    const lost=e=>{
      e.preventDefault();clear();stopped=true;window.cancelAnimationFrame(handle);
      setProblem('The 3D view lost its connection. Start a new run to restore it.');
    };
    scene.canvas.addEventListener('webglcontextlost',lost);
    controller.current={
      start(){if(!assetsLoaded)return;startRooftopRun(state);setView(viewOf(state));setApplied(true);},
      press(action,e){
        if(state.status!=='running')return;
        e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);
        points.set(e.pointerId,action);
        if(action==='jump')pendingJump=true;
      },
      release(e){points.delete(e.pointerId);},
      keyboardAction(action){if(state.status==='running'&&action==='jump')pendingJump=true;},
    };
    const keydown=e=>{
      if(state.status!=='running'||e.metaKey||e.ctrlKey||e.altKey)return;
      if(pointFor[e.code]){keys.add(pointFor[e.code]);e.preventDefault();}
      if(e.code==='Space'||e.code==='ArrowUp'||e.code==='KeyW'){
        if(!e.repeat)pendingJump=true;e.preventDefault();
      }
    };
    const keyup=e=>{if(pointFor[e.code])keys.delete(pointFor[e.code]);};
    const step=stamp=>{
      if(stopped)return;
      const dt=last===0?SKILL_STEP:Math.min(.05,Math.max(0,(stamp-last)/1000));last=stamp;
      if(!document.hidden){
        if(state.status==='running'){
          carry=Math.min(.085,carry+dt);
          const down=name=>keys.has(name)||[...points.values()].includes(name);
          const input={steer:Number(down('right'))-Number(down('left')),brake:down('brake'),jump:false};
          while(carry>=SKILL_STEP&&state.status==='running'){
            input.jump=pendingJump;pendingJump=false;
            tickRooftopRun(state,input,SKILL_STEP);carry-=SKILL_STEP;
          }
        }
        scene.draw(state,dt);
        if(stamp-ui>110||state.result&&!delivered){
          setView(viewOf(state));ui=stamp;
        }
        if(state.result&&!delivered){
          delivered=true;clear();finishRef.current?.(state.result);
        }
      }else clear();
      handle=window.requestAnimationFrame(step);
    };
    window.addEventListener('keydown',keydown);window.addEventListener('keyup',keyup);
    window.addEventListener('blur',clear);document.addEventListener('visibilitychange',clear);
    handle=window.requestAnimationFrame(step);
    return()=>{
      stopped=true;window.cancelAnimationFrame(handle);clear();
      window.removeEventListener('keydown',keydown);window.removeEventListener('keyup',keyup);
      window.removeEventListener('blur',clear);document.removeEventListener('visibilitychange',clear);
      scene.canvas.removeEventListener('webglcontextlost',lost);controller.current=null;scene.dispose();
    };
  },[mode,courseId,round]);
  function control(action,text,label){
    return <button type="button" className={`rr-control rr-${action}`} aria-label={label} disabled={view.status!=='running'||!!problem}
      onPointerDown={e=>controller.current?.press(action,e)} onPointerUp={e=>controller.current?.release(e)}
      onPointerCancel={e=>controller.current?.release(e)} onLostPointerCapture={e=>controller.current?.release(e)}
      onClick={e=>{if(!e.detail)controller.current?.keyboardAction(action);}}>{text}</button>;
  }
  if(mode==='online')return <main className="rr-shell"><div className="rr-sheet"><h1>Online not ready</h1><p>Live multiplayer has not been enabled for this course.</p><button className="rr-action" onClick={onExit}>Back</button></div></main>;
  return <main className="rr-shell" aria-label="Rooftop Royale course" data-run-status={view.status} data-checkpoints={view.c} data-falls={view.falls} data-roof={view.roof} data-turi-source={assets?.turi?.source} data-map-source={assets?.source} data-map-buildings={assets?.buildings}>
    <div className="rr-stage" ref={stage}/>
    <div className="rr-vignette"/>
    <header className="rr-header">
      <button type="button" className="rr-back" onClick={onExit} aria-label="Back to lobby">‹</button>
      <div><small>TURI / TIRANA SPORTS CIRCUIT</small><h1>ROOFTOP ROYALE</h1></div>
      <button type="button" className="rr-back" onClick={()=>setRound(v=>v+1)} aria-label="Reset course">↻</button>
    </header>
    <section className="rr-racedata" aria-label="Run status">
      <div><span>TIME LEFT</span><strong>{asClock(view.remaining)}</strong></div>
      <div><span>CHECKPOINTS</span><strong>{view.c}<em> / {view.total}</em></strong></div>
      <div><span>{view.rival?'RIVAL':'FALLS'}</span><strong className="rr-course-chip">{view.rival||view.falls}</strong></div>
    </section>
    <div className="rr-track" aria-hidden="true" style={{'--rr-prog':`${100*view.c/Math.max(1,view.total)}%`}}><i/></div>
    {assets&&<small className="rr-map-credit">{TIRANA_MAP_CREDIT}</small>}
    {applied&&view.falls>0&&view.status==='running'&&<aside className="rr-penalty">+{(view.falls*FALL_PENALTY).toFixed(1)}s penalties</aside>}
    {view.status==='running'&&!problem&&<p className="rr-tip" data-jump-cue={view.gap!==null&&view.gap<=2.0}>
      {view.gap!==null&&view.gap<=2.0?'JUMP NOW':'Run is automatic. Steer and jump at the marked edge.'}
    </p>}
    <nav className="rr-controls" aria-label="Parkour touch controls">
      <div>{control('left','‹','Steer left')}{control('right','›','Steer right')}</div>
      <div>{control('brake','SLOW','Slow down')}{control('jump','↑ JUMP','Jump')}</div>
    </nav>
    {(view.status==='ready'||view.result||problem)&&<div className="rr-overlay">
      <section className="rr-sheet" aria-label="Course card">
        <p className="rr-kicker">{view.result?'RUN RECAP':view.rival?'AGAINST LOCAL AI':'CLOSED SPORTS COURSE'}</p>
        <h2>{problem?'3D view unavailable':view.result?view.status==='finished'?'Run complete':'Time expired':assets?name:'Preparing Turi and Tirana'}</h2>
        <p>{problem||(view.result?`${view.result.seconds.toFixed(2)}s · ${view.c}/${view.total} checkpoints · ${view.falls} falls${view.result.placement?view.result.placement===1?' · First place':' · Second place':''}`:assets?'Two checkpoints, one finish. Steer with the arrows and tap Jump before each marked gap.':'Loading the original character and the Tirana map.')}</p>
        <button type="button" className="rr-action" disabled={!assets&&!problem} onClick={()=>view.result||problem?setRound(v=>v+1):controller.current?.start()}>{view.result||problem?'New run':'Start run'}</button>
        {view.status==='ready'&&!problem&&<small>Keyboard: A / D or arrows, Space to jump.</small>}
      </section>
    </div>}
  </main>;
}
