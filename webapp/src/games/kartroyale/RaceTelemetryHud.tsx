import type {Frame,Result} from './renderer';
import {liveSplit,sectorReference} from './circuitBook.mjs';
import type {LapTiming} from './raceTelemetry.mjs';
import {formatTime} from './career';
import './raceTelemetry.css';
import {LivePace,gapLabel} from './RacePace';
import {RouteReadout} from './RouteReadout';
import {isFinalLap} from './raceNavigation.mjs';
import {racePhaseCue, type RacePhase} from './racePhaseCue.mjs';

const phaseLabels: Record<RacePhase, string> = {
  launch:'OPENING LAP · FIND YOUR LINE',
  middle:'LAP 2 · BUILD YOUR PACE',
  final:'FINAL LAP · EVERY CORNER COUNTS',
  draft:'IN THE SLIPSTREAM · SET UP A PASS',
  pack:'WHEEL TO WHEEL',
  defend:'RIVAL RIGHT BEHIND',
  chase:'RIVAL WITHIN REACH',
};

export function RaceTelemetryHud({frame,benchmark}:{frame:Frame|null;benchmark?:LapTiming|null}){
  if(!frame||frame.countdown||frame.freeRoam)return null;
  const timing=frame.telemetry,phase=racePhaseCue(frame);
  const split=!frame.online && !frame.timeTrial ? liveSplit(timing,benchmark) : undefined;
  const reference=split && sectorReference(benchmark,timing?.laps);
  const pace=!frame.online&&!frame.timeTrial&&!frame.retired&&!frame.reversing&&timing?.valid?frame.pace:undefined;
  const delta=frame.splitDelta ?? split?.delta;
  const cooldown=timing?.draftCooldown??0;
  const corner=!frame.online&&!frame.timeTrial&&!frame.rivalRun?frame.cornerCue:undefined;
  const cornerMessage=corner&&<small className="rr-corner-cue" role="status" data-earned={corner.bonus>0}>
    {corner.exit==='charging'?'HOLD THE LINE · EXIT CHARGED':
      corner.exit==='ready'?'STRAIGHTEN + GAS FOR BOOST':
      corner.exit==='boost'?`EXIT BOOST · CLEAN ×${corner.count}`:
      corner.bonus?`CLEAN ×${corner.count} · +${corner.bonus} BOOST`:'HOLD THE INSIDE LINE'}
  </small>;
  const sectorStyle=(i:number)=>{
    const size=timing?.sectors.length??0;
    if(i>=size)return i===size?'rr-now':'';
    if(!reference || !timing)return 'complete';
    return timing.sectors[i]<=reference.sectors[i]?'complete rr-gain':'complete rr-loss';
  };
  return <div className="rr-telemetry" aria-label="Race telemetry">
    <div className="rr-sector-panel">
      <div className="rr-sector-strip" aria-label={`${timing?.sectors.length||0} of 4 timing sectors complete`}>
        {[0,1,2,3].map(i=>{
          const label='S'+(i+1);
          const change=pace&&reference&&timing&&i<timing.sectors.length?
            gapLabel(timing.sectors[i]-reference.sectors[i]):null;
          return <span key={i} className={sectorStyle(i)}
            aria-label={change?`${label} ${change} seconds`:label}>{change||label}</span>;
        })}
      </div>
      <RouteReadout frame={frame}/>
      {frame.rivalRun?<strong style={{fontSize:11}}>RIVAL RUN · {frame.rivalRun.passes}/5
        <small role={frame.rivalRun.cue?'status':undefined}>{frame.rivalRun.cue?('CLEAN PASS · '+frame.rivalRun.cue.toUpperCase()):frame.rivalRun.target?((frame.rivalRun.phase==='draft'?'DRAFT ':frame.rivalRun.phase==='hold'?'HOLD LEAD · ':'PASS ')+frame.rivalRun.target.toUpperCase()):'DRAFT A RIVAL THEN PASS CLEANLY'}</small></strong>
        :timing?.valid===false?<strong className="rr-invalid">RECOVERY · LAP INVALID</strong>:
        pace?<LivePace gap={pace}/>:delta!==undefined&&delta!==null?<strong className={delta<=0?'rr-faster':'rr-slower'}>{delta>0?'+':''}{delta.toFixed(2)}s <small>{split?'VS BEST LAP':'AT LAST SPLIT'}</small></strong>:
        cornerMessage??<small>{phase?phaseLabels[phase]:frame.timeTrial?'SET YOUR BEST LAP':isFinalLap(frame.track,frame.lap)?'FINAL LAP':'CHASE THE PODIUM'}</small>}
      {timing?.valid===false?cornerMessage:(delta!=null||pace)&&
        (cornerMessage??(phase&&phase!=='launch'&&phase!=='middle'&&phase!=='final'&&<small>{phaseLabels[phase]}</small>))}
      {frame.timeTrial&&<small>{frame.online?'Fastest valid lap wins this session':frame.personalBest?`PERSONAL BEST ${formatTime(frame.personalBest)}`:'Your first valid lap creates a ghost'}</small>}
      {!frame.online&&frame.ghostSaved===false&&<small role="status">Ghost kept for this session; device save unavailable</small>}
    </div>
    {!frame.timeTrial&&<ol className="rr-rival-tower" aria-label="Nearby race positions">
      {frame.rivals?.map(r=><li key={r.id} className={r.player?'you':''}><b>{r.position}</b><span>{r.player?'YOU':r.name}</span><small>{r.player?'':r.finished?'FIN':`${r.ahead?'+':'−'}${r.meters}m`}</small></li>)}
    </ol>}
    {(cooldown>0 || timing?.draftActive || frame.slipstream>.1)&&<div className="rr-draft-indicator" data-cooldown={cooldown>0}>
      <span>{cooldown>0 ? frame.turbo>0?'DRAFT BOOST':'READY IN '+cooldown.toFixed(1)+'s' : 'SLIPSTREAM'}</span>
      <progress max={cooldown>0?4:1.5} value={cooldown>0?4-cooldown:frame.slipstream} aria-label={cooldown>0?'Draft recovery':'Slipstream charge'}/>
    </div>}
  </div>;
}

export function RaceDebrief({result}:{result:Result}){
  const me=result.racers.find(r=>r.id===result.playerId),timing=me?.telemetry;
  if(!timing)return null;
  return <section className="rr-debrief" aria-label="Driving report">
    <div><span>BEST VALID LAP</span><b>{timing.bestLap?formatTime(timing.bestLap):'—'}</b></div>
    <div><span>TOP SPEED</span><b>{Math.round(timing.topSpeed*3.6)} <small>km/h</small></b></div>
    <div><span>DRIFT DISTANCE</span><b>{Math.round(timing.driftDistance)} <small>m</small></b></div>
    <div><span>SLIPSTREAM</span><b>{timing.draftSeconds.toFixed(1)} <small>s</small></b></div>
    <div><span>DRAFT BOOSTS</span><b>{timing.draftBoosts??0}</b></div>
    <div><span>CONTACT-FREE DRIVING</span><b>{timing.drivingSeconds>0?Math.round(100*timing.cleanSeconds/timing.drivingSeconds)+'%':'—'}</b></div>
    {result.cleanGridLaunch&&<p className="rr-ghost-report">CLEAN LAUNCH · Timed throttle off the grid</p>}
    {result.corners&&!result.online&&<p>{result.corners.total} clean corners · Best streak ×{result.corners.best}
      {!!result.corners.exits&&` · ${result.corners.exits} exit boosts`}</p>}
    {result.lapGhost&&!result.online&&<p className="rr-ghost-report">
      {result.personalBest
        ? `${result.newBest?'NEW LAP GHOST':'LAP GHOST'} · ${formatTime(result.personalBest)}`
        : 'Finish a lap without using recovery to set your first ghost.'}
      {result.personalBest&&(result.ghostSaved===false?' · Session only. Device storage unavailable.':' · Saved on this device.')}
    </p>}
    {result.timeTrial&&result.online&&<p>Ranked by the fastest valid lap in this session.</p>}
    {result.timeTrial&&!result.online&&<p>{result.newBest?'NEW PERSONAL BEST · GHOST UPDATED':result.personalBest?`PERSONAL BEST ${formatTime(result.personalBest)}`:'Complete a lap without recovering to record a ghost.'}{result.ghostSaved===false?' · Device save unavailable; kept for this session.':''}</p>}
  </section>;
}

export function RaceRevBar({frame}:{frame:Frame|null}){
  const rpm=frame?.powertrain?.rpm||1900;
  return <div className="rr-revbar" aria-label={`Gear ${frame?.reversing?'reverse':frame?.powertrain?.gear||1}`}>
    <span>{frame?.reversing?'R':`G${frame?.powertrain?.gear||1}`}</span><i><i style={{width:`${Math.min(100,rpm/108)}%`,background:rpm>9200?'#ff9f78':'#b9f580'}}/></i>
  </div>;
}
