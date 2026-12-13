import {PaceComparison} from './RacePace';
import {useState} from 'react';
import {Check, CloudRain, ListFilter, Sun, Flag, Trophy, ShieldCheck} from 'lucide-react';
import type {TrackConfig} from './simulation.mjs';
import {formatTime} from './career';
import {legalLap,recordId,sectorReference,sessionSectorPlan,type CircuitBook,type RecordEntry,type Score} from './circuitBook.mjs';
import type {RaceTelemetry} from './raceTelemetry.mjs';

export function roadIsWet(track:TrackConfig,weather:string) {
  return weather==='rain' && track.surface!=='gravel' && track.surface!=='dirt';
}

function marks(entry?:RecordEntry) {
  return Number(!!entry)+Number(!!entry?.clean)+Number(entry?.place===1);
}
function Badges({entry}:{entry?:RecordEntry}) {
  return <span className="rr-marks" aria-label={marks(entry)+' of 3 marks'}>
    <Flag size={14} data-on={!!entry} aria-label="Finished" />
    <ShieldCheck size={16} data-on={!!entry?.clean} aria-label="Clean lap" />
    <Trophy size={14} data-on={entry?.place===1} aria-label="Won" />
  </span>;
}

export function CircuitTools({track,entry,weather,toggle,browse,count}:{
  track:TrackConfig;entry?:RecordEntry;weather:string;toggle:()=>void;browse:()=>void;count:number
}) {
  const wet=weather==='rain';
  return <div className="rr-circuit-tools">
    <button onClick={browse} aria-label="Browse circuits" aria-haspopup="dialog"><ListFilter size={16} />{count} CIRCUITS</button>
    <Badges entry={entry}/>
    {track.surface!=='gravel' && track.surface!=='dirt' && <button aria-label="Rain on asphalt" aria-pressed={wet} onClick={toggle}>
      {wet?<CloudRain size={15}/>:<Sun size={15}/>}{wet?'RAIN':'DRY'}</button>}
  </div>;
}

const fold=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');

export function CircuitList({tracks,id,book,weather,choose}:{
  tracks:TrackConfig[];id:string;book:CircuitBook;weather:string;choose:(id:string)=>void;
}) {
  const [query,setQuery]=useState('');
  const rows=tracks.map((t,i)=>({t,i,r:book[recordId(t.id,roadIsWet(t,weather))]}));
  const matches=rows.filter(({t})=>fold(t.name+' '+(t.district||'')).includes(fold(query.trim())));
  return <div className="rr-circuit-list">
    <div><strong>{rows.reduce((n,{r})=>n+marks(r),0)} / {rows.length*3} MARKS</strong> · {weather==='rain'?'RAIN ON ASPHALT':'DRY'}</div>
    <p>Finish, drive one clean lap and win. Earn each mark once per circuit in regular VS AI races. Wet and dry records are separate.</p>
    <input type="search" aria-label="Find a circuit" placeholder="Find a street or circuit" value={query} onChange={e=>setQuery(e.target.value)}/>
    {matches.map(({t,i,r})=><button key={t.id} aria-pressed={id===t.id} onClick={()=>choose(t.id)}>
      <span>{id===t.id?<Check size={16}/>:String(i+1).padStart(2,'0')}</span>
      <span>{t.name}<small>{r?.best?'BEST LAP '+formatTime(r.best.time):r?'BEST FINISH P'+r.place:'NO RECORD'} · {t.surface||'asphalt'}</small></span>
      <Badges entry={r}/>
    </button>)}
    {!matches.length&&<p role="status">No matching circuits.</p>}
  </div>;
}

export function SectorReport({timing,score,stored}:{timing:RaceTelemetry;score?:Score;stored:boolean}) {
  const laps=timing.laps;
  if(!laps?.length)return null;
  const fastest=sectorReference(null,laps);
  const target=sessionSectorPlan(laps);
  return <section className="rr-lap-review" aria-label="Lap comparison">
    <header><b>{score?.improved?'NEW BEST LAP':'LAP COMPARISON'}</b>{score&&<Badges entry={score.entry}/>}</header>
    {score&&<PaceComparison laps={laps} previous={score.previous}/>}
    <table><thead><tr><th>Lap</th>{[1,2,3,4].map(i=><th key={i}>S{i}</th>)}<th>Time</th></tr></thead>
    <tbody>{laps.map((lap,i)=><tr key={i} data-valid={legalLap(lap)}>
      <th scope="row">{i+1}</th>
      {[0,1,2,3].map(j=><td key={j} data-best={legalLap(lap)&&laps.every(other=>!legalLap(other)||lap.sectors[j]<=other.sectors[j])}>{lap.sectors[j]?.toFixed(2)??'—'}</td>)}
      <td data-best={lap===fastest}>{legalLap(lap)?formatTime(lap.time):'INVALID'}</td>
    </tr>)}</tbody></table>
    {target&&<aside className="rr-sector-plan" aria-label="Best sector combination">
      <b>IDEAL LAP <time>{formatTime(target.ideal)}</time></b>
      <span>{target.focus
        ? `S${target.focus.sector} on lap ${target.focus.lap} was ${target.focus.saving.toFixed(2)} s quicker than on your fastest lap.`
        : 'All four sectors on your fastest lap matched your session bests.'}</span>
    </aside>}
    {score&&!stored&&<p role="status">Device storage is unavailable. Marks last until you close the garage.</p>}
  </section>;
}
