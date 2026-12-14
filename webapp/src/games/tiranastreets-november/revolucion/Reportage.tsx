import { useMemo, useState } from 'react';
import { ArrowRight, Aperture, Camera, Check, ChevronDown, Navigation2, Newspaper, X } from 'lucide-react';
import { PhotoEdition } from './PhotoEdition';
import { photoWalks, planWalk } from './photoWalks.mjs';
import { districts } from './cityWalk.mjs';
import { stories, type reportReadings } from './reportage.mjs';
import './reportage.css';

export type ReportView = NonNullable<ReturnType<typeof reportReadings>>;
export type ReportAction = (action: number | 'lens' | 'stop' | {walk:number,distances:number[]}) => void;
const times={day:'Ditë',dusk:'Muzg',night:'Natë'};
const skies={clear:'Kthjellët',rain:'Shi',fog:'Mjegull'};

function rank(count:number) {
  return count===stories.length ? 'Kronist i Tiranës' : count>=4 ? 'Korrespondent' :
    count>=1 ? 'Reporter' : 'Në terren';
}

export function nextStory(r:ReportView,here:number,distances:number[]) {
  if (!r.album[here]) return here;
  let best=-1;
  for (let i=0;i<stories.length;i++)
    if (!r.album[i] && (best<0 || distances[i]<distances[best])) best=i;
  return best;
}

export function ReportJournal({ report:r, here, distances, select, expanded }: {
  report:ReportView, here:number, distances:number[], select:ReportAction, expanded:boolean
}) {
  const [chosen,pick]=useState(()=>{
    const next=nextStory(r,here,distances);
    return r.district>=0 ? r.district : next>=0 ? next : here;
  });
  const [routes,setRoutes]=useState(!!r.walk);
  const plans=useMemo(()=>photoWalks.map((_,index)=>planWalk(index,distances)!),[distances]);
  const [route,chooseRoute]=useState(()=>r.walk?.index??plans.reduce((a,b)=>a.meters<b.meters?a:b).index);
  const plan=plans[route];
  const chosenWalk=r.walk?.index===route?r.walk:null;
  const stops=chosenWalk?.stops??plan.stops;
  const suggested=nextStory(r,here,distances);
  const row=r.album[chosen], same=chosen===r.district && !r.published;
  return <details className="rv-journal" open={expanded || undefined} lang="sq">
    <summary><Newspaper size={19} aria-hidden/>Zërat e Tiranës
      <span>{r.count}/7</span><ChevronDown size={16} aria-hidden/></summary>
    <article>
      <div className="rv-journal-rank">{rank(r.count)} <b>{r.total} pikë</b></div>
      <div role="group" aria-label="Lloji i reportazhit" className="rv-walk-tabs">
        <button type="button" aria-pressed={!routes} onClick={()=>setRoutes(false)}>Lagjet</button>
        <button type="button" aria-pressed={routes} onClick={()=>setRoutes(true)}>Itineraret</button>
      </div>
      {routes ? <section className="rv-photo-walk">
        <select aria-label="Itinerari fotografik" value={route} onChange={e=>chooseRoute(+e.target.value)}>
          {photoWalks.map((walk,i)=><option key={i} value={i}>{walk.title}</option>)}
        </select>
        <div className="rv-walk-stops">{stops.map((id,i)=>
          <span key={id} data-done={i<(chosenWalk?.pages.length??0)} aria-current={chosenWalk && id===r.district?'step':undefined}>
            {i<(chosenWalk?.pages.length??0)?'✓ ':''}{id+1} {districts[id].short}
          </span>)}</div>
        <small>Rreth {chosenWalk?.meters??plan.meters} m · {2*stops.length} pamje · numrat në hartë</small>
        {chosenWalk && <strong role="status">{chosenWalk.done?'Itinerari u krye':chosenWalk.pages.length+' / '+stops.length+' ndalesa'} · {chosenWalk.score}/{stops.length*200} pikë</strong>}
        {chosenWalk?.done ? <PhotoEdition key={'series-'+route} stops={stops} title={photoWalks[route].title} pages={chosenWalk.pages}/> :
          <p>Ec ose shko me kart. Në çdo ndalesë hap kamerën në këmbë. Pas dy pamjeve udhëzimet kalojnë te ndalesa tjetër.</p>}
        {(!chosenWalk || chosenWalk.done) && <button className="rv-start-walk" type="button" onClick={()=>select({walk:route,distances})}>
          <Navigation2 size={16} aria-hidden/>{chosenWalk?'Përsërite itinerarin':'Nis itinerarin'} · {districts[plan.stops[0]].short}
        </button>}
        {r.walk && !chosenWalk && <small>Nisja e një itinerari tjetër mbyll të mëparshmin. Albumi ruhet.</small>}
      </section>:<>
      <div className="rv-journal-strip" aria-label="Lagjet e reportazhit" role="group">
        {districts.map((d,i)=><button type="button" key={i} title={d.short} aria-pressed={i===chosen}
          aria-label={d.short+(r.album[i]?' · në album':'')} onClick={()=>pick(i)}>
          {r.album[i]?<Check aria-hidden size={16}/>:i+1}
        </button>)}
      </div>
      <h3>{stories[chosen].title}</h3>
      <small>{districts[chosen].short} · {Math.ceil(distances[chosen])} m</small>
      {row ? <>
        <div className="rv-prints">
          {row.prints.map((shot,i)=><figure key={i}>
            {shot.image?<img alt={districts[chosen].short+' · '+(i+1)} src={shot.image}/>:<Aperture size={24} aria-hidden/>}
            <figcaption>{shot.score}/100</figcaption>
          </figure>)}
        </div>
        <small>{row.score}/200 · {times[row.hour as keyof typeof times]} · {skies[row.weather as keyof typeof skies]}</small>
        <p>{stories[chosen].copy}</p>
        <PhotoEdition key={chosen} stops={[chosen]} title="Zërat e Tiranës" pages={[row]}/>
      </> : <p>Shko te unaza në këmbë. Hap kamerën dhe rrëshqit gishtin për të mbajtur në qendër dy pamjet. Çdo lagje e re të jep 8 sekonda sprint.</p>}
      {r.walk && !same && <small>Nisja e një reportazhi tjetër mbyll itinerarin. Albumi ruhet.</small>}
      {row && suggested>=0 && <button type="button" className="rv-start-story" onClick={()=>select(suggested)}>
        <ArrowRight size={16} aria-hidden/> Reportazhi tjetër · {districts[suggested].short}
      </button>}
      <button className="rv-start-story" type="button" onClick={()=>select(chosen)}>
        <Camera aria-hidden size={17}/>{same?'Vazhdo':row?'Provo sërish':'Nis reportazhin'} · {districts[chosen].short}
      </button>
      </>}
      {r.district>=0 && <button className="rv-stop-story" type="button" onClick={()=>select('stop')}>
        Mbyll reportazhin
      </button>}
      <small>{r.storeFailed?'Albumi nuk u ruajt. Pamjet mbeten gjatë lojës.':'Albumi ruhet vetëm në këtë pajisje.'}</small>
    </article>
  </details>;
}

// Only the controls in the right column own touches. The centre guide is
// transparent to the existing camera drag, pinch and movement surfaces.
export function ReportControl({ report:r, action }: {report:ReportView,action:ReportAction}) {
  if (r.district<0) return null;
  if (r.published) return <aside className="rv-report-result" role="status" lang="sq">
    <strong>{r.walk?.done?'Itinerari u krye':r.best?'Në album':'Reportazhi u krye'}</strong>
    <span>{r.score}/200{r.bonus?' · +'+r.bonus+' s sprint':''}</span>
    <small>{r.walk?(r.walk.done?r.walk.score+'/'+r.walk.stops.length*200+' pikë':'Më pas · '+districts[r.walk.stops[r.walk.pages.length]].short):rank(r.count)+' · '+r.count+'/7'}</small>
  </aside>;
  const f=r.frame;
  const stop=r.walk?(r.walk.pages.length+1)+'/'+r.walk.stops.length+' · ':'';
  if (!f?.near && !r.lens) return <small className="rv-report-away" lang="sq">
    {stop}{f && f.distance < 90 ? <><Navigation2 size={14} fill="currentColor"
      style={{verticalAlign:'middle',transform:'rotate('+f.heading+'rad)'}} aria-hidden/>
      {f.subject} · {Math.ceil(f.distance)} m</> : 'Reportazh · '+districts[r.district].short}
  </small>;
  return <button type="button" className="rv-report-toggle" aria-keyshortcuts="O" onClick={()=>action('lens')} lang="sq">
    {r.lens?<X size={16} aria-hidden/>:<Camera size={16} aria-hidden/>}
    {r.lens?'Mbyll kamerën':stop+'Hap kamerën'}
  </button>;
}

export function Viewfinder({report:r}: {report:ReportView}) {
  const f=r.frame;
  if (!r.lens || (!f && !r.flash)) return null;
  const locked=!!f && !f.hint;
  return <div className="rv-report-lens" data-locked={locked} data-snap={r.flash} lang="sq">
    <div className="rv-frame-bars">
      <i/><i/><i/><i/>
      <Aperture size={22} aria-hidden/>
      <span>{r.flash ? 'KADRI U RUAJT' : (r.index+1)+'/2 · '+f?.subject}</span>
      {f && !r.flash && <section>
        <strong role="status">{locked?'Mbaje kështu':f.hint}</strong>
        <span><Navigation2 size={13} fill="currentColor" style={{transform:'rotate('+f.heading+'rad)'}} aria-hidden/>
          {Math.ceil(f.distance)} m</span>
        <progress value={r.progress} max={1} aria-label="Regjistrimi i pamjes"/>
      </section>}
    </div>
  </div>;
}
