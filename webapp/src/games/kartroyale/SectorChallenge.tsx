import React from 'react';
import {Flag,RotateCcw} from 'lucide-react';
import type {RecordedLap} from './ghostLap.mjs';
import type {SectorStatus} from './sectorPractice.mjs';
import {formatTime} from './raceClock';
import './sectorChallenge.css';

export type Attempt={
  entry:RecordedLap;sector:number;attempts:number;best?:number;report?:SectorStatus;
};
const gap=(t:number)=>(t<-.005?'−':t>=.005?'+':'')+Math.abs(t).toFixed(2)+' s';
export function SectorHud({live}:{live:SectorStatus}){
  const {lift,targetSpeed,progress,remaining,delta,limit,elapsed}=live;
  return <aside className="rr-telemetry" aria-label="Sector coach">
    <div className="rr-sector-panel rr-practice-coach">
      <strong className={delta>.005?'rr-slower':'rr-faster'}>{gap(delta)}</strong>
      <div><i style={{width:100*progress+'%'}}/></div>
      <b className={lift?'rr-slower':''}>
        {limit-elapsed<10?Math.ceil(limit-elapsed)+' s LEFT':remaining<6?'FINISH':(lift?'LIFT':'PACE')+' · '+Math.round(targetSpeed*3.6)+' km/h'}
      </b>
      <small>{Math.ceil(remaining)} m TO GATE</small>
    </div>
  </aside>;
}

export function PracticeReport({attempt,start,back}:{
  attempt:Attempt;start:(entry:RecordedLap,sector:number)=>boolean;back:()=>void;
}){
  const {report,entry,sector,attempts,best}=attempt;
  const [error,setError]=React.useState(false);
  if(!report)return null;
  const {outcome,delta,elapsed,target,clean}=report;
  const success=outcome==='finished';
  const title=success?(Math.abs(delta)<.005?'Dead heat':delta<0?'Ghost beaten':'Sector complete'):
    outcome==='timeout'?'Time expired':outcome==='recovery'?'Kart recovered':'Kart retired';
  return <div className="kr-results-backdrop">
    <section className="kr-results rr-practice-report" aria-label="Sector results">
      <div className="kr-eyebrow"><Flag size={16}/> SECTOR {sector} · RUN {attempts}</div>
      <h2>{title}</h2>
      <strong className={success&&delta<=0?'rr-faster':'rr-slower'}>{success?gap(delta):'DNF'}</strong>
      <dl>
        <div><dt>{entry.lap?'Lap '+entry.lap:'Prior best'}</dt><dd>{formatTime(target)}</dd></div>
        <div><dt>Your time</dt><dd>{success?formatTime(elapsed):'—'}</dd></div>
        <div><dt>Run best</dt><dd>{best?formatTime(best):'—'}</dd></div>
      </dl>
      <p>{success?(clean?'Clean run. ':'')+'Practice times stay separate from your lap records.':'Reach the next gate without recovering the kart.'}</p>
      <button type="button" className="kr-start" onClick={()=>setError(!start(entry,sector))}>
        <RotateCcw size={17}/> Retry S{sector}
      </button>
      <button type="button" className="kr-secondary kr-full" onClick={()=>setError(!start(entry,sector%4+1))}>
        Next sector · S{sector%4+1}
      </button>
      {error&&<p role="alert">No matching line. Choose a different lap in the replay.</p>}
      <button type="button" className="kr-secondary kr-full" onClick={back}>Back to race results</button>
    </section>
  </div>;
}
