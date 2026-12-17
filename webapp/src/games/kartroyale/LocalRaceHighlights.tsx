import type { LocalRaceChallenge, LocalRaceHighlightResult } from './localRaceHighlights.mjs';
import './local-race-highlights.css';

const label={direct:'Dritan Hoxha',alternate:'Rruga e Kavajës'} as const;
function formatted(value:number){
 const ms=Math.floor(value*1000);
 return `${Math.floor(ms/60000)}:${String(Math.floor(ms/1000)%60).padStart(2,'0')}.${String(ms%1000).padStart(3,'0')}`;
}
export function LocalRaceChallengePanel({weekly}: {weekly:LocalRaceChallenge}){
 return <details className="kr-local-highlights">
   <summary>Weekly challenge <span>{weekly.complete?'Complete':`${weekly.clean}/${weekly.target}`}</span></summary>
   <p>Make {weekly.target} clean overtakes in completed local races. Resets Mondays, UTC.</p>
   {(weekly.bests.direct!==undefined||weekly.bests.alternate!==undefined)&&<dl>
     {(['direct','alternate'] as const).map(route=><div key={route}>
       <dt>{label[route]}</dt><dd>{weekly.bests[route]!==undefined?formatted(weekly.bests[route]!):'No record'}</dd>
     </div>)}
   </dl>}
  </details>;
}
export function LocalRaceHighlightPanel({result,onWatch}: {
 result:LocalRaceHighlightResult;
 onWatch?:()=>void;
}){
 if(result.exhibition)return <section className="kr-local-highlights" aria-label="Rival Run replay">
  <div className="kr-local-highlight-title"><strong>Rival Run replay</strong><span>This race only</span></div>
  {onWatch&&<button type="button" className="kr-local-replay-button" onClick={onWatch}>Watch finish pass · 5 s</button>}
 </section>;
 const record=result.branchTime;
 return <section className="kr-local-highlights" aria-label="Local race highlights">
  <div className="kr-local-highlight-title"><strong>Local race highlights</strong><span>{result.saved?'This device':'Not saved'}</span></div>
  {record&&<dl><div><dt>{label[record.route]}{record.improved?' · New best':''}</dt><dd>{formatted(record.best)}</dd></div></dl>}
  <p>Clean overtakes this week: <b>{result.weekly.clean}/{result.weekly.target}</b>{result.weekly.complete?' · Challenge complete':''}</p>
  {result.replay&&onWatch&&<button type="button" className="kr-local-replay-button" onClick={onWatch}>
    Watch finish pass · 5 s
  </button>}
 </section>;
}
