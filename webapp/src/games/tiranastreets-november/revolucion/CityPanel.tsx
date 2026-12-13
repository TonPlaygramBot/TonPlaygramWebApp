import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { Check, ChevronDown, Footprints, MapPin, Navigation2, Users, X } from 'lucide-react';
import { districts } from './cityWalk.mjs';
import './cityPanel.css';

export function DistrictChoice({ value, onChange }: { value: number, onChange: (id: number) => void }) {
  return <label className="rv-district-choice">
    <MapPin size={16} aria-hidden="true" /> Starting district
    <select value={value} title={districts[value]?.name} onChange={event => onChange(+event.target.value)}>
      {districts.map(({ short }, id) => <option key={id} value={id}>{short}</option>)}
    </select>
  </label>;
}

type CityView = {
  contest?: {police:number[], goal:number} | null,
  district: number, walking: boolean, destination: number, nearby: number,
  heading: number, distance: number, distances: number[], completed: number[], rounds: number
};

type CityProps = {
  view: CityView, choose: (id: number) => void, enter: () => void, leave: () => void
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

export function CityPanel({ view: v, choose, enter, leave }: CityProps) {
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
  let next = -1;
  if (v.contest && !v.walking && decided(v.district)) {
    for (let i=0;i<v.distances.length;i++) {
      if (!decided(i) && (next<0 || v.distances[i]<v.distances[next])) next=i;
    }
  }

  useEffect(() => {
    const el = sheet.current;
    if (!el) return;
    if (el.showModal) el.showModal();
    else {
      // Older embedded web views do not implement the native dialog lifecycle.
      el.setAttribute('open', '');
      el.querySelector('button')?.focus();
    }
    return () => el.close?.();
  }, [open]);

  function close() {
    sheet.current?.close?.();
    setOpen(false);
    toggle.current?.focus({ preventScroll: true });
  }

  return <div className="rv-city">
    <button type="button" ref={toggle} className="rv-city-toggle" aria-haspopup="dialog" title="Districts"
      aria-expanded={open} onKeyDown={stopActivation} onClick={() => setOpen(true)}>
      {target && !arrived ? <Compass heading={v.heading} /> : <MapPin size={17} aria-hidden="true" />}
      <span><strong>{target?.short ?? (v.walking ? 'Explore' : current.short)}</strong>
        <small>{arrived ? 'Arrived' : target ? meters(v.distance) : 'Districts'}</small>
      </span>
      <ChevronDown size={15} aria-hidden="true" />
    </button>
    {next >= 0 && <button type="button" className="rv-city-next" lang="sq"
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
        <p lang="sq">Mund të ecësh lirshëm. Për udhëzime, zgjidh një lagje e ndiq shigjetën.
          Kur të mbërrish, prek “Join”. Distancat në listë janë në vijë të drejtë.</p>
        {v.contest && <p lang="sq" className="rv-city-total">Protestuesit {v.completed.length} · {v.contest.police.length} Policia · Fiton pala me {v.contest.goal} zona</p>}
        <ol>
          {districts.map(({ name, short }, id) => {
            const done = v.completed.includes(id);
            const lost=v.contest?.police.includes(id);
            const here = v.walking ? id === v.nearby : id === v.district;
            return <li key={id}>
              <button type="button" data-district={id} aria-pressed={v.walking && id === v.destination}
                aria-current={here ? 'location' : undefined} onClick={() => { close(); choose(id); }}>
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
