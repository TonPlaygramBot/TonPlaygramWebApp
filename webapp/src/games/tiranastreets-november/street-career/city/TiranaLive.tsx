import { MALL_GAMES } from '../../../tirana-mall/mallCatalog.mjs';
import {CityCheckout} from './CityCheckout';
import { useState } from 'react';
import { ArrowUpRight, ChevronRight, MapPin, MessagesSquare, Navigation, Trophy } from 'lucide-react';
import { CITY_VENUES, clubDestination, streetVenue, nearbyVenue, type CityVenue } from './venues.mjs';
import { openCityEvents, nearestMarchPoint, meters } from './events.mjs';
import { contactAt, offer, periods } from './careerCity.mjs';
import { deliveryOffers, parcelStop } from './rallyDelivery.mjs';
import type { StreetCareerRuntime, StreetView } from '../StreetCareerRuntime';
import { VenuePanel } from './VenuePanel';

type Props = {
  game:StreetCareerRuntime; onResume:()=>void; onConnect:()=>void;
  onEnter:(place:CityVenue)=>void;
  march?:StreetView['march'];
};
const tabs = ['Live','Clubs','People','Cup'] as const;
const distance = (a:{x:number,z:number},b:{x:number,z:number}) => {
  const d = meters(a,b);
  return d < 1000 ? Math.ceil(d)+' m' : (d/1000).toFixed(1)+' km';
};
type Stop = {name:string,x:number,z:number,id?:string};
const calls = {gathering:'Gathering', riot:'Revolucion', recovery:'Recovery'};

export default function TiranaLive({game,onResume,onConnect,march,onEnter}:Props) {
  const city = game.profile.city, player = game.state.players.local;
  const here = !march?.joined && game.canVisit ? nearbyVenue(player) : null;
  const currentClub = !march?.joined && game.canVisit ? streetVenue(player) : null;
  const [gameFilter,setGameFilter] = useState('');
  const [tab,setTab] = useState<typeof tabs[number]>((here||currentClub)&&!march?.joined&&!march?.canJoin?'Clubs':'Live');
  const [error,setError] = useState('');
  const [deliveryNote,setDeliveryNote] = useState('');
  const now = Date.now();
  // Project the phone destinations once, without moving simulation anchors.
  const events = openCityEvents(now,city)
    .map(e=>march?.joined && march.district===e.district ? {...e,serial:march.serial,phase:'riot'} : e)
    .map(event=>({...event,...nearestMarchPoint(event,player)}))
    .sort((a,b)=>meters(a,player)-meters(b,player));
  const active = events.find(e=>e.phase==='riot' && e.serial===march?.serial) ??
    events.find(e=>e.phase==='riot');
  const clubs = [...CITY_VENUES].sort((a,b)=>meters(player,a)-meters(player,b));
  const venue = (id:string) => CITY_VENUES.find(v=>v.id===id)!;
  const route = (v:Stop) => {
    game.setDestination({name:v.name,x:v.x,z:v.z,...(v.id?.startsWith('march-') || v.id?.startsWith('club-') || v.id==='parcel' ? {id:v.id} : {})});
    onResume();
  };
  const navigate = (place:Stop, label?:string) => <button className="tl-route" aria-label={label} onClick={()=>route(place)}>
    <Navigation size={14}/> Route · {distance(player,place)}
  </button>;
  const parcel=parcelStop(city.parcel);
  const source=clubs.find(v=>!v.home);
  const parcelTarget=(site:Stop)=>({...nearestMarchPoint(site,player),name:site.name+' · Crowd delivery',id:'parcel'});
  const atDestination=parcel && meters(player,parcelTarget(parcel.site))<=12;
  function finish(action:'deliver'|'cancel') {
    if (!game.rallyDelivery(action)) {
      setError('Stop on foot at the crowd. If no one needs this parcel, cancel it for another order.');
      return;
    }
    setError('');
    setDeliveryNote(action==='cancel' ? 'Delivery cancelled.' : game.profile.city.news[0]);
  }
  const offers=here && !here.home ? deliveryOffers(city,here.id,now) : [];
  const collection=!parcel && !city.job && source && <article className="tl-block">
    <div className="tl-kicker">Crowd deliveries · Career XP</div>
    {here && !here.home ? <>
      <strong>Pick up at {here.name}</strong>
      <p>Take one parcel to the crowd. Open Tirana Live on foot there to hand it over.</p>
      {offers.map(({kind,name,xp,site})=><button key={kind} onClick={()=>act(here,'parcel:'+kind+':'+site.district)}>
        {name} → {site.name} · +{xp} XP
      </button>)}
      {!offers.length && <p>New orders appear when the next march starts.</p>}
    </> : <>
      <p>Collect Flaka, fireworks, masks or goggles at {source.name}.</p>
      {navigate(source,'Route to crowd delivery pickup')}
    </>}
  </article>;
  function act(place:CityVenue,action:string) {
    const ok = game.cityAction(place.id,action);
    setError(ok?'':'This host is unavailable. Return on foot when the area is clear.');
    if (ok && action==='accept' && game.profile.city.job) route(venue(game.profile.city.job.to));
    const loaded=ok && action.startsWith('parcel:') && parcelStop(game.profile.city.parcel);
    if (loaded) route(parcelTarget(loaded.site));
  }
  const current = march?.serial===active?.serial ? march : undefined;
  const eventCard = active && <article className="tl-feature">
    <div className="tl-kicker">City event · optional</div>
    <h3>{active.name}</h3>
    <p>Revolucion · {current?.joined ? 'Walk away to leave' : Math.ceil((active.until-now)/60000)+' min left'}</p>
    {current?.joined ? <>
      <p>{current.hint}</p>
      {current.target && !current.near && navigate(current.target, 'Route to rally point')}
      <button aria-label="Leave Revolucion" onClick={()=>{game.leaveDistrict();onResume();}}>Leave Revolucion</button>
    </> : current?.canJoin && !current.loading ?
      <button aria-label="Join Revolucion" onClick={()=>{
        if (game.joinDistrict(active.serial)) onResume();
        else setError('This gathering is unavailable. Try again on foot in free roam.');
      }}>Join Revolucion <ArrowUpRight size={16}/></button> : <>
        <p>{current?.loading ? 'Resume to see the crowd.' : 'Walk into the crowd to take part. Walk away to leave.'}</p>
        {navigate(active, 'Route to Revolucion')}
      </>}
  </article>;
  function person(v:CityVenue) {
    const h=contactAt(city,v,now), level=game.wallet?.cityBusinesses?.[v.id] ?? 0;
    const next=offer(city,v,CITY_VENUES,now);
    return <article key={v.id} className="tl-block">
      <div className="tl-line"><span className="tl-face">{h.name[0]}</span>
        <div><strong>{h.name} · {h.role}</strong><p>{h.routine} · {h.mood}</p></div></div>
      <p>{h.character} · Lives in {h.home}</p>
      {h.met && <p>{h.trust>=5?'Friend':'Contact'} · {h.trust} trust · {h.deliveries} deliveries</p>}
      {here!==v ? <><p>{v.name}</p>{navigate(v)}</> : !h.met ?
        <button onClick={()=>act(v,'meet')}>Meet {h.name}</button> : <>
        {!city.job && !parcel && <><p>“Can you take {next.item.toLowerCase()} to {h.next.name} at {next.to.name}?”</p>
          <button onClick={()=>act(v,'accept')}>Take job · {next.pay} XP <ChevronRight size={14}/></button></>}
        <details><summary>{h.business} · {level?'Level '+level:'Invest'}</summary>
          <p>Bring guests by completing local deliveries. Earn {12*Math.max(1,level)} XP per guest.</p>
          {level>0 && <p>{h.customers} guests · {h.income} XP earned</p>}
          {h.trust<2 ? <p>Reach 2 trust by helping {h.name}.</p> : level<3 &&
            <CityCheckout game={game} district={v.id} label={h.business+' level '+(level+1)} level={level+1}/>}
          {level>0 && (h.promo?<p>Ad active · {h.promo} visits left</p>:
            <button onClick={()=>act(v,'promote')}>Post local ad · 3 visits</button>)}
        </details></>}
    </article>;
  }
  return <section className="tl" aria-label="Tirana Live">
    <div className="tl-line tl-summary"><button aria-label="Open TPG wallet" onClick={()=>game.openWallet()}>{game.wallet?.balanceTPG.toLocaleString() ?? '—'} TPG ↗</button>
      <span>{city.xp} XP</span>
      <button onClick={onConnect}><MessagesSquare size={16}/> Chat</button></div>
    <nav aria-label="Tirana Live sections">{tabs.map(t=><button key={t} aria-pressed={tab===t}
      onClick={()=>{setTab(t);setError('');}}>{t}</button>)}</nav>
    <div key={tab} className="tl-stream">
      {error && <p role="alert">{error}</p>}
      {deliveryNote && <p role="status">{deliveryNote}</p>}
      {!game.canSaveCity && <p role="alert">Device save unavailable. Keep this session open.</p>}
      {!game.canVisit && <p>Visit in free roam. Stop on foot at street level to enter.</p>}
      {parcel && <article className="tl-block">
        <div className="tl-kicker">Crowd delivery · +{parcel.xp} XP</div>
        <strong>{parcel.name} → {parcel.site.name}</strong>
        {atDestination ? <button onClick={()=>finish('deliver')}>Hand over to the crowd</button> :
          navigate(parcelTarget(parcel.site),'Route to crowd delivery')}
        <details><summary>Order options</summary>
          <button onClick={()=>finish('cancel')}>Cancel delivery</button>
        </details>
      </article>}
      {city.job && <article className="tl-block">
        <div className="tl-kicker">Delivery · +{offer(city,venue(city.job.from),CITY_VENUES,now).pay} XP</div>
        <strong>{venue(city.job.to).name}</strong>
        {city.job.to===here?.id && here ?
          <button onClick={()=>act(here,'deliver')}>Hand over to {contactAt(city,here,now).name}</button> : navigate(venue(city.job.to))}
      </article>}
      {tab==='Live' && <>
        {eventCard}
        {collection}
        {events.filter(e=>e!==active).map(e=><div key={e.id} className="tl-block">
          <div className="tl-kicker">{calls[e.phase as keyof typeof calls]}</div>
          <strong>{e.name}</strong><p>{e.phase==='recovery'?'Traffic is returning. Nearby deliveries pay extra.':
            e.phase==='riot'?'Walk into the crowd to take part.':'A crowd is forming. Expect slower traffic.'}</p>
          {navigate(e, 'Route to '+e.name)}
        </div>)}
        <div className="tl-kicker">Your city · local news</div>
        {game.lastResult && <p>{game.lastResult.title} complete</p>}
        {city.news.length===0 && <button onClick={()=>setTab('People')}>Meet your first contact <ChevronRight size={16}/></button>}
        {city.news.map((n:string,i:number)=><div className="tl-news" key={i}>{n}</div>)}
      </>}
      {tab==='Clubs' && <>
        {currentClub && <>
          <button className="tl-enter" onClick={()=>onEnter(currentClub)}>{currentClub.outdoor ? 'Visit outdoor games' : 'Enter 3D hall'} <ArrowUpRight size={16}/></button>
          <VenuePanel venue={currentClub} onClose={onResume} onLaunch={(_,id)=>game.saveVisit(id)}/>
        </>}
        {here && !here.home && <>{collection}{person(here)}</>}
        <select aria-label="Find a game" className="tl-games" value={gameFilter} onChange={e=>setGameFilter(e.target.value)}>
          <option value="">All venues</option>
          <option value="parks">Park tables · Murlan &amp; Domino</option>
          {MALL_GAMES.map(g=><option key={g.slug} value={g.slug}>{g.name}</option>)}
        </select>
        {clubs.filter(v=>v!==currentClub && (!gameFilter || (gameFilter==='parks'
          ? v.outdoor && v.games.some(g=>g.slug==='domino-royal')
          : v.games.some(g=>g.slug===gameFilter))))
          .map(v=>({v,pin:clubDestination(v)}))
          .sort((a,b)=>meters(player,a.pin)-meters(player,b.pin))
          .map(({v,pin})=><article className="tl-block" key={v.id}>
            <strong><MapPin size={14}/> {v.name}</strong>
            <p>{v.outdoor ? 'Outdoors' : v.door ? 'Club entrance' : 'Meet here'} · {v.games.map(g=>g.name).join(' · ')}</p>
            {navigate(pin,'Route to '+v.name)}
          </article>)}
      </>}
      {tab==='People' && <>{clubs.filter(v=>!v.home).map(person)}</>}
      {tab==='Cup' && <>
        <div className="tl-line"><Trophy size={24}/><strong>{city.trophies} trophies · {city.jobs} deliveries</strong></div>
        <p>Deliver five orders in a week to earn a city trophy. Meet club hosts to find work.</p>
        <button onClick={()=>setTab('People')}>Find a host <ChevronRight size={16}/></button>
        <table><caption>Personal records · local Career</caption>
          <thead><tr><th>Period</th><th>Orders</th><th>Job XP</th></tr></thead>
          <tbody>{Object.entries(periods(now)).map(([label,key])=>{
            const record=city.leagues[label]?.period===key?city.leagues[label]:null;
            return <tr key={label}><td>{label}</td><td>{record?.jobs??'—'}</td><td>{record?.xp??'—'}</td></tr>;
          })}</tbody></table>
      </>}
    </div>
  </section>;
}
