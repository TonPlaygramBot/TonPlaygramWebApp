import { CityPanel, DistrictChoice } from './CityPanel';
import { cityReadings, supportsWalk } from './cityTour.mjs';
import { starStatus } from './starMist.mjs';
import { neonActive } from './neon.mjs';
import { GearBar } from './GearBar';
import { useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Camera, Flag, Hand, Shield, Sparkles, Users, Notebook, SlidersHorizontal, X } from 'lucide-react';
import { eventNames } from './director.mjs';
import { modes, preset, type SessionConfig } from './session.mjs';
import { SessionLook } from './SessionLook';
import type { SessionCamera } from './sessionCamera.mjs';
import type { begin } from './campaign.mjs';
import './session.css';

type March = ReturnType<typeof begin>;
export type EventKey = keyof typeof eventNames;
const icons = { story: Notebook, free: Flag, police: Shield, sandbox: SlidersHorizontal };
const copy = {
  free: ['Find your voice', 'Walk between seven gatherings in Tirana. Lead two calls, or lead one and complete a pass or tag. Open the district menu to leave on foot.'],
  police: ['Safe passage', 'Play as an FNSH officer. Reach the moving ring and hold Guide to calm the gathering. Escort a marcher with Guard, then regroup and lower tension below 55% in two minutes.'],
  sandbox: ['Set the scene', 'Choose a practice round or the open square. Open Kit to play. Drag Tag to aim and release Ink to pass the paint bubble.']
};
const cameras = { follow: 'Follow', first: '1P', orbit: 'Orbit', overview: 'Map', spectator: 'Spectate' };
const list = <T extends object>(o: T) => Object.keys(o) as (keyof T)[];

export function ModeTabs({ config, select }: {config: SessionConfig | null, select: (next: SessionConfig | null) => void}) {
  return <nav className="rv-modes" aria-label="Game mode">{list(modes).map(mode => {
    const Icon = icons[mode];
    return <button type="button" key={mode} aria-pressed={mode === (config?.mode ?? 'story')}
      onClick={() => select(mode === 'story' ? null : preset(mode))}>
      <Icon size={17} />{modes[mode]}
    </button>;
  })}</nav>;
}

export function Setup({ config, select, launch }: {
  config: SessionConfig, select: (next: SessionConfig) => void, launch: () => void
}) {
  const update = (patch: Partial<SessionConfig>) => select({ ...config, ...patch });
  const mode = config.mode;
  return <>
    <div className="rv-kicker"><Users size={14} /> {config.count} NPCs · {config.police ? 'FNSH' : 'Turi'} · {config.hour}</div>
    <h2>{copy[mode][0]}</h2>
    <p>{copy[mode][1]}</p>
    {mode === 'sandbox' ? <div className="rv-setup">
      <label>Crowd<select value={config.count} onChange={e => update({count: +e.target.value})}>
        {[30,60,100,200].map(n => <option key={n} value={n}>{n} NPCs</option>)}
      </select></label>
      <label>Play as<select value={config.police ? 'officer' : 'marcher'} onChange={e => update({police: e.target.value === 'officer'})}>
        <option value="marcher">Turi</option><option value="officer">FNSH officer</option>
      </select></label>
      <label>Weather<select value={config.weather} onChange={e => update({weather: e.target.value as SessionConfig['weather']})}>
        <option value="clear">Clear</option><option value="rain">Rain</option><option value="fog">Fog</option>
      </select></label>
      <label>Time<select value={config.hour} onChange={e => update({hour: e.target.value as SessionConfig['hour']})}>
        <option value="day">Day</option><option value="dusk">Dusk</option><option value="night">Night</option>
      </select></label>
      <label className="rv-practice">Kit practice<select value={config.practice ?? ''} onChange={e => update({practice: (e.target.value || undefined) as SessionConfig['practice']})}>
        <option value="">Open square</option><option value="contact">Moving partner</option>
        <option value="guard">Raised shield</option><option value="panel">Glass panel</option>
      </select></label>
      <label>Tension · {config.tension}%<input type="range" min="0" max="100" step="1" value={config.tension}
        onChange={e => update({tension: +e.target.value})}/></label>
      <label>Seed<input type="number" min="0" max="999999" inputMode="numeric" value={config.seed}
        onChange={e => update({seed: Math.max(0, Math.min(999999, Math.floor(+e.target.value)))})} /></label>
    </div> : <p className="rv-tip">Pick up the rally ball and pass it to the turquoise circle to help people regroup. Guard absorbs contact. Dodge uses stamina.</p>}
    {supportsWalk(config) && <DistrictChoice value={config.district ?? 0} onChange={district => update({district})} />}
    <button className="rv-primary" onClick={launch}>Start {modes[mode]} <ArrowRight /></button>
    <div className="rv-keyboard">Drag to look · Pinch to zoom · V for camera · E for action · F for ball</div>
  </>;
}

export function ballAvailable(s: March) {
  return !s.tour?.walking && s.session?.camera.kind !== 'spectator' && s.session?.item.phase !== 'passing' &&
    !s.duel.player.action && !s.art && !neonActive(s.neon) && s.cheer.age < 0;
}

export function sessionHUD(s: March) {
  const u = s.session;
  if (!u) return null;
  const { metrics } = u.crowd;
  const dx = u.target.x - s.player.x, dz = u.target.z - s.player.z;
  return {
    contact: s.contact.risk > 0, city: cityReadings(s), stars: starStatus(s),
    equipped: { ...s.equipped }, armor: s.armor, boost: Math.ceil(s.boost),
    mode: u.mode, police: u.police, event: eventNames[u.director.event as EventKey], tension: Math.round(u.tension),
    count: u.crowd.agents.length, contacts: metrics.contacts, push: metrics.touching && !u.pushTime && s.stamina >= 12, guard: u.guard, action: u.action,
    escort: u.escort.id >= 0, escorting: u.escort.moving, rounds: u.rounds, progress: u.progress, near: u.near, camera: u.camera.kind, heading: Math.atan2(dx,-dz) - u.camera.yaw,
    meters: Math.round(Math.hypot(dx,dz)), seconds: u.mode === 'police' ? Math.ceil(s.seconds) : Math.floor(s.elapsed),
    stamina: Math.round(s.stamina), resolve: Math.round(s.resolve), dodge: u.cooldown <= 0 && s.stamina >= 18,
    ballReady: ballAvailable(s), prompt: u.item.prompt, hint: u.item.hint, score: u.item.score, strain: Math.ceil(12-u.strain),
    hit: s.stagger > 0, wet: !!s.wet, warning: s.hazards.some(h => h.age < 0), message: s.gearNoticeTime ? s.gearNotice : s.noticeTime ? s.notice : ''
  };
}

type Readings = NonNullable<ReturnType<typeof sessionHUD>>;
function StarGuide({ status }: { status: string }) {
  const turn = '↑↗→↘↓↙←↖'.indexOf(status.slice(-1));
  return <small className="rv-star-status" aria-label={status}>
    {turn < 0 ? status : <>{status.slice(0, -1)}
      <ArrowUp size={13} aria-hidden="true" style={{ verticalAlign: 'middle', transform: 'rotate(' + turn * 45 + 'deg)' }} />
    </>}
  </small>;
}

export function LiveHUD({view:v, camera, changeCamera, queue, use, dodge, tools, children, travel}: {
  travel: (destination?:number) => void, view: Readings, camera: SessionCamera, changeCamera: () => void, queue: (event: EventKey) => void,
  use: () => void, dodge: () => void, tools: ReactNode, children: ReactNode
}) {
  const [events, show] = useState(false);
  const spectator = v.camera === 'spectator';
  const walking = v.city?.walking;
  const shift = v.mode === 'police';
  const task = shift ? v.rounds >= 3 ? 'Calm below 55%' : v.escort ? 'Escort · 2/3' : v.rounds === 2 ? 'Regroup · 3/3' : 'Guide · 1/3'
    : (v.police ? 'Calls' : 'Chants') + ' · ' + v.rounds + '    /    Passes · ' + v.score;
  const alert = shift && v.strain < 12 ? 'Dispersal in ' + v.strain + 's' :
    v.warning ? 'Water wave' : v.message || (v.wet ? 'Wet' : '');
  return <section className="rv-hud rv-live" data-role={v.police ? 'police' : 'marcher'}>
    <SessionLook camera={camera} />
    <div className="rv-vignette" data-hit={v.hit} />
    <div className="rv-live-top">
      <div className="rv-live-score">
        <div><strong>{walking ? 'Tirana' : v.event}</strong><time>{Math.floor(v.seconds/60)}:{String(v.seconds%60).padStart(2,'0')}</time></div>
        {walking ? <small>{v.city!.completed.length}/7 gatherings complete</small> : <>
        <div><span>{task}</span></div>
        <meter min={0} max={1} value={v.progress} aria-label="Call progress" />
        <div><span>Tension</span><b>{v.tension}%</b></div>
        <meter min={0} max={100} value={v.tension} aria-label="Tension" />
        <small>{v.count} NPCs · {v.contacts} {v.contacts === 1 ? "contact" : "contacts"}</small>
        {!v.police && !spectator && <GearBar equipped={v.equipped} armor={v.armor} />}
        {v.stars && !spectator && <StarGuide status={v.stars} />}
        </>}
      </div>
      <div className="rv-live-tools">
        {tools}
        <button className="rv-back" onClick={changeCamera} aria-label={'Camera · ' + cameras[v.camera]}><Camera size={16}/>{cameras[v.camera]}</button>
        {!walking && v.mode === 'sandbox' && <button className="rv-back" aria-expanded={events} onClick={() => show(!events)}>
          {events ? <X size={16}/> : <Sparkles size={16}/>}Events
        </button>}
        {!v.contact && !spectator && !events && v.city && <CityPanel view={v.city} choose={travel} enter={() => travel()} leave={() => travel(-1)} />}
      </div>
    </div>
    {events && <div className="rv-direct" role="group" aria-label="Trigger event">
      {list(eventNames).map(key => <button key={key} onClick={() => {queue(key);show(false)}}>{eventNames[key]}</button>)}
    </div>}
    {!walking && !v.contact && alert && <div className="rv-live-alert" role="status">{alert}</div>}
    {walking ? null : spectator ? <div className="rv-live-hint">Spectator · Move to explore</div> : <>
      <div className="rv-live-hint" data-ready={v.near}>
        {v.near ? v.escort ? v.escorting ? 'Stay with the marcher' : 'Hold Guard' : v.police ? 'Hold Guide' : v.push ? 'Tap Push' : 'Hold Rally' :
          <><ArrowUp size={16} style={{transform: 'rotate(' + v.heading + 'rad)'}} />{v.meters} m · {v.escort ? 'Reach the marcher' : 'Join the circle'}</>}
      </div>
      <div className="rv-live-vitals">
        <span>Resolve {v.resolve}</span><i><b style={{width:v.resolve+'%'}} /></i>
        <span>{v.boost ? 'Sprint +' + v.boost + 's' : 'Stamina ' + v.stamina}</span><i><b style={{width:v.stamina+'%'}} /></i>
      </div>
      <div className="rv-live-items">
        {v.prompt && <button disabled={!v.ballReady} onClick={use} aria-keyshortcuts="F"><Hand size={17} />{v.prompt}</button>}
        <small>{v.hint}</small>
      </div>
      <button className="rv-dodge" onClick={dodge} disabled={!v.dodge} aria-keyshortcuts="Q">Dodge</button>
    </>}
    {children}
  </section>;
}
