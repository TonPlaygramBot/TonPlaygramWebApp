import { canGuide } from './rallyGuide.mjs';
import { reportReadings } from './reportage.mjs';
import { Viewfinder, type ReportAction } from './Reportage';
import { recoveryLabel } from './recovery.mjs';
import { waveNotice } from './waveCue.mjs';
import { aidLabel } from './fieldTeams.mjs';
import { CityPanel, DistrictChoice } from './CityPanel';
import { actionGoal, cityReadings, supportsWalk } from './cityTour.mjs';
import { trafficReadings } from './cityTraffic.mjs';
import { lightPrompt, lightReadings } from './mistLight.mjs';
import { starStatus } from './starMist.mjs';
import { neonActive } from './neon.mjs';
import { GearBar } from './GearBar';
import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, Ellipsis, ArrowRight, ArrowUp, Camera, Check, ChevronsRight, Crosshair, Hand, CloudFog, Stamp, Users, X } from 'lucide-react';
import { districts } from './cityWalk.mjs';
import { eventNames } from './director.mjs';
import { crowdSizes, type SessionConfig } from './session.mjs';
import { officerCount } from './crowdSim.mjs';
import { touchAction } from '../touchActions';
import { SessionLook } from './SessionLook';
import { zoomCamera, type SessionCamera } from './sessionCamera.mjs';
import type { begin } from './campaign.mjs';
import './session.css';
import './touchDeck.css';

type March = ReturnType<typeof begin>;
export type EventKey = keyof typeof eventNames;
const walkTip = 'Fito 4 nga 7 zonat. Përdor levën majtas për të ecur nëpër Tiranë. Shtyje deri në fund për të vrapuar. Hyr në zonën e një tubimi për t’u bashkuar automatikisht.';
const cameras = { follow: 'Pas', first: '1P', orbit: 'Orbitë', overview: 'Hartë', spectator: 'Vëzhgo' };
const gatheringNames: Record<EventKey,string> = {
  gather:'Tubim', march:'Marshim', chant:'Thirrje', clash:'Përballje',
  disperse:'Shpërndarje', arrival:'Ardhje', rain:'Rrebesh', calm:'Qetësi'
};
function itemPrompt(prompt:string) {
  if (prompt === 'Pick up') return 'Merr topin';
  if (prompt === 'Equip') return 'Mbaj topin';
  if (prompt === 'Pass') return 'Paso';
  return prompt;
}
const list = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

export function Setup({ config, select, launch, challenge, previews }: {
  config: SessionConfig, select: (next: SessionConfig) => void, launch: () => void,
  challenge?: ReactNode, previews?: ReactNode
}) {
  const update = (patch: Partial<SessionConfig>) => select({ ...config, ...patch });
  const officers = officerCount(config.count, config.district);
  const city = supportsWalk(config);
  return <div className="rv-quick-start" lang="sq">
    <h2>Tubim i lirë</h2>
    {city && <p>Prek «Afrohu», pastaj «Bashko». Fito 4 zona për të fituar Tiranën.</p>}
    <button type="button" className="rv-primary" onClick={launch}><span>Luaj tani</span>{city && <small>{districts[config.district ?? 0].short}</small>}<ArrowRight aria-hidden="true" /></button>
    {challenge}
    <details className="rv-start-settings">
      <summary>Opsione dhe kontrolle</summary>
      <div className="rv-kicker rv-roster" aria-live="polite">
        <Users size={15} aria-hidden="true" /> Turi · {config.count - officers} Protestues · {officers} Policë
      </div>
      <div className="rv-setup">
        <label>Pjesëmarrës<select value={config.count} onChange={e => update({count: +e.target.value})}>
          {crowdSizes.map(n => <option key={n} value={n}>{n}</option>)}
        </select></label>
        <label>Moti<select value={config.weather} onChange={e => update({weather: e.target.value as SessionConfig['weather']})}>
          <option value="clear">Kthjellët</option><option value="rain">Shi</option><option value="fog">Mjegull</option>
        </select></label>
        <label>Ora<select value={config.hour} onChange={e => update({hour: e.target.value as SessionConfig['hour']})}>
          <option value="day">Ditë</option><option value="dusk">Muzg</option><option value="night">Natë</option>
        </select></label>
      </div>
      {city && <><DistrictChoice value={config.district ?? 0} onChange={district => update({district})} />
        <p>{walkTip}</p></>}
      <p>Me prekjen majtas lëviz, djathtas shikon. Në tastierë: V për kamerën, E për veprim, F për ndërveprim.</p>
      {previews}
    </details>
  </div>;
}

export function ballAvailable(s: March) {
  return !s.tour?.walking && s.session?.camera.kind !== 'spectator' && s.session?.item.phase !== 'passing' &&
    !s.duel.player.action && !s.art && !neonActive(s.neon) && s.cheer.age < 0;
}

export function sessionHUD(s: March) {
  const u = s.session;
  if (!u) return null;
  const { agents, metrics, rhythm } = u.crowd;
  const star = lightPrompt(s);
  const r = s.duel.chorus;
  const chorus = r && r.until>s.elapsed && !s.tour?.walking
    ? {count:r.members.length,contacts:r.contacts,blocks:r.blocks} : null;
  const marchers = agents.reduce((n, agent) => agent.faction === 'marcher' ? n + 1 : n, 0);
  const attached = u.camera.kind !== 'overview' && u.camera.kind !== 'spectator';
  const aid = aidLabel(s);
  const dx = u.target.x - s.player.x, dz = u.target.z - s.player.z;
  return {
    canGuide: canGuide(s), guiding: !!u.guide,
    wave:waveNotice(s), approaching: s.contact.approachId>=0, responders:s.contact.responders.length,
    unit: agents[s.contact.approachId]?.unit, health:Math.ceil(s.duel.player.health),
    sight:attached && Math.max(s.feedback.veil,s.feedback.pepper)>.25, unsteady:attached && u.camera.arcade && u.camera.focusLoad>.25,
    rescue:u.field?.player.rescue ?? '', care:aid || recoveryLabel(s), assisted:u.field?.assisted??0, chorus,
    recovering:!!(aid || s.tour?.care?.remaining || s.tour?.care?.thanks || s.duel.player.health < 100),
    contact: s.contact.risk > 0 || (!!s.tour?.walking && (s.contact.distress > 0 || s.contact.marcherRisk > 0)),
    report: reportReadings(s), city: cityReadings(s), traffic: s.tour?.walking ? trafficReadings(s) : null, stars: starStatus(s), light: lightReadings(s),
    equipped: { ...s.equipped }, armor: s.armor, boost: Math.ceil(s.boost),
    zoom: u.camera.zoom, sprinting: !!s.sprinting, kit: s.duel.player.selected, tags: s.duel.score,
    pressure: attached && !s.tour?.walking ? Math.round(metrics.pressure * 100) : 0,
    regrouping: rhythm.phase==='return' && !s.tour?.walking,
    mode: u.mode, event: rhythm.phase==='spread' ? 'Shpërndarje' :
      rhythm.phase==='return' ? `Rigrupim · ${rhythm.returned}/${rhythm.participants}` :
      gatheringNames[u.director.event as EventKey], tension: Math.round(u.tension),
    retreat: agents.reduce((n,a) => n + (a.duel?.withdraw ? 1 : 0),0),
    marchers, officers: agents.length - marchers, contacts: metrics.contacts,
    calling: u.calling, joined:u.crowd.line?.joined ?? 0,
    push: !u.calling && metrics.touching && !u.pushTime && s.stamina >= 12, guard: u.guard, action: u.action,
    rounds: u.rounds, progress: u.progress, near: u.near, camera: u.camera.kind, heading: Math.atan2(dx,-dz) - u.camera.yaw,
    meters: Math.round(Math.hypot(dx,dz)), seconds: Math.floor(s.elapsed),
    stamina: Math.round(s.stamina), resolve: Math.round(s.resolve), dodge: u.cooldown <= 0 && s.stamina >= 18,
    starReady: !!star, ballReady: ballAvailable(s), prompt: star || u.item.prompt, hint: star ? "F · Kamera" : u.item.hint, score: u.item.score,
    hit: s.stagger > 0, wet: !!s.wet, warning: s.hazards.some(h => h.age < 0), message: s.gearNoticeTime ? s.gearNotice : s.noticeTime ? s.notice : ''
  };
}

type Readings = NonNullable<ReturnType<typeof sessionHUD>>;
type Traffic = NonNullable<Readings['traffic']>;

function StreetEncounter({ car }: { car: Traffic }) {
  const done = car.colour >= 3;
  const turn = (Math.round(car.heading * 6 / Math.PI) % 12 + 12) % 12 || 12;
  return <aside className="rv-traffic" lang="sq" data-phase={car.phase} data-hit={car.hit}>
    <header>
      <b role="status">{car.title}</b>
      {car.lancia && <span role="img" aria-label={car.completed + ' sfida të kryera'}><Check size={13} aria-hidden="true" />{car.completed}</span>}
    </header>
    <span className="rv-traffic-bearing">
      <ArrowUp size={15} role="img" aria-label={'Ora ' + turn} style={{transform: 'rotate(' + car.heading + 'rad)'}} />
      {Math.ceil(car.distance)} m
      {car.lancia && <span className="rv-traffic-progress" role="img" aria-label={car.colour + ' nga 3 ngjyra'}>
        {[0,1,2].map(n => <i key={n} data-filled={n < car.colour} />)} {car.colour}/3
      </span>}
    </span>
    {car.lancia && <small role="status">
      {done ? 'Sfida u krye! +4 s sprint' : car.hit ? 'Ngjyra u shtua!' :
        car.canStamp ? 'Gati për ngjyrosje' : Math.cos(car.heading) < .9 ? 'Kthehu nga makina' : 'Afrohu te makina'}
    </small>}
  </aside>;
}

function MistGuide({ cue }: {cue: NonNullable<Readings['light']>}) {
  const held = cue.phase === 'held', sent = cue.phase === 'return';
  const title = sent ? 'Sprint +2 s' : held ? 'Në dorë' :
    cue.phase === 'cloud' ? cue.glove ? 'Kapsula' : 'Mjegull' : cue.source;
  return <div className="rv-mist-guide" lang="sq" data-phase={cue.phase}>
    <span><CloudFog size={12} aria-hidden="true" />{title}</span>
    {!sent && <span>{!held && <>
      <ArrowUp size={14} aria-hidden="true" style={{transform:'rotate('+cue.heading+'rad)'}}/>
      {cue.metres} m · </>}{cue.seconds} s</span>}
    <i style={{transform:'scaleX('+cue.progress+')'}} />
  </div>;
}

function MistStatus({ status }: { status: string }) {
  const turn = '↑↗→↘↓↙←↖'.indexOf(status.slice(-1));
  return <small className="rv-star-status" aria-label={status}>
    {turn < 0 ? status : <>{status.slice(0, -1)}
      <ArrowUp size={13} aria-hidden="true" style={{ verticalAlign: 'middle', transform: 'rotate(' + turn * 45 + 'deg)' }} />
    </>}
  </small>;
}

function CareCue({label}:{label:string}) {
  // Several mobile system fonts omit diagonal arrows.
  const turn='↑↗→↘↓↙←↖'.indexOf(label.slice(-1));
  if (turn<0 || !label) return <>{label}</>;
  return <>{label.slice(0,-1)}<ArrowUp size={14} role="img" aria-label={label.slice(-1)}
    style={{verticalAlign:'middle',transform:'rotate('+turn*45+'deg)'}}/></>;
}

export function LiveHUD({view:v, street, camera, changeCamera, queue, use, dodge, tools, children, travel, stamp, browse, controlsHidden, reporting, activity, diagnostics, simple, focused, primaryRoute}: {
  simple?: boolean; focused?: boolean; primaryRoute?: boolean;
  reporting?:ReportAction, activity?:ReactNode, diagnostics?:ReactNode,
  controlsHidden?: boolean, browse?: (active:boolean)=>void, street?: string, travel: (destination?:number) => void, view: Readings, camera: SessionCamera, changeCamera: () => void, queue: (event: EventKey) => void,
  use: () => void, dodge: () => void, tools: ReactNode, children: ReactNode, stamp?: () => void
}) {
  const [events, show] = useState(false);
  const [detail, setExpanded] = useState(false);
  const spectator = v.camera === 'spectator';
  const walking = v.city?.walking;
  const traffic = walking && !spectator && !v.contact && !v.report?.lens ? v.traffic : null;
  // A player can now walk out of a Sandbox gathering with Events still open.
  useEffect(() => { if (walking) show(false); }, [walking]);
  const exposure = v.sight && v.unsteady ? 'Shikim dhe fokus i kufizuar' :
    v.sight ? 'Shikim i kufizuar' : v.unsteady ? 'Fokus i dobësuar' : '';
  const board=v.city?.contest;
  const concise = focused && !detail && !!v.city && !!board;
  const area = v.city && districts[v.city.district]?.short;
  const callsNeeded = v.score > 0 || v.tags > 0 ? 1 : 2;
  const approach = !v.approaching ? '' : v.responders>1 ? 'Policia po afrohet · Largohu' :
    v.unit==='shqiponjat' ? 'Shqiponjat po afrohen' :
    v.unit==='operacionalja' ? 'Operacionalja po afrohet' : 'FNSH po afrohet';
  // Keep directions in the scorecard during recovery so transient messages
  // cannot replace them. A nearby aid post alone stays a low-priority hint.
  const care = v.care && !v.contact && (walking || v.recovering) ?
    <small className="rv-care" lang="sq" role="status" aria-live={v.care.endsWith('%') ? 'off' : 'polite'}>
      <CareCue label={v.care}/>
    </small> : null;
  const message = v.message === 'Smoke ahead · Go around the bin' ? 'Tym përpara · Shmang koshin' :
    v.message === 'Regroup' ? 'Ribashkohu me turmën' :
    v.message === 'Delivery  ·  +15 resolve' ? 'Pasim · +15 vendosmëri' : v.message;
  const alert = v.wave || approach || exposure || (v.warning ? 'Po vjen uji' : message || (!care && v.care) || (v.wet ? 'U lage' : ''));
  return <section className="rv-hud rv-live" data-compact={!!concise} data-report={!!v.report?.lens} data-camera={v.camera} data-walking={!!walking} data-sprint={v.sprinting}>
    {!controlsHidden && <SessionLook camera={camera} />}
    {v.report?.lens && <Viewfinder report={v.report}/>}
    <div className="rv-vignette" data-hit={v.hit} />
    <div className="rv-live-top">
      <div className="rv-live-score">
        <div>
          <button type="button" className="rv-stats-toggle" aria-expanded={detail} data-regrouping={v.regrouping} aria-label="Statistikat e zonës"
            onClick={() => setExpanded(!detail)}>
            <strong title={walking ? street : undefined}>{concise ? area : walking ? street || 'Tirana' : v.event}</strong>
            {concise ? <span className="rv-zones">{v.city!.completed.length}/{board!.goal} zona</span> :
            <time>{Math.floor(v.seconds/60)}:{String(v.seconds%60).padStart(2,'0')}</time>}
            <ChevronDown aria-hidden size={15}/>
          </button>
        </div>
        {board && !spectator && <section className="rv-contest" lang="sq" aria-label="Rezultati i qytetit">
          {!concise && <span>Protestuesit <b>{v.city!.completed.length}</b></span>}
          <span className="rv-hp" aria-label="Shëndeti i Turit">♥ {v.health}</span>
          {!concise && <span><b>{board.police.length}</b> Policia</span>}
          {!walking && !concise && <i role="meter" aria-label="Kontrolli i zonës" aria-valuemin={-100} aria-valuemax={100} aria-valuenow={board.lead}>
            <i style={{width:(50+board.lead/2)+'%'}}/>
          </i>}
        </section>}
        {activity}
        {walking ? <>
          {!spectator && <div className="rv-walk-pace" lang="sq">
            <span>{v.boost ? 'Sprint +' + v.boost + ' s' : 'Energji ' + v.stamina}</span>
            <meter aria-label="Energji" value={v.stamina} min={0} max={100} />
          </div>}
          {care ??
            <small lang="sq">{v.city!.completed.length+(board?.police.length??0)}/7 tubime të përfunduara</small>}
          {traffic && <StreetEncounter car={traffic} />}
          {detail && v.mode==='free' && !v.contact && !spectator && Object.values(v.equipped).some(Boolean) &&
            <GearBar equipped={v.equipped} armor={v.armor}/>}
        </> : <>
        {board?.owner ? <small lang="sq" className="rv-owner">{board.owner==='police' ? 'Zona e policisë' : 'Zona u fitua'} · {v.city!.completed.length+board.police.length}/7</small> :
        v.kit && v.city && !v.calling ? <>
          <div lang="sq"><span>{v.city.completed.includes(v.city.district) ? 'Zona u fitua' : 'Pikë për zonën'}</span><span>{Math.min(actionGoal,v.tags)}/{actionGoal}</span></div>
          <meter min={0} max={actionGoal} value={Math.min(v.tags,actionGoal)} aria-label="Pikë për zonën" />
        </> : <>
          <div lang="sq"><span>Thirrje · {Math.min(callsNeeded, v.rounds)}/{callsNeeded}</span>{detail && <span>Pasime · {v.score}</span>}</div>
          {(detail || (!activity && v.near)) && <meter min={0} max={1} value={v.progress} aria-label="Progresi i thirrjes" />}
        </>}
        {(detail || v.pressure > 0) && <div className="rv-crowd-state">
          <span>Tension {v.tension}%</span>
          {v.pressure > 0 ? <span role="meter" aria-label="Crowd pressure" aria-valuemin={0} aria-valuemax={100}
            aria-valuenow={v.pressure}>Presion {v.pressure}%</span> :
            <small>{v.contacts} {v.contacts === 1 ? "contact" : "contacts"}</small>}
        </div>}
        {detail && <>
        <meter className="rv-tension" min={0} max={100} value={v.tension} aria-label="Tension" />
        {!care && <small lang="sq">{v.marchers} Protestues · {v.officers} Policë{!board && v.retreat > 0 && ' · ↩ ' + v.retreat}</small>}
        {board && !board.owner && (board.marchAway>0 || board.policeAway>0) && <small className="rv-returning" lang="sq">Në rikuperim · {board.marchAway} / {board.policeAway}</small>}
        </>}
        {care}
        {detail && v.chorus && <div className="rv-chorus" lang="sq">
          <span>+{v.chorus.count} në grup</span>
          <span aria-label="Kontakte dhe bllokime">{v.chorus.contacts} prekje · {v.chorus.blocks} pritje</span>
        </div>}
        {!concise && !spectator && (detail || Object.values(v.equipped).some(Boolean)) && <GearBar equipped={v.equipped} armor={v.armor} />}
        {detail && v.stars && !spectator && !v.light?.glove && <MistStatus status={v.stars} />}
        {detail && !!v.assisted && !v.light && !v.chorus && <small lang="sq" className="rv-assisted">✚ Ndihma të dhëna · {v.assisted}</small>}
        {v.light && <MistGuide cue={v.light} />}
        </>}
      </div>
      <div className="rv-live-tools">
        {tools}
        {detail && diagnostics}
        <button className="rv-back" {...touchAction(changeCamera)} aria-label={'Camera · ' + cameras[v.camera]}
          aria-keyshortcuts="V" title="Switch camera (V)"><Camera size={16}/>{cameras[v.camera]}</button>
        {!walking && v.mode === 'sandbox' && <button className="rv-back" aria-expanded={events} onClick={() => show(!events)}>
          {events ? <X size={16}/> : <CloudFog size={16}/>}Events
        </button>}
        {!v.rescue && !v.contact && !spectator && (walking || !events) && v.city && <CityPanel primaryRoute={primaryRoute} reporting={reporting} report={v.report} onBrowse={browse} view={v.city} choose={travel} enter={() => travel()} leave={() => travel(-1)} />}
      </div>
    </div>
    {!v.rescue && concise && !controlsHidden && !v.contact && !v.starReady && <button className="rv-more" type="button"
      onClick={() => setExpanded(true)}><Ellipsis size={20} aria-hidden/>Më shumë</button>}
    {traffic?.lancia && traffic.colour < 3 && traffic.canStamp && stamp &&
      <button type="button" className="rv-stamp" lang="sq" aria-label="Ngjyros" aria-keyshortcuts="F"
        onKeyDown={e => { if (e.code === 'Enter' || e.code === 'Space') e.stopPropagation(); }}
        {...touchAction(stamp)}>
        <Stamp size={19} aria-hidden="true" />Ngjyros<kbd>F</kbd>
      </button>}
    {!walking && events && <div className="rv-direct" role="group" aria-label="Trigger event">
      {list(eventNames).map(key => <button key={key} onClick={() => {queue(key);show(false)}}>{eventNames[key]}</button>)}
    </div>}
    {!v.rescue && !walking && !controlsHidden && !v.contact && alert && <div className="rv-live-alert" data-wave={!!v.wave} data-aid={alert===v.care} role="status">{alert===v.care ? <CareCue label={alert}/> : alert}</div>}
    {walking || v.rescue ? null : spectator ? <div className="rv-live-hint">Spectator · Move to explore</div> : <>
      {(!v.kit || v.calling) && !activity && !controlsHidden && !v.contact && !v.report?.lens && !board?.owner &&
        <div className="rv-live-hint" lang="sq" data-ready={v.near}>
          {focused && v.canGuide && !v.guiding ? 'Ndiq shigjetën' : v.guiding ? 'Po afrohesh' : v.near ? v.push ? 'Prek «Shty»' : v.calling ? v.joined ? 'Bashkë · +'+v.joined : 'Qëndro këtu' : 'Prek «Bashko»' :
            <><ArrowUp size={16} aria-hidden="true" style={{transform: 'rotate(' + v.heading + 'rad)'}} />{v.meters} m · Ndiq shigjetën</>}
        </div>}
      <div className="rv-live-vitals">
        <span>Vendosmëri {v.resolve}</span><i><b style={{width:v.resolve+'%'}} /></i>
        <span>{v.boost ? 'Sprint +' + v.boost + 's' : 'Energji ' + v.stamina}</span><i><b style={{width:v.stamina+'%'}} /></i>
      </div>
      <div className="rv-live-items" data-star={v.starReady || undefined}>
        {v.prompt && (!simple || !v.calling || v.starReady) && <button disabled={!v.ballReady} {...touchAction(use,v.ballReady)} aria-keyshortcuts="F"><Hand size={17} />{itemPrompt(v.prompt)}</button>}
        {detail && v.hint && <small>{v.hint}</small>}
      </div>
      {v.camera !== 'overview' && (!simple || v.kit) && <button className="rv-focus" type="button"
        aria-label="Aim zoom" aria-pressed={v.zoom > 1.05}
        {...touchAction(() => zoomCamera(camera, (camera.zoom > 1.05 ? 1 : 1.6) / camera.zoom))}>
        <Crosshair size={21} aria-hidden="true" />
        {v.zoom > 1.05 ? v.zoom.toFixed(1) + '×' : 'Syno'}
      </button>}
      <button type="button" className="rv-dodge" {...touchAction(dodge,v.dodge)} disabled={!v.dodge} aria-keyshortcuts="Q">
        <ChevronsRight size={20} aria-hidden="true" />Shmang
      </button>
    </>}
    {children}
  </section>;
}
