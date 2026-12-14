import { useMemo, useState } from 'react';
import { Ghost, Timer, ArrowUpRight } from 'lucide-react';
import { formatTime } from './raceClock';
import { LapReplay } from './LapReplay';
import { makeCareerCourse } from './careerCourses.mjs';
import { readCareerGhost, careerGhostKey, type TimingReport } from './careerTiming.mjs';
import type { RecordedLap } from './ghostLap.mjs';
import type { Frame } from './renderer';
import './careerTiming.css';

type Practice = (entry: RecordedLap, sector: number) => boolean;
const gap = (n: number) => (n < -.005 ? '−' : n >= .005 ? '+' : '') + Math.abs(n).toFixed(2);
const tone = (n: number) => n < -.005 ? 'gain' : n >= .005 ? 'loss' : 'even';

export function TimingOption({enabled, toggle, id, kart}: {
  enabled:boolean; toggle:()=>void; id:string; kart:string;
}) {
  const previous = useMemo(()=>{
    if(!enabled) return;
    try {
      return readCareerGhost(localStorage,careerGhostKey(makeCareerCourse(id),kart))?.time;
    } catch { return; }
  },[id,kart,enabled]);
  return <button type="button" className="sc-ghost-option" onClick={toggle}
    aria-label="Career lap ghost" aria-pressed={enabled}>
    <Ghost size={19} aria-hidden/>
    <span>{previous ? 'Lap ghost · '+formatTime(previous) : 'Lap ghost'}
      <small>{enabled ? 'Save up to 12 recent best runs by kart and circuit.' : 'Replay your lines and practise any sector.'}</small>
    </span>
    <b>{enabled ? 'ON' : 'OFF'}</b>
  </button>;
}

export function CareerSplit({frame}:{frame:Frame|null}) {
  if (!frame?.lapGhost || frame.countdown) return null;
  // The displayed race lap starts at 1 on the grid. The raw player lap
  // stays at 0 until the same crossing which starts the recorder.
  const waiting=frame.racers?.find(r=>r.id===frame.playerId)?.lap===0;
  const n=frame.telemetry?.sectors.length ?? 0;
  const valid=frame.telemetry?.valid!==false;
  const delta=valid ? frame.splitDelta : null;
  return <div className="sc-live-lap" aria-label="Career lap clock">
    <Timer size={12}/>{formatTime(waiting ? 0 : frame.lapTime)}
    {waiting ? <span>Cross start line</span> : !valid ? <b data-tone="loss">Lap invalid</b>
      : delta!=null && n>0 ? <b data-tone={tone(delta)}>S{n} · {gap(delta)} s</b>
      : <span>{frame.personalBest?'Ghost '+formatTime(frame.personalBest):'Recording'}</span>}
    <div>{[0,1,2,3].map(i=><i key={i} data-passed={!waiting&&i<n&&valid}/>)}</div>
  </div>;
}

export function TimingDebrief({report,circuit,practice}:{
  report:TimingReport; circuit:string; practice:Practice;
}) {
  const [error,setError]=useState(false);
  const {entries,best,other,deltas,focus}=report;
  return <section className="sc-timing" aria-label="Career lap analysis">
    <div className="sc-record">
      <span><small>{report.improved?'NEW BEST':'FASTEST THIS RACE'} · LAP {best.lap}</small>
        <strong>{formatTime(best.ghost.time)}</strong></span>
      {other&&<span><small>VS {other.lap?'LAP '+other.lap:'PRIOR BEST'}</small>
        <b data-tone={tone(best.ghost.time-other.ghost.time)}>{gap(best.ghost.time-other.ghost.time)} s</b></span>}
    </div>
    <div className="sc-split-row">
      {best.ghost.sectors.map((seconds,i)=><button type="button" key={i}
        aria-label={'Practise sector '+(i+1)} data-focus={focus===i+1}
        onClick={()=>setError(!practice(best,i+1))}>
        <small>S{i+1} <ArrowUpRight size={12}/></small>
        <strong>{seconds.toFixed(2)}</strong>
        {deltas&&<span data-tone={tone(deltas[i])}>{gap(deltas[i])}</span>}
      </button>)}
    </div>
    <p>{focus ? 'Most time lost in S'+focus+'. ' : ''}Tap a sector to drive it against your fastest lap this race.</p>
    {!report.saved&&<p role="status">Ghost available for this review only. Device storage unavailable.</p>}
    {error&&<p role="alert">This sector has no matching line. Try another lap in replay.</p>}
    <LapReplay mode="CAREER" entries={entries} initialComparison={other} circuit={circuit} onPractice={practice}/>
  </section>;
}
