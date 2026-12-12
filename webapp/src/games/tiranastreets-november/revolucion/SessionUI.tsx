import { CityPanel, DistrictChoice } from './CityPanel';
import { cityReadings, supportsWalk } from './cityTour.mjs';
import { starStatus } from './starMist.mjs';
import { neonActive } from './neon.mjs';
import { GearBar } from './GearBar';
import { useState, type ReactNode } from 'react';
import { ArrowRight, ArrowUp, Camera, Flag, Hand, Sparkles, Users, Notebook, SlidersHorizontal, X } from 'lucide-react';
import { eventNames } from './director.mjs';
import { crowdSizes, modes, preset, type SessionConfig } from './session.mjs';
import { officerCount } from './crowdSim.mjs';
import { SessionLook } from './SessionLook';
import type { SessionCamera } from './sessionCamera.mjs';
import type { begin } from './campaign.mjs';
import './session.css';

type March = ReturnType<typeof begin>;
export type EventKey = keyof typeof eventNames;
const icons = { story: Notebook, free: Flag, sandbox: SlidersHorizontal };
const copy = {
  free: ['Find your voice', 'Walk between seven gatherings in Tirana. Lead two calls, or lead one and complete a pass or tag. Open the district menu to leave on foot.'],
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
  const officers = officerCount(config.count, config.district);
  return <>
    <div className="rv-kicker rv-roster" aria-live="polite">
      <Users size={15} aria-hidden="true" /> Turi · {config.count - officers} Protestues · {officers} Policë · {config.hour}
    </div>
    <h2>{copy[mode][0]}</h2>
    <p>{copy[mode][1]}</p>
    {mode === 'sandbox' ? <div className="rv-setup">
      <label>Crowd size<select value={config.count} onChange={e => update({count: +e.target.value})}>
        {crowdSizes.map(n => <option key={n} value={n}>{n} total</option>)}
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
  const { agents, metrics } = u.crowd;
  const marchers = agents.reduce((n, agent) => agent.faction === 'marcher' ? n + 1 : n, 0);
  const dx = u.target.x - s.player.x, dz = u.target.z - s.player.z;
  return {
    contact: s.contact.risk > 0, city: cityReadings(s), stars: starStatus(s),
    equipped: { ...s.equipped }, armor: s.armor, boost: Math.ceil(s.boost),
    mode: u.mode, event: eventNames[u.director.event as EventKey], tension: Math.round(u.tension),
    marchers, officers: agents.length - marchers, contacts: metrics.contacts,
    push: metrics.touching && !u.pushTime && s.stamina >= 12, guard: u.guard, action: u.action,
    rounds: u.rounds, progress: u.progress, near: u.near, camera: u.camera.kind, heading: Math.atan2(dx,-dz) - u.camera.yaw,
    meters: Math.round(Math.hypot(dx,dz)), seconds: Math.floor(s.elapsed),
    stamina: Math.round(s.stamina), resolve: Math.round(s.resolve), dodge: u.cooldown <= 0 && s.stamina >= 18,
    ballReady: ballAvailable(s), prompt: u.item.prompt, hint: u.item.hint, score: u.item.score,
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
  const alert = v.warning ? 'Water wave' : v.message || (v.wet ? 'Wet' : '');
  return <section className="rv-hud rv-live">
    <SessionLook camera={camera} />
    <div className="rv-vignette" data-hit={v.hit} />
    <div className="rv-live-top">
      <div className="rv-live-score">
        <div><strong>{walking ? 'Tirana' : v.event}</strong><time>{Math.floor(v.seconds/60)}:{String(v.seconds%60).padStart(2,'0')}</time></div>
        {walking ? <small>{v.city!.completed.length}/7 gatherings complete</small> : <>
        <div><span>Chants · {v.rounds}</span><span>Passes · {v.score}</span></div>
        <meter min={0} max={1} value={v.progress} aria-label="Call progress" />
        <div><span>Tension {v.tension}%</span><small>{v.contacts} {v.contacts === 1 ? "contact" : "contacts"}</small></div>
        <meter min={0} max={100} value={v.tension} aria-label="Tension" />
        <small lang="sq">{v.marchers} Protestues · {v.officers} Policë</small>
        {!spectator && <GearBar equipped={v.equipped} armor={v.armor} />}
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
        {v.near ? v.push ? 'Tap Push' : 'Hold Rally' :
          <><ArrowUp size={16} style={{transform: 'rotate(' + v.heading + 'rad)'}} />{v.meters} m · Join the circle</>}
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
