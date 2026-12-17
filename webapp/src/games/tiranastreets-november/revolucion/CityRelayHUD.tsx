import { ArrowUp, Radio, RotateCcw } from 'lucide-react';
import { relayHoldSeconds, relayMedal, relaySeconds, relayStops, type relayView, type startRelay } from './cityRelay.mjs';
import { useHeldControl } from './useHeldControl';
import './cityRelay.css';

export function RelayEntry({start}:{start:()=>void}) {
  return <div className="rv-relay-entry" lang="sq">
    <button type="button" className="rv-back" onClick={start}><Radio size={18} aria-hidden="true"/> Stafetë sinjali</button>
    <small>Tri pika në qytet · {relaySeconds} sekonda · Sfido kohën</small>
  </div>;
}

function HoldToSync({ready, notice, progress, hold}: {
  ready:boolean, notice:string, progress:number, hold:(down:boolean)=>void
}) {
  const bind = useHeldControl(hold);
  return <button type="button" className="rv-relay-hold" disabled={!ready} {...bind} aria-keyshortcuts="U">
    {ready ? <>Mbaj për sinjal <kbd>U</kbd></> : notice}
    <i aria-hidden="true" style={{transform:`scaleX(${progress/relayHoldSeconds})`}}/>
  </button>;
}

type Run = ReturnType<typeof startRelay>;
export function RelayCard({run, view, hold, retry, exit}: {
  run: Run, view: ReturnType<typeof relayView>, hold:(down:boolean)=>void, retry:()=>void, exit:()=>void
}) {
  if (!view) {
    const finished = run.status === 'complete';
    return <div className="rv-relay-card" lang="sq">
      <div role="status">{finished ? `${relayMedal(run.time)} · ${Math.ceil(relaySeconds-run.time)} s · 3/3` :
        run.status === 'timeout' ? `Koha mbaroi · ${run.index}/3` : `Stafeta u ndërpre · ${run.index}/3`}</div>
      <div className="rv-relay-row">
        <button type="button" onClick={retry}><RotateCcw size={14} aria-hidden="true"/> Provo sërish</button>
        <button type="button" onClick={exit}>Vazhdo në qytet</button>
      </div>
    </div>;
  }
  const seconds = Math.ceil(run.time);
  const ready = view.nearby && !view.blocked && view.settled;
  const notice = view.driving ? 'Zbrit për të sinkronizuar' : view.blocked ? 'Ndërveprimi i padisponueshëm' : 'Ndalo brenda rrethit';
  return <div className="rv-relay-card" lang="sq" data-urgent={seconds <= 15}>
    <div className="rv-relay-row">
      <span className="rv-relay-heading"><Radio size={14} aria-hidden="true"/> Sinjali {run.index+1}/{relayStops.length}</span>
      <time aria-label="Koha e mbetur">{seconds}s</time>
    </div>
    <div className="rv-relay-row">
      <ArrowUp className="rv-relay-arrow" aria-hidden="true" size={17} style={{transform:`rotate(${view.forward}rad)`}}/>
      <b>{view.stop.label}</b>
      <span>{Math.ceil(view.distance)} m</span>
    </div>
    {view.nearby && <HoldToSync ready={ready} notice={notice} progress={run.progress} hold={hold}/>}
    {run.fedBack > 0 && <small role="status">Sinjali u rikthye</small>}
  </div>;
}
