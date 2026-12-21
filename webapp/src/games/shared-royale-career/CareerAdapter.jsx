import {useRef,useState} from 'react';
import {beginCareerRun,commitCareerResult,getCareerPlan,readCareerProgress,rooftopCareerTelemetry} from './index.mjs';
import './career.css';

const copy={
  'bowling-first-series':['Seria e parë','Përfundo 10 raunde me të paktën 65 pikë.'],
  'bowling-lane-reader':['Zotëro korsinë','Në një seri, merr 85 pikë dhe të paktën 2 strike ose spare gjithsej.'],
  'bowling-club-final':['Finalja e klubit','Në një seri, merr 110 pikë dhe të paktën 2 strike.'],
  'rooftop-atrium':['Ngjitja e parë','Përfundo Atriumin pasi të kalosh të dyja pikat e kontrollit.'],
  'rooftop-terraces':['Përtej tarracave','Përfundo të dyja pikat e kontrollit dhe finishin, me jo më shumë se 2 rënie.'],
  'rooftop-skyline':['Finalja Skyline','Përfundo të dyja pikat e kontrollit dhe finishin pa rënë.'],
};
const names={'bowling-royale':'Bowling Royale','rooftop-royale':'Rooftop Royale'};
const stateLabel={available:'Gati për lojë',completed:'Përfunduar',locked:'I kyçur'};
const errorLabel={
  unavailable:'Ruajtja në këtë shfletues nuk është e disponueshme.',
  invalid:'Progresi lokal nuk mund të lexohet. Nuk u fshi.',
  unsupported:'Ky version nuk mund të lexojë progresin e ruajtur. Nuk u fshi.',
  'locked-mission':'Përfundo misionin e mëparshëm për të vazhduar.',
  'stale-run':'Kjo seancë ka ndryshuar. Zgjidh misionin dhe provo përsëri.',
  'invalid-result':'Rezultati nuk u njoh. Provo misionin nga fillimi.',
};
function deviceStorage(){
  try{return globalThis.localStorage??null;}catch{return null;}
}
function scoreLine(telemetry){
  return 'score' in telemetry
    ?[telemetry.score+' pikë',telemetry.strikes+' strike',telemetry.spares+' spare'].join(' · ')
    :[(telemetry.elapsedMs/1000).toFixed(2)+' s',telemetry.checkpoints+'/'+telemetry.totalCheckpoints+' pika',telemetry.falls+' rënie'].join(' · ');
}

function CareerScreen({gameId,Runtime,onExit,storageOverride}){
  const [storage]=useState(()=>storageOverride===undefined?deviceStorage():storageOverride);
  const [progress,setProgress]=useState(()=>readCareerProgress(storage,gameId));
  const [run,setRun]=useState(null),live=useRef(null);
  const [pending,setPending]=useState(null);
  const [issue,setIssue]=useState('');
  const [result,setResult]=useState(()=>progress.lastResult??null);

  function leaveRun(){
    live.current=null;
    setRun(null);
    setProgress(readCareerProgress(storage,gameId));
  }
  function start(missionId){
    if(pending||live.current)return;
    const next=beginCareerRun(storage,gameId,missionId);
    if(next.status!=='started'){
      setProgress(readCareerProgress(storage,gameId));
      setIssue(errorLabel[next.status]??'Ky mision nuk mund të nisë tani.');
      return;
    }
    live.current=next.run;
    setIssue('');
    setResult(null);
    setProgress(next.progress);
    setRun(next.run);
  }
  function saveOutcome(input){
    const saved=commitCareerResult(storage,gameId,input);
    if(saved.status==='recorded'||saved.status==='duplicate'){
      setPending(null);
      setIssue('');
      setResult(saved.result);
      setProgress(saved.progress);
    }else{
      setPending(saved.status==='unavailable'?input:null);
      setIssue(errorLabel[saved.status]??'Rezultati nuk mund të ruhet.');
      setProgress(readCareerProgress(storage,gameId));
    }
  }
  function finish(runId,raw){
    const current=live.current;
    if(!current||current.runId!==runId)return;
    live.current=null;
    setRun(null);
    const telemetry=gameId==='rooftop-royale'?rooftopCareerTelemetry(raw):raw;
    if(!telemetry){
      setIssue(errorLabel['invalid-result']);
      return;
    }
    saveOutcome({...current,telemetry});
  }

  if(run){
    if(gameId==='rooftop-royale')return <Runtime key={run.runId} mode="career" courseId={run.courseId} onExit={leaveRun} onFinish={value=>finish(run.runId,value)}/>;
    // Bowling already has a full local scoreboard against an AI. Career uses
    // that exact game and its one canonical terminal onComplete callback.
    return <Runtime key={run.runId} mode="ai" onExit={leaveRun} onComplete={value=>finish(run.runId,value)}/>;
  }
  const missions=progress.missions??[];
  const current=missions.find(m=>m.status==='available');
  const completed=missions.filter(m=>m.status==='completed').length;
  const storageIssue=progress.status!=='ok'&&progress.status!=='fresh'?errorLabel[progress.status]:null;
  const resultTitle=result&&(copy[result.missionId]?.[0]??result.missionId);
  return <main className="tpg-career" aria-label={'Career · '+names[gameId]}>
    <div className="tpg-career-shell">
      <header className="tpg-career-head">
        <button className="tpg-career-back" type="button" onClick={onExit}>‹ Mënyrat</button>
        <span className="tpg-career-tag">Career lokal</span>
        <h1>{names[gameId]}</h1>
        <p>{missions.length?completed+' / '+missions.length+' misione të përfunduara':'Progresi nuk mund të lexohet.'}</p>
        {missions.length>0&&<progress max={missions.length} value={completed} aria-label="Misionet e përfunduara"/>}
      </header>
      {(issue||storageIssue)&&<section className="tpg-career-notice" role="alert">{issue||storageIssue}
        {pending&&<button type="button" onClick={()=>saveOutcome(pending)}>Provo ta ruash përsëri</button>}
      </section>}
      {result&&<section className="tpg-career-result" role="status">
        <b>{result.passed?'Misioni u përfundua':'Objektivi nuk u arrit'}</b>
        <span>{resultTitle} · {scoreLine(result.telemetry)}</span>
        <span>{current?'Misioni aktual: '+(copy[current.id]?.[0]??current.title):'Të gjitha misionet janë përfunduar.'}</span>
      </section>}
      {progress.activeRun&&!result&&!pending&&!issue&&
        <p className="tpg-career-notice">Seanca e fundit nuk u përfundua. Mund ta nisësh përsëri nga fillimi.</p>}
      <ol className="tpg-career-missions">
        {missions.map((m,i)=>{
          const [title,description]=copy[m.id]??[m.title,m.description];
          return <li key={m.id} className={'tpg-career-card '+(m.status==='available'?'is-next':'')}>
            <div className="tpg-career-card-top"><small>Misioni {i+1}</small><small>{stateLabel[m.status]}</small></div>
            <h2>{title}</h2>
            <p>{description}</p>
            {m.firstResult&&<small className="tpg-career-first">Përfundimi i parë: {scoreLine(m.firstResult.telemetry)}</small>}
            <button type="button" disabled={m.status==='locked'||!!pending} onClick={()=>start(m.id)}>
              {m.status==='completed'?'Riluaj misionin':m.status==='locked'?'I kyçur':result?.missionId===m.id&&!result.passed?'Provo përsëri':'Fillo misionin'}
            </button>
          </li>;
        })}
      </ol>
      <small className="tpg-career-local">Progresi ruhet vetëm në këtë shfletues. Nuk ofrohen shpërblime me monedha.</small>
    </div>
  </main>;
}

// Create each adapter once at module scope; the lobby feature appears only
// after a real runtime component is supplied.
export function makePrivateRoyaleCareerAdapter(gameId,Runtime){
  if(!getCareerPlan(gameId)||!Runtime)return null;
  function PrivateRoyaleCareerAdapter({onExit,storage}={}){
    return <CareerScreen gameId={gameId} Runtime={Runtime} onExit={onExit} storageOverride={storage}/>;
  }
  PrivateRoyaleCareerAdapter.displayName=names[gameId]+' Career';
  return PrivateRoyaleCareerAdapter;
}
