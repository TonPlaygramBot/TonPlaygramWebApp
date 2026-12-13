import type {LapTiming} from './raceTelemetry.mjs';
import {compareRacePace,type PaceGap} from './circuitBook.mjs';
import {formatTime} from './career';
import './racePace.css';

export function gapLabel(delta:number){
  const rounded=Math.round(delta*100)/100;
  return (rounded>0?'+':rounded<0?'−':'')+Math.abs(rounded).toFixed(2);
}

function gapKind(delta:number){
  return Math.abs(delta)<.005?'even':delta<0?'gain':'loss';
}

export function LivePace({gap}:{gap:PaceGap}){
  const reference=gap.referenceLap?'LAP '+gap.referenceLap:'PB';
  const change=gapLabel(gap.delta);
  return <div className="rr-live-pace" data-gap={gapKind(gap.delta)}
    aria-label={`Live gap vs ${reference} ${change} seconds`}>
    <span>LIVE · {reference}</span>
    <i aria-hidden="true"><i style={{width:Math.min(50,Math.abs(gap.delta)*50)+'%'}}/></i>
    <b>{change} s</b>
  </div>;
}

export function PaceComparison({laps,previous}:{laps:LapTiming[];previous:LapTiming|null}){
  const comparison=compareRacePace(laps,previous);
  if(!comparison)return null;
  const {changes,delta,lap,referenceLap}=comparison;
  const scale=Math.max(.01,...changes.map(Math.abs));
  const target=referenceLap?'lap '+referenceLap:'previous PB';
  const focus=changes.indexOf(Math.max(...changes));
  return <div className="rr-pace-comparison" aria-label="Sector gains and losses">
    <div>Lap {lap} vs {target} <b data-gap={gapKind(delta)}>{gapLabel(delta)} s</b></div>
    <ol>
      {changes.map((value,i)=><li key={i} data-gap={gapKind(value)}>
        S{i+1}<i aria-hidden="true"><i style={{width:Math.abs(value)/scale*100+'%'}}/></i>
        <b>{gapLabel(value)}</b>
      </li>)}
    </ol>
    <small>
      {changes[focus]>0?`S${focus+1} cost ${changes[focus].toFixed(2)} s against ${target}.`:
       changes.every(s=>s===0)?'Even across all four sectors.':'No time lost in any sector.'}
      {!referenceLap&&previous&&` PB ${formatTime(previous.time)}.`}
    </small>
  </div>;
}
