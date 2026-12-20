import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Footprints, MapPin, Navigation2, Users, X } from 'lucide-react';
import { ReportControl, ReportJournal, type ReportView, type ReportAction } from './Reportage';
import { districts } from './cityWalk.mjs';
import './cityPanel.css';
import { RouteMap, type MapPosition } from './RouteMap';

export function DistrictChoice({ value, onChange }: { value: number, onChange: (id: number) => void }) {
  return <label className="rv-district-choice">
    <MapPin size={16} aria-hidden="true" /> Zona e nisjes
    <select value={value} title={districts[value]?.name} onChange={event => onChange(+event.target.value)}>
      {districts.map(({ short }, id) => <option key={id} value={id}>{short}</option>)}
    </select>
  </label>;
}

type CityView = MapPosition & {
  bend?: {direction:string, meters:number}|null,
  contest?: {police:number[], goal:number} | null,
  district: number, walking: boolean, destination: number, nearby: number,
  heading: number, distance: number, distances: number[], completed: number[], rounds: number
};

type CityProps = {
  primaryRoute?:boolean, report?:ReportView|null, reporting?:ReportAction, onBrowse?: (active:boolean)=>void, view: CityView, choose: (id: number) => void, enter: () => void, leave: () => void
};

const meters = (distance: number) => Math.ceil(distance) + ' m';

// The compass shares the camera's clockwise bearing. The dial stays upright
// when Turi looks around, even when the camera faces back along the route.
function Compass({ heading }: { heading: number }) {
  const hour = (Math.round(heading * 6 / Math.PI) % 12 + 12) % 12 || 12;
  return <span className="rv-city-compass" role="img" aria-label={hour + ' o’clock'}>
    <Navigation2 size={17} fill="currentColor" style={{ transform: 'rotate(' + heading + 'rad)' }} />
  </span>;
}

function stopActivation(event: KeyboardEvent<HTMLButtonElement>) {
  // Keep Enter and Space on these buttons from also activating gameplay.
  if (event.code === 'Enter' || event.code === 'Space') event.stopPropagation();
}

// Both the hand-held control and the map must suggest the same unfinished
// gathering. Reading distances invokes the city router, so do it on demand.
export function nextGathering(v: CityView) {
  const here = v.walking ? v.nearby : v.district;
  const distances = v.distances;
  let next = -1;
  for (let i=0; i<distances.length; i++) {
    if (i===here || v.completed.includes(i) || v.contest?.police.includes(i)) continue;
    if (next<0 || distances[i]<distances[next]) next=i;
  }
  return next;
}

export function CityPanel({ view: v, choose, enter, leave, onBrowse, report, reporting, primaryRoute }: CityProps) {
  const [journalOpen, setJournalOpen] = useState(false);
  const [open, setOpen] = useState(false);
  const sheet = useRef<HTMLDialogElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const title = useId();
  const target = v.walking ? districts[v.destination] : undefined;
  const nearby = v.walking ? districts[v.nearby] : undefined;
  const arrived = !!nearby && nearby === target;
  const current = districts[v.district];
  const decided = (id: number) => v.completed.includes(id) || v.contest?.police.includes(id);
  // Offer directions only after a result. Never change course automatically.
  const suggest = v.contest && !v.walking && !primaryRoute && decided(v.district);
  const next = suggest || open ? nextGathering(v) : -1;

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    if (el.showModal) el.showModal();
    else {
      // Older embedded web views do not implement the native dialog lifecycle.
      el.setAttribute('open', '');
      el.querySelector('button')?.focus();
    }
    onBrowse?.(true);
    return () => {
      el.close?.();
      onBrowse?.(false);
    };
  }, [open,onBrowse]);

  function close() {
    sheet.current?.close?.();
    setOpen(false);
    setJournalOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }

  function go(id:number) {
    close();
    choose(id);
  }
  return <div className="rv-city">
    <button type="button" ref={toggle} className="rv-city-toggle" aria-haspopup="dialog" title="Districts"
      aria-expanded={open} onKeyDown={stopActivation} onClick={() => setOpen(true)}>
      {target && !arrived ? <Compass heading={v.heading} /> : <MapPin size={17} aria-hidden="true" />}
      <span><strong>{target?.short ?? (v.walking ? 'Explore' : current.short)}</strong>
        <small>{arrived ? 'Arrived' : target ? meters(v.distance) : 'Harta'}</small>
        {target && !arrived && v.bend && v.bend.meters<80 &&
          <small className="rv-bend" lang="sq">{v.bend.direction} · {v.bend.meters} m</small>}
      </span>
      <ChevronDown size={15} aria-hidden="true" />
    </button>
    {report && reporting && <>
      <ReportControl report={report} action={reporting}/>
      {(report.published || report.district<0) && <button className="rv-report-link" type="button"
        onKeyDown={stopActivation} aria-haspopup="dialog" lang="sq"
        onClick={()=>{setJournalOpen(true);setOpen(true);}}>
        {report.published?'Albumi':'Reportazh'} · {report.count}/7
      </button>}
    </>}
    {suggest && next >= 0 && <button type="button" className="rv-city-next" lang="sq"
      title={districts[next].name} onKeyDown={stopActivation} onClick={()=>choose(next)}>
      <Footprints size={17} aria-hidden="true"/><span>Drejt {districts[next].short}</span>
    </button>}
    {nearby && <button type="button" className="rv-city-join" title={nearby.name}
      onKeyDown={stopActivation} onClick={enter}>
      <Users size={17} aria-hidden="true" /><span>Join {nearby.short}</span>
    </button>}
    {open && <dialog ref={sheet} className="rv-city-sheet" aria-labelledby={title}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.key === 'Escape') { event.preventDefault(); close(); }
      }}
      onCancel={event => { event.preventDefault(); close(); }}
      onClick={event => { if (event.target === event.currentTarget) close(); }}>
      <div>
        <header>
          <div><strong id={title}>Walk Tirana</strong>
            <small>{v.completed.length+(v.contest?.police.length??0)} of {districts.length} districts complete</small>
          </div>
          <button type="button" aria-label="Close districts" onClick={close}><X size={19} /></button>
        </header>
        {report && reporting && <ReportJournal report={report} here={v.walking && v.nearby>=0?v.nearby:v.district}
          distances={v.distances} expanded={journalOpen}
          select={action=>{close();reporting(action);}}/>}
        {v.origin && <RouteMap position={v} initial={target?v.destination:next>=0?next:v.district}
          won={v.completed} lost={v.contest?.police??[]} travel={go}/>}
        <p lang="sq">Për udhëzime, prek një numër dhe pastaj “Nisu”, ose zgjidh një lagje nga lista.
          Mund të ecësh edhe pa zgjedhur një rrugë.</p>
        {v.contest && <p lang="sq" className="rv-city-total">Protestuesit {v.completed.length} · {v.contest.police.length} Policia · Fiton pala me {v.contest.goal} zona</p>}
        <ol>
          {districts.map(({ name, short }, id) => {
            const done = v.completed.includes(id);
            const lost=v.contest?.police.includes(id);
            const here = v.walking ? id === v.nearby : id === v.district;
            return <li key={id}>
              <button type="button" data-district={id} aria-pressed={v.walking && id === v.destination}
                aria-current={here ? 'location' : undefined} onClick={() => go(id)}>
                {done ? <Check size={18} role="img" aria-label="Completed" /> :
                  lost ? <span className="rv-police-zone" aria-label="Policia">P</span> :
                  <span aria-hidden="true">{String(id + 1).padStart(2, '0')}</span>}
                <span><strong>{short}{lost && " · Policia"}</strong>{name}</span>
                <small>{here ? 'Here · ' : ''}{meters(v.distances[id])}</small>
              </button>
            </li>;
          })}
        </ol>
        {(!v.walking || target) && <button type="button" className="rv-city-leave" onClick={() => { close(); leave(); }}>
          <Footprints size={17} aria-hidden="true" />Walk freely
        </button>}
      </div>
    </dialog>}
  </div>;
}
