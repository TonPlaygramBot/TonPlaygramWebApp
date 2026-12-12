import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowUp, Check, ChevronRight, Clock3, Droplet, Eye, Flag, Footprints, Heart,
  Shield, Lock, MapPin, Megaphone, Pause, Play, RotateCcw, Truck, Volume2, VolumeX, Zap
} from 'lucide-react';
import { ArcadeBar, arcadeHUD } from './ArcadeBar';
import { aimArcade, commandArcade, cancelArcade } from './arcade.mjs';
import { MovementStick } from '../MovementStick';
import { captureCityPointer } from '../captureCityPointer';
import { walkOut } from './cityTour.mjs';
import { begin, joinTour, chapters, distance, effects, goal, prints, pushProgress, readProgress, saveProgress, step } from './campaign.mjs';
import { beatEnd, beatStart, winningGround } from './clash.mjs';
import { pushSegments } from './waterCycle.mjs';
import { arrestTime, warningTime } from './contact.mjs';
import { supportUnits, unitSizes } from './formation.mjs';
import { createStreet } from './scene';
import { MarchAudio } from './sound';
import { ArtBar, artKeys, quickItems, type BindDisplay } from './ArtBar';
import { displayKind, look } from './firstPerson.mjs';
import { ViewControls } from './ViewControls';
import { civicRoute, civicTask, civicStops } from './civicMission.mjs';
import { NeonBar } from './NeonBar';
import { canPlayNeon, neonActive, neonBonus, type NeonAction } from './neon.mjs';
import { OriginalGear } from './OriginalGear';
import { GearBar } from './GearBar';
import { cheerStatus, cheerBeats, cheerBonus } from './cheer.mjs';
import { artDuration, artKinds, type ArtKind } from './artActions.mjs';
import './revolucion.css';
import { fixedClock } from './fixedClock.mjs';
import { nextCamera, cameraInput, turnCamera } from './sessionCamera.mjs';
import { modes, type SessionConfig } from './session.mjs';
import { ModeTabs, Setup, LiveHUD, sessionHUD, ballAvailable, type EventKey } from './SessionUI';
import './originalGear.css';

type Phase = 'loading' | 'briefing' | 'preview' | 'playing' | 'paused' | 'result' | 'error';
type March = ReturnType<typeof begin>;
type Tap = ArtKind | NeonAction | 'cheer';
const hotkeys = new Map<number, Tap>(artKinds.map(kind => [artKeys[kind], kind]));
hotkeys.set(6, 'laser').set(7, 'paintball');
const truckNames = { white: 'White', black: 'Black', pair: 'Both', leak: 'Leak', patrol: 'Patrol' };
const tankLabels: Record<TankReading['state'], string> = {
  parked: 'Ready', flow: 'Flow', leaving: 'Away', refill: 'Refill', returning: 'Return', draining: 'Leak', offline: 'Offline'
};
const storage = () => {
  try { return window.localStorage; } catch { return undefined; }
};
const number = (n: number) => String(n).padStart(2, '0');
const clock = (n: number) => Math.floor(n / 60) + ':' + number(n % 60);
const movementKeys = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp',
  'ArrowDown', 'ShiftLeft', 'ShiftRight', 'KeyE', 'Space', 'KeyI', 'KeyJ', 'KeyK', 'KeyL']);

type TankReading = Pick<March['trucks'][number], 'model' | 'state' | 'water'>;
const tankReadings = (trucks: March['trucks']) => trucks.filter(t => !t.reserveUnit).map(({model, state, water}) => ({model, state, water}));

function TankLevels({trucks, preview}: {trucks: TankReading[], preview?: keyof typeof truckNames}) {
  return <div className="rv-water-levels">
    {trucks.map(({model, state, water}) => {
      if (preview && preview !== 'pair' && preview !== 'leak' && preview !== model) return null;
      const level = Math.round(water * 100);
      return <div key={model} role="meter" data-state={state} aria-valuenow={level}
        aria-valuemin={0} aria-valuemax={100} aria-label={model + ' truck water · ' + tankLabels[state]}>
        <Truck size={16} fill={model === 'white' ? '#f6fbff' : '#080b12'} aria-hidden="true" />
        <span>{tankLabels[state]}{preview && ' ' + level + '%'}<i><b style={{width: level + '%'}} /></i></span>
      </div>;
    })}
  </div>;
}

function ClashMeter({ clash }: { clash: March['clash'] }) {
  const share = Math.round(clash.ground * 100);
  const cue = clash.broken > 0 ? 'Regroup' : clash.call > 0 ? 'In sync'
    : clash.window ? 'Tap now' : clash.counter > 0 ? 'FNSH push' : 'Tap on beat';
  return <div className="rv-clash" data-window={clash.window} data-call={clash.call > 0}>
    <div className="rv-sides">
      <span>Crowd</span>
      <b>{clash.combo > 0 ? '×' + clash.combo : share + '%'}</b>
      <span>FNSH</span>
    </div>
    <div className="rv-ground" role="meter" aria-label="Ground held by the crowd"
      aria-valuenow={share} aria-valuemin={0} aria-valuemax={100}>
      <i style={{ width: share + '%' }} />
      <b style={{ left: winningGround * 100 + '%' }} />
    </div>
    <div className="rv-beat">
      <span>{cue}</span>
      <i aria-hidden="true">
        <em style={{ left: beatStart * 100 + '%', width: (beatEnd - beatStart) * 100 + '%' }} />
        <b style={{ left: clash.phase * 100 + '%' }} />
      </i>
    </div>
  </div>;
}

function ContactWarning({ contact }: { contact: ReturnType<typeof hud>['contact'] }) {
  const personal = contact.risk > 0;
  const risk = personal ? contact.risk : contact.marcherRisk;
  if (risk <= 0 && contact.distress <= 0) return null;
  const urgent = risk >= warningTime / arrestTime;
  const phase = personal ? contact.phase : contact.marcherPhase;
  const label = (personal ? contact.nearby : 'Marcher') +
    (phase === 'hold' ? ' · Hold' : phase === 'reach' ? ' · Reaching' : ' · Warning');
  return <div className="rv-contact" data-urgent={urgent}>
    {risk > 0 && <>
      <strong>{label} · Step back</strong>
      <div className="rv-arrest-risk" role="meter" aria-live="off"
        aria-label={personal ? 'Turi arrest risk' : 'Marcher arrest risk'}
        aria-valuenow={Math.round(risk * 100)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: risk * 100 + '%' }} />
      </div>
    </>}
    {contact.distress > 0 && <small><Eye size={14} aria-hidden="true" /> Eyes stinging</small>}
  </div>;
}

function hud(s: March) {
  const { target, label, near, stop } = goal(s);
  const { risk, marcherRisk, distress, detained, officers, support, officer, attending, surrender, surrenderTime } = s.contact;
  const units = supportUnits.filter(({unit}) => support.some(person => person.visible && person.unit === unit));
  const closest = support[(risk > 0 ? officer : attending) - officers.length];
  const activeUnit = s.tour?.walking ? s.tour.traffic.crew.find(a => a.id === s.contact.ownerId)?.unit :
    s.session ? s.session.crowd.agents[s.contact.ownerId]?.unit : closest?.unit;
  const nearby = supportUnits.find(({unit}) => unit === activeUnit)?.name ?? 'FNSH';
  const task = s.civic ? civicTask(s) : null;
  const warning = s.hazards.find(h => h.age < 0);
  return {
    live: sessionHUD(s),
    arcade: !s.tour?.walking && !s.civic && !s.art && !neonActive(s.neon) && s.cheer.age < 0 &&
      s.session?.item.phase !== 'passing' && s.session?.camera.kind !== 'spectator' &&
      s.session?.camera.kind !== 'overview' ? arcadeHUD(s) : null,
    camera: { enabled: s.view.enabled, held: s.view.held, active: !!displayKind(s), surface: s.view.surface },
    art: s.art?.kind, remaining: s.art ? 1 - s.art.age / artDuration(s.art.kind) : 0,
    neon: { ...s.neon }, laserReady: canPlayNeon(s, 'laser'), paintReady: canPlayNeon(s, 'paintball'),
    task, label: task ? (near ? task.label : 'Reach ' + task.place) : label, near, meters: Math.round(distance(s.player, target)),
    bearing: Math.atan2(target.x - s.player.x, s.player.z - target.z),
    action: stop.action, response: s.response, index: s.index,
    time: Math.ceil(s.seconds), resolve: s.resolve, stamina: s.stamina, boost: s.boost,
    equipped: { ...s.equipped }, armor: s.armor, gearNotice: s.gearNotice,
    trucks: tankReadings(s.trucks), wet: s.wet > 0, clash: { ...s.clash },
    push: pushProgress(s),
    contact: { resistance: s.contact.resistance, respite: s.contact.respite, phase: s.contact.phase, marcherPhase: s.contact.marcherPhase, risk, marcherRisk, distress, detained, nearby, units, surrender, surrenderTime },
    cheer: cheerStatus(s), beat: cheerBeats.filter(at => s.cheer.age >= at).length,
    message: s.noticeTime > 0 ? s.notice : '', warning: warning ? effects[warning.type].label : '',
    hit: s.stagger > 0 && !distress, haze: s.blur > 0, outcome: s.outcome
  };
}

function HoldButton({ sprint, guard, touch, label, active }: {
  sprint?: boolean; guard?: boolean; touch: (down: boolean) => void; label: string; active?: boolean;
}) {
  const pointer = useRef<number | null>(null);
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId === pointer.current) {
      pointer.current = null;
      touch(false);
    }
  };
  return <button className={sprint ? 'rv-sprint' : guard ? 'rv-guard' : 'rv-action'} data-ready={active}
    onPointerDown={e => {
      if (pointer.current !== null || e.button !== 0) return;
      e.preventDefault();
      if (captureCityPointer(e.currentTarget, e.pointerId, () => touch(false))) {
        pointer.current = e.pointerId;
        touch(true);
      }
    }} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    {sprint ? <Footprints size={20} /> : guard ? <Shield size={18} /> : <Megaphone size={24} />}
    <span>{label}</span><kbd>{sprint ? 'Shift' : guard ? 'R' : 'E'}</kbd>
  </button>;
}

function ResistanceButton({ input, progress }: { input: { tap: boolean, held: boolean }, progress: number }) {
  const owner = useRef<number | null>(null);
  useEffect(() => () => { input.held = input.tap = false; }, [input]);
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.pointerId !== owner.current) return;
    owner.current = null;
    input.held = false;
    if (event.type !== 'pointerup') input.tap = false;
  };
  return <button type="button" className="rv-resist" aria-label="Rezisto" aria-keyshortcuts="H"
    onPointerDown={e => {
      if (owner.current !== null || e.button !== 0) return;
      e.preventDefault();
      if (!captureCityPointer(e.currentTarget, e.pointerId, () => { input.held = false; })) return;
      owner.current = e.pointerId;
      input.tap = input.held = true;
    }}
    onPointerCancel={release} onLostPointerCapture={release} onPointerUp={release}
    onClick={e => { if (!e.detail) input.tap = true; }}>
    Rezisto <kbd>H</kbd>
    <span aria-hidden="true"><i style={{ transform: 'scaleX(' + progress + ')' }} /></span>
  </button>;
}

export default function Revolucion({ onExit }: { onExit: () => void }) {
  const [progress, setProgress] = useState(() => readProgress(storage()));
  const [stage, setStage] = useState(() => Math.min(progress.completed, chapters.length - 1));
  const [bonus, setBonus] = useState(false);
  const [setup, setSetup] = useState<SessionConfig | null>(null);
  const [run, setRun] = useState<SessionConfig | null>(null);
  const controls = useRef<{guard?: boolean, dodge?: boolean, use?: boolean, stamp?: boolean, event?: EventKey}>({});
  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<Phase>('loading');
  const [preview, setPreview] = useState<1 | 2 | 3 | keyof typeof truckNames>(1);
  const previewRows = phase === 'preview' && typeof preview === 'number' ? preview : undefined;
  const previewTruck = phase === 'preview' && typeof preview === 'string' ? preview : undefined;
  const [demo, setDemo] = useState<TankReading[]>([]);
  const [loading, setLoading] = useState('Loading Turi and the Tirana map');
  const [reload, setReload] = useState(0);
  const [muted, setMuted] = useState(false);
  const [saved, setSaved] = useState(true);
  const [motion,setMotion] = useState({ bob:false, shake:false });
  const audio = useMemo(() => new MarchAudio(), []);
  const host = useRef<HTMLDivElement>(null);
  const touch = useRef({ x: 0, y: 0, action: false, sprint: false });
  const keys = useRef(new Set<string>());
  // Buffer a short press even when both edges fall between rendered frames.
  const actionTap = useRef(false);
  const resistance = useRef({ tap: false, held: false });
  const request = useRef<Tap>();
  const firstPerson = useRef(true);
  const press = useRef<{id: number; x: number; y: number} | string>();
  const march = useMemo(() => {
    const s = begin(stage, bonus, run);
    s.view.enabled = firstPerson.current;
    return s;
  }, [stage, attempt, bonus, run]);
  const tick = useMemo(() => fixedClock(), [march]);
  const [view, setView] = useState(() => hud(march));
  const { chapter } = march;
  const playing = phase === 'playing', won = view.outcome === 'win';
  const final = stage === chapters.length - 1;
  const scene = useRef<Awaited<ReturnType<typeof createStreet>>>();

  useEffect(() => {
    march.duel.bob = motion.bob;
    march.duel.shake = motion.shake;
  }, [motion, march]);
  useEffect(() => () => audio.dispose(), [audio]);
  useEffect(() => {
    if (bonus && !view.task?.listen) touch.current.action = false;
  }, [bonus, view.task?.listen]);
  useEffect(() => { setView(hud(march)); }, [march]);
  useEffect(() => {
    const element = host.current!;
    const controller = new AbortController();
    const { signal } = controller;
    const failed = () => {
      if (signal.aborted) return;
      controller.abort();
      audio.enable(false);
      setPhase('error');
    };
    element.addEventListener('webglcontextlost', failed, true);
    const frame = requestAnimationFrame(async () => {
      try {
        const street = await createStreet(element, signal, message => {
          if (!signal.aborted) setLoading(message === 'City ready' ? 'Gathering the march' : message);
        });
        if (signal.aborted) return street.dispose();
        scene.current = street;
        setPhase('briefing');
      } catch (error) {
        if (signal.aborted) return;
        console.error('Revolucion scene failed to load', error);
        failed();
      }
    });
    return () => {
      cancelAnimationFrame(frame);
      element.removeEventListener('webglcontextlost', failed, true);
      controller.abort();
      scene.current?.dispose();
      scene.current = undefined;
    };
  }, [reload, audio]);

  function launch() {
    setBonus(false);
    setRun(setup);
    setAttempt(n => n + 1);
    start();
  }

  function start() {
    audio.enable(!muted);
    setPhase('playing');
  }

  function pause() {
    resistance.current.tap = resistance.current.held = false;
    cancelArcade(march);
    audio.enable(false);
    request.current = undefined;
    releaseDisplay();
    actionTap.current = false;
    setView(hud(march));
    setPhase('paused');
  }

  function openChapter(index: number, extra = false) {
    audio.enable(false);
    setRun(null);
    setStage(index);
    setBonus(extra);
    setAttempt(n => n + 1);
    setPhase('briefing');
  }
  const returnToStory = () => openChapter(Math.min(progress.completed, chapters.length - 1));

  useEffect(() => {
    const street = scene.current;
    if (!street || phase === 'error' || phase === 'loading') return;
    let ticket = 0, previous = performance.now(), updated = 0;
    const draw = (now: number) => {
      const dt = Math.max(0, Math.min((now - previous) / 1000, .15));
      previous = now;
      if (playing) {
        const held = (code: string) => keys.current.has(code);
        const pad = touch.current;
        const tap = request.current;
        if (displayKind(march) || tap) {
          look(march.view, (Number(held('KeyL')) - Number(held('KeyJ'))) * dt * 1.6,
            (Number(held('KeyI')) - Number(held('KeyK'))) * dt);
        }
        const holding = pad.action || held('KeyE') || held('Space');
        const input = {
          x: pad.x + Number(held('KeyD') || held('ArrowRight')) - Number(held('KeyA') || held('ArrowLeft')),
          y: pad.y + Number(held('KeyW') || held('ArrowUp')) - Number(held('KeyS') || held('ArrowDown')),
          resistTap: resistance.current.tap, resistHeld: resistance.current.held || held('KeyH'),
          action: holding || actionTap.current, actionTap: actionTap.current,
          sprint: pad.sprint || held('ShiftLeft') || held('ShiftRight'),
          art: tap === 'cheer' || tap === 'laser' || tap === 'paintball' ? undefined : tap,
          neon: tap === 'laser' || tap === 'paintball' ? tap : undefined,
          cheer: tap === 'cheer'
        };
        const padActions = controls.current;
        const liveInput = (march.session || march.duel.player.selected) ? {
          ...input, ...padActions,
          guard: padActions.guard || held('KeyR'),
          lookX: Number(held('KeyL')) - Number(held('KeyJ')),
          lookY: Number(held('KeyI')) - Number(held('KeyK')),
          zoom: Number(held('Equal')) - Number(held('Minus'))
        } : undefined;
        if (!liveInput && march.view.enabled && displayKind(march)) {
          Object.assign(input, cameraInput(march.view, input.x, input.y));
        }
        tick(dt, (slice: number) => {
          step(march, liveInput ?? input, slice);
          if (liveInput) {
            liveInput.dodge = padActions.dodge = liveInput.use = padActions.use = false;
            liveInput.event = padActions.event = undefined;
            liveInput.stamp = padActions.stamp = false;
            liveInput.art = liveInput.neon = undefined;
            liveInput.cheer = false;
            liveInput.action = holding;
            liveInput.actionTap = liveInput.resistTap = false;
          }
          // Only the first simulation step consumes a tap or key press.
          input.art = input.neon = request.current = undefined;
          input.cheer = false;
          input.resistTap = resistance.current.tap = false;
          input.actionTap = actionTap.current = false;
          input.action = holding;
        });
        audio.arcade?.(march);
        audio.tick(march.elapsed, march.session ? march.session.tension / 100 : Math.min(1, stage / 6 + march.index * .13 + (100 - march.resolve) / 250), march.clash.active);
        for (const event of march.events) audio.cue(event, event === 'stone' ? march.view.surface : undefined);
        march.events.length = 0;
        if (now - updated > (march.session ? 85 : march.clash.active ? 25 : 55) || march.outcome) {
          updated = now;
          setView(hud(march));
        }
        if (march.outcome) {
          if (march.outcome === 'win' && !march.civic && !march.session) {
            const next = { completed: Math.max(progress.completed, stage + 1), prints: progress.prints | march.prints };
            setProgress(next);
            setSaved(saveProgress(storage(), next));
          }
          setPhase('result');
        }
      }
      try {
        const frameTime = phase === 'paused' || phase === 'result' ? 0 : dt;
        const tanks = street.draw(march, frameTime, phase === 'briefing', previewRows, previewTruck);
        if (tanks && now - updated > 90) {
          updated = now;
          setDemo(tankReadings(tanks));
        }
      } catch (error) {
        console.error('Revolucion could not draw the city', error);
        audio.enable(false);
        setPhase('error');
        return;
      }
      if ((playing && !march.outcome) || phase === 'briefing' || phase === 'preview') ticket = requestAnimationFrame(draw);
    };
    ticket = requestAnimationFrame(draw);
    const resize = () => { if (phase === 'paused' || phase === 'result') street.draw(march, 0, false); };
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(ticket);
      window.removeEventListener('resize', resize);
    };
  }, [audio, march, phase, playing, previewRows, previewTruck, progress, stage, tick]);

  useEffect(() => {
    if (phase !== 'preview') return;
    const back = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPhase('briefing');
    };
    window.addEventListener('keydown', back);
    return () => window.removeEventListener('keydown', back);
  }, [phase]);

  function usesEyeView() {
    return march.session ? march.session.camera.kind === 'first' : march.view.enabled;
  }

  // A classic action and a kit action share the hands. Change equipment
  // at the beginning of the same fixed tick, preserving the original tap.
  function switchHands() {
    const { duel, session } = march;
    if (duel.player.action || session?.item.phase === 'passing' ||
        session?.camera.kind === 'spectator' || session?.camera.kind === 'overview') return false;
    if (duel.player.selected || duel.commands.some(c => c.type === 'select')) {
      commandArcade(march, { type: 'select', kind: null });
    }
    return true;
  }

  function useBall() {
    if (request.current || !ballAvailable(march)) return;
    if (march.session?.camera.kind === 'overview' || switchHands()) controls.current.use = true;
  }

  function choose(kind: Tap) {
    if (march.tour?.walking || request.current || march.art || march.cheer.age >= 0) return;
    if (march.civic && kind !== 'egg' && kind !== 'tomato' && kind !== 'flour') return;
    if (kind === 'paintball') {
      if (!canPlayNeon(march,kind) || march.duel.player.action || march.session?.item.phase === 'passing' ||
          march.session?.camera.kind === 'overview' || march.session?.camera.kind === 'spectator') return;
      commandArcade(march, {type:'select',kind:'ink'});
      return true;
    }
    if (kind === 'laser') {
      if (!canPlayNeon(march, kind)) return;
    } else if (neonActive(march.neon) || (kind === 'cheer' && cheerStatus(march) !== 'ready')) return;
    if (!switchHands()) return;
    request.current = kind;
    return true;
  }

  function releaseDisplay() {
    march.view.held = undefined;
    press.current = undefined;
  }

  function travel(destination?: number) {
    const changed = destination == null ? joinTour(march) : walkOut(march, destination);
    if (!changed) return;
    releaseDisplay();
    request.current = undefined;
    actionTap.current = touch.current.action = false;
    controls.current = {};
    keys.current.clear();
    setView(hud(march));
  }

  function toggleView() {
    cancelArcade(march);
    releaseDisplay();
    if (march.session) {
      touch.current.action = false;
      actionTap.current = false;
      controls.current = {};
      const camera = march.session.camera;
      const pitch = camera.pitch;
      let kind = nextCamera(camera);
      if (march.tour?.walking && kind === 'spectator') kind = nextCamera(camera);
      if (march.duel.player.selected && kind !== 'overview' && kind !== 'spectator')
        camera.pitch = kind === 'follow' ? -.045 : pitch;
      setView(hud(march));
      return;
    }
    march.view.enabled = firstPerson.current = !march.view.enabled;
    march.view.yaw = march.view.pitch = 0;
    setView(hud(march));
  }

  function drag(dx: number, dy: number) {
    const scale = 2.5 / Math.max(320, Math.min(window.innerWidth, window.innerHeight));
    if (march.session) turnCamera(march.session.camera, dx*scale, -dy*scale*.7);
    else if (march.duel.player.selected) aimArcade(march, dx*scale, -dy*scale*.7);
    else look(march.view, dx * scale, -dy * scale * .7);
  }

  const bind: BindDisplay = kind => {
    const finish = (e: PointerEvent<HTMLButtonElement>) => {
      const p = press.current;
      if (typeof p === 'object' && p.id === e.pointerId) releaseDisplay();
    };
    return {
      onPointerDown(e) {
        if (e.button !== 0 || !usesEyeView() || press.current || !choose(kind)) return;
        if (captureCityPointer(e.currentTarget, e.pointerId, releaseDisplay)) {
          press.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
          march.view.held = kind;
        }
      },
      onPointerMove(e) {
        const p = press.current;
        if (typeof p !== 'object' || p.id !== e.pointerId) return;
        drag(e.clientX - p.x, e.clientY - p.y);
        p.x = e.clientX;
        p.y = e.clientY;
      },
      onPointerUp: finish, onPointerCancel: finish, onLostPointerCapture: finish,
      onContextMenu: e => e.preventDefault(),
      // A keyboard or assistive-technology click has no pointer press.
      onClick: e => { if (!usesEyeView() || !e.detail) choose(kind); }
    };
  };

  useEffect(() => {
    if (!playing) return;
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.rv-city-sheet')) return;
      if (e.code === 'Escape' || e.code === 'KeyP') return pause();
      if (march.tour?.walking && e.code === 'KeyF' && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) controls.current.stamp = true;
        return;
      }
      if (march.tour?.walking && e.code !== 'KeyH' && !movementKeys.has(e.code) &&
          !['KeyJ','KeyL','KeyI','KeyK','Minus','Equal','KeyV'].includes(e.code)) return;
      if (march.contact.surrenderTime > 0) return;
      if (e.code === 'KeyH' && march.contact.risk && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) {
          resistance.current.tap = true;
          keys.current.add(e.code);
        }
        return;
      }
      if (e.code === 'Enter' && e.target instanceof Element && e.target.closest('.rv-kit-sheet,.rv-kit-toggle')) return;
      if (!march.civic && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const index = ['KeyZ','KeyX','KeyC','KeyG','KeyY','KeyN','KeyT'].indexOf(e.code);
        if (index !== -1) {
          e.preventDefault();
          if (!e.repeat && !request.current && !controls.current.use) commandArcade(march,{type:'select',kind: (['pad','chalk','ink','bloom','nova','flare',null] as const)[index]});
          return;
        }
        if (march.duel.player.selected && ['Enter','KeyQ','KeyR'].includes(e.code)) {
          e.preventDefault();
          if (!e.repeat) commandArcade(march,{type:e.code === 'Enter' ? 'down' : e.code === 'KeyR' ? 'guardOn' : 'dodge'});
          return;
        }
      }
      if (march.session) {
        if (e.altKey || e.ctrlKey || e.metaKey) return;
        if (['KeyQ','KeyF','KeyV','KeyR','Minus','Equal'].includes(e.code)) {
          e.preventDefault();
          if (e.repeat) return;
          if (e.code === 'KeyV') return toggleView();
          if (e.code === 'KeyF') useBall();
          else if (e.code === 'KeyQ') controls.current.dodge = true;
          else keys.current.add(e.code);
          return;
        }
      }
      const digit = /^(?:Digit|Numpad)([1-8])$/.exec(e.code);
      if ((digit || e.code === 'KeyB' || e.code === 'KeyV') && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (e.repeat) return;
        if (e.code === 'KeyV') return toggleView();
        const kind = digit ? hotkeys.get(Number(digit[1]))! : 'cheer';
        if (!march.civic && !e.shiftKey && (kind === 'stone' || kind === 'flame' || kind === 'fireworks')) {
          if (!request.current && !controls.current.use && !march.duel.player.action)
            commandArcade(march,{type:'select',kind:quickItems[kind]});
          return;
        }
        if (choose(kind) && usesEyeView() && kind !== 'laser' && kind !== 'paintball' && kind !== 'cheer') {
          press.current = e.code;
          march.view.held = kind;
        }
        return;
      }
      if (!movementKeys.has(e.code)) return;
      e.preventDefault();
      if (!e.repeat && (e.code === 'KeyE' || e.code === 'Space') && !touch.current.action
        && !keys.current.has('KeyE') && !keys.current.has('Space')) actionTap.current = true;
      keys.current.add(e.code);
    };
    const up = (e: KeyboardEvent) => {
      keys.current.delete(e.code);
      if (march.duel.player.selected && (e.code === 'Enter' || e.code === 'KeyR'))
        commandArcade(march,{type:e.code === 'Enter' ? 'up' : 'guardOff'});
      if (press.current === e.code) releaseDisplay();
    };
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', pause);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', pause);
      document.removeEventListener('visibilitychange', hidden);
      keys.current.clear();
      resistance.current.tap = resistance.current.held = false;
      controls.current = {};
      releaseDisplay();
      request.current = undefined;
      actionTap.current = false;
      touch.current = { x: 0, y: 0, action: false, sprint: false };
    };
  }, [playing, march]);

  const soundButton = <button className="rv-icon" aria-label={muted ? 'Enable sound' : 'Mute sound'}
    onClick={() => { audio.enable(playing && muted); setMuted(!muted); }}>
    {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
  </button>;
  const lobby = <button className="rv-back" onClick={onExit} aria-label="Tirana 27 lobby">
    <ArrowLeft size={17} /><span>Tirana 27 lobby</span>
  </button>;
  const contest = !bonus && view.clash.active;
  const surrender = !bonus && view.contact.surrenderTime > 0;
  const push = Math.floor(view.push * 100);
  const filledSegments = view.task ? view.index + view.task.percent / 100 : view.push * chapter.stops.length;
  const pauseButton = <button className="rv-icon" onClick={pause} aria-label="Pause"><Pause size={21} fill="currentColor" /></button>;
  const prompt = view.response ? 'Release for the reply' : (contest && view.clash.window ? 'Tap ' : 'Hold ') + view.action;
  const livePlayer = view.live && view.live.camera !== 'spectator' && (view.live.city?.walking || view.live.camera !== 'overview');
  const liveTuri = livePlayer && !view.live?.city?.walking;
  const cheerLabel = view.cheer === 'spent' ? 'Next objective' : view.cheer === 'busy' ? 'Wait' : '+' + cheerBonus + (view.live ? 's sprint' : 's');
  const kit = !!view.arcade?.selected;
  const handsBusy = !!view.arcade?.action || march.session?.item.phase === 'passing';
  const classicActions = <div className={kit || view.live ? 'rv-quick' : 'rv-classic'}>
      {!bonus && <NeonBar neon={view.neon} index={view.live?.rounds ?? view.index} laserReady={!handsBusy && view.laserReady} paintReady={!handsBusy && view.paintReady}
        choose={choose} />}
      <fieldset className="rv-art-lock"
        disabled={handsBusy || view.cheer === 'playing' || neonActive(view.neon)}>
        <ArtBar current={view.art} remaining={view.remaining} bind={bind} held={view.camera.held}
          selected={view.arcade?.selected} equip={bonus || !view.arcade ? undefined : kind => {
            if (!request.current && !controls.current.use && !march.duel.player.action)
              commandArcade(march,{type:'select',kind});
          }}
          choices={view.task ? view.near && !view.task.listen && !view.art ? view.task.choices : [] : undefined} />
      </fieldset>
      {view.cheer !== 'missing' && <button className="rv-cheer" data-status={view.cheer}
        aria-label={view.cheer === 'playing' ? 'Cheering · beat ' + view.beat + ' of 4' : 'Cheer · ' + cheerLabel}
        aria-keyshortcuts="B" disabled={handsBusy || view.cheer !== 'ready'} onClick={() => choose('cheer')}>
        <img src="/assets/tirana-streets/revolucion/cheer-bat.png" alt="" draggable={false} />
        <kbd>B</kbd>
        <span>Cheer{view.cheer === 'playing'
          ? <b>{cheerBeats.map((at, i) => <i key={at} data-lit={i < view.beat} />)}</b>
          : <small>{cheerLabel}</small>}</span>
      </button>}

  </div>;
  const kitHelp = <div className="rv-kit-help">
    <p lang="sq">3, 4 dhe 5 zgjedhin Gurin, Flakën dhe Fishekzjarrët. Për shfaqjet artistike hap Kit ose përdor Shift me të njëjtat taste. 1, 2 dhe 8 zgjedhin vezët, domatet dhe miellin. 6 zgjedh Laser, 7 Paintball dhe B brohoritjen me shkopin e mbledhur.</p>
    <p lang="sq">Kit · Z për prekje, X për gurin, C për llastiqen me bojë, G për Bloom, Y për fishekzjarrët dhe N për Flakën. Tërhiq Vepro për drejtimin. Me tastierë përdor Enter për veprimin, R për mbrojtje, Q për shmangie dhe T për ta hequr pajisjen.</p>
    <p>Two foam tags rest a shield briefly. Bloom colours vehicles. Tap or hold Rezisto (H) during an arrest.</p>
    <label><input type="checkbox" checked={motion.shake} onChange={e => setMotion({...motion,shake:e.target.checked})}/> Contact shake</label>
    <label><input type="checkbox" checked={motion.bob} onChange={e => setMotion({...motion,bob:e.target.checked})}/> Head bob</label>
  </div>;
  const collection = prints.filter((_, i) => progress.prints & (1 << i));

  return <main className="rv" data-kit-active={kit} aria-label="Tirana 27 Revolucion">
    <div ref={host} className="rv-world" role="img" aria-label={previewTruck
      ? previewTruck === 'patrol' ? 'Two empty patrol cars with cracked glass' :
        previewTruck === 'leak' ? 'Water draining from two stopped trucks' :
        previewTruck === 'pair' ? 'White and black trucks with drifting white and blue spray' : truckNames[previewTruck] + ' truck with water spray'
      : previewRows ? `FNSH in ${previewRows} ${previewRows === 1 ? 'row' : 'rows'}` : 'Turi and the march in Tirana'} />
    {phase === 'loading' && <section className="rv-overlay"><div className="rv-panel">
      <div className="rv-kicker">Tirana 27</div>
      <h2>Revolucion</h2>
      <p role="status">{loading}…</p>
      {lobby}
    </div></section>}
    {phase === 'briefing' && <section className="rv-brief" data-mode={setup?.mode}>
      <div className="rv-top">
        {lobby}
        <button className="rv-back rv-preview-open" aria-label="Preview FNSH"
          onClick={() => { setPreview(1); setPhase('preview'); }}>
          <Eye size={17} /> FNSH
        </button>
        <button className="rv-back rv-truck-open" aria-label="Preview water trucks" title="Preview water trucks"
          onClick={() => { setPreview('pair'); setPhase('preview'); }}>
          <Droplet size={17} /> UJË
        </button>
        {soundButton}
      </div>
      <div className="rv-story">
        <div className="rv-kicker"><Flag size={15} fill="currentColor" /> Tirana 27 &nbsp; / &nbsp; Single player</div>
        <h1>Revolucion</h1>
        <ModeTabs config={setup} select={setSetup} />
        {setup ? <Setup config={setup} select={setSetup} launch={launch} /> : <>
        <nav className="rv-chapters" aria-label="Missions">
          {chapters.map((ch, i) => <button key={ch.title} disabled={i > progress.completed}
            aria-current={!bonus && i === stage ? 'step' : undefined} aria-label={'Mission ' + (i + 1) + ' · ' + ch.title}
            onClick={() => { if (bonus || i !== stage) openChapter(i); }}>
            {number(i + 1)}{i > progress.completed ? <Lock size={12} /> : i < progress.completed && <Check size={14} />}
          </button>)}
          <button className="rv-bonus-tab" aria-label="Bonus · Zëri i rrugës" aria-current={bonus ? 'step' : undefined}
            onClick={() => { if (!bonus) openChapter(civicRoute, true); }}>Bonus</button>
        </nav>
        <div className="rv-kicker"><MapPin size={14} /> {chapter.place}</div>
        <h2>{chapter.title}</h2>
        <p>{chapter.story}</p>
        <p className="rv-tip">{chapter.tip}{!bonus && ' Hold Push or tap on the gold beat. Win every checkpoint to make FNSH surrender.'}</p>
        <button className="rv-primary" onClick={start}>{bonus ? 'Start bonus mission' : stage < progress.completed ? 'Replay mission' : 'Start mission'} <ArrowRight /></button>
        <div className="rv-keyboard">WASD / Arrows to move · Shift to sprint · {bonus ? 'Hold E to listen · 1 Egg · 2 Tomato · 8 Flour' : 'E or Space to push · 1–5 and 8 for street art · 6 then 7 for the neon combo'}</div>
        {!saved && <p role="status">Saving is unavailable. Progress lasts for this session.</p>}
        </>}
      </div>
    </section>}
    {phase === 'preview' && <section className={previewTruck ? 'rv-preview rv-truck-preview' : 'rv-preview'}
      aria-label={previewTruck ? 'Fleet preview' : 'FNSH preview'}>
      <div className="rv-preview-heading">
        <button className="rv-preview-back" aria-label="Back to briefing" title="Back to briefing"
          onClick={() => setPhase('briefing')}><ArrowLeft size={20} /></button>
        <div>
          <div className="rv-kicker"><MapPin size={13} /> {chapter.place}</div>
          <strong>{previewTruck === 'patrol' ? 'FNSH · Operacionalja' : previewTruck === 'leak' ? 'Out of service' :
            previewTruck ? 'Water trucks' : `FNSH · ${unitSizes[stage]} officers`}</strong>
          {previewTruck && previewTruck !== 'patrol' && <TankLevels trucks={demo} preview={previewTruck} />}
        </div>
      </div>
      {previewTruck ? <div className="rv-preview-options rv-truck-tabs" role="group" aria-label="Fleet">
        {(['white', 'black', 'pair', 'leak', 'patrol'] as const).map(color => <button key={color} aria-pressed={color === previewTruck}
          onClick={() => setPreview(color)}>
          {color === 'leak' ? <Droplet size={15} /> : color === 'patrol' ? <Zap size={15} /> :
            <i aria-hidden="true" style={{ background: color === 'pair' ? 'linear-gradient(90deg, white 50%, black 50%)' : color }} />}
          {truckNames[color]}
        </button>)}
      </div> : <div className="rv-preview-options rv-preview-rows" role="group" aria-label="Preview rows">
        {([1, 2, 3] as const).map(n => <button key={n} aria-pressed={n === previewRows}
          onClick={() => setPreview(n)}>
          <i aria-hidden="true" style={{ height: n * 5 }} />{n} {n === 1 ? 'row' : 'rows'}
        </button>)}
      </div>}
    </section>}
    {playing && surrender && <section className="rv-hud rv-surrender">
      {pauseButton}
      <div className="rv-surrender-banner" role="status">
        <div className="rv-kicker"><Flag size={15} fill="currentColor" aria-hidden="true" /> {chapter.place}</div>
        <h2>FNSH surrenders</h2>
        <i aria-hidden="true" style={{ transform: 'scaleX(' + view.contact.surrender + ')' }} />
      </div>
    </section>}
    {playing && march.session && view.live && <LiveHUD view={view.live} camera={march.session.camera}
      travel={travel} stamp={() => { controls.current.stamp = true; }} changeCamera={toggleView} queue={e => controls.current.event = e}
      use={useBall} dodge={() => controls.current.dodge = true}
      tools={<>{soundButton}{pauseButton}{!view.live.city?.walking && <TankLevels trucks={view.trucks} />}</>}>
      {liveTuri && classicActions}
      {livePlayer && view.contact.distress > 0 && <div className="rv-distress" aria-hidden="true"
        style={{ opacity: view.contact.distress }} />}
      {livePlayer && <ContactWarning contact={view.contact} />}
      <div className="rv-controls">
        <MovementStick className="rv-stick" label={view.live.camera === 'spectator' ? 'Move camera' : 'Move Turi'}
          disabled={false} deadzone={.08} claim={() => true} release={() => {}}
          move={(x, y) => { touch.current.x = x; touch.current.y = y; }} />
        <HoldButton sprint label="Sprint" touch={v => touch.current.sprint = v} />
        {!view.live.city?.walking && view.live.camera !== 'spectator' && <>
          <HoldButton guard label="Guard" active={view.live.guard} touch={v => controls.current.guard = v} />
          <HoldButton label={view.live.push ? 'Push' : 'Rally'} active={view.live.near}
            touch={v => { if (v) actionTap.current = true; touch.current.action = v; }} />
        </>}
      </div>
    </LiveHUD>}
    {playing && !march.session && !surrender && <section className="rv-hud" data-civic={bonus} data-contest={contest} data-beat={contest && view.clash.window}>
      <ViewControls kit={kit} firstPerson={view.camera.enabled} active={view.camera.active} holding={!!view.camera.held}
        surface={view.art === 'stone' ? view.camera.surface : undefined} toggle={toggleView} drag={drag} />
      <div className="rv-vignette" data-hit={view.hit} data-haze={view.haze} />
      {!bonus && view.contact.distress > 0 && <div className="rv-distress" aria-hidden="true"
        style={{ opacity: view.contact.distress }} />}
      <div className="rv-dashboard">
        <div className="rv-goal">
          {view.task ? <div className="rv-kicker">{number(view.index + 1)} / {view.task.place}</div>
            : <div className="rv-push">
              <b>Push {push}%</b>
              <span><em>Checkpoint </em>{view.index + 1}/{chapter.stops.length}</span>
            </div>}
          <strong>{view.label}</strong>
          <div className="rv-steps" role={bonus ? undefined : 'progressbar'} aria-label={bonus ? undefined : 'Mission push'}
            aria-valuenow={bonus ? undefined : push}>{chapter.stops.map((s, i) => <i key={s.z}>
            <b style={{ width: Math.max(0, Math.min(1, filledSegments - i)) * 100 + '%' }} />
          </i>)}</div>
          {contest && <ClashMeter clash={view.clash} />}
          {contest && view.index < 2 && <div className="rv-fleet-progress" role="meter"
            aria-label="Progress towards taking a truck out of service" aria-valuemin={0} aria-valuemax={pushSegments}
            aria-valuenow={Math.floor((filledSegments - view.index) * pushSegments)}>
            <Truck size={13} /> Truck
            {Array.from({length:pushSegments}, (_,i) => <i key={i} data-lit={filledSegments - view.index >= (i+1)/pushSegments} />)}
          </div>}
        </div>
        <div className="rv-tools">
          <div className="rv-time" data-low={view.time <= 15}><Clock3 size={16} /> {clock(view.time)}</div>
          {soundButton}
          {pauseButton}
          {!bonus && <GearBar equipped={view.equipped} armor={view.armor} />}
          {!bonus && <TankLevels trucks={view.trucks} />}
          {!bonus && view.contact.units.length > 0 && <div className="rv-support" role="group" aria-label="Units supporting FNSH">
            {view.contact.units.map(({unit, name}) => <span key={unit} data-near={view.contact.nearby === name}>{name}</span>)}
          </div>}
        </div>
        <div className="rv-status">
          {bonus ? <div><Footprints size={15} /> Stamina <b>{Math.round(view.stamina)}</b></div> : <>
            <div data-wet={view.wet}><Heart size={15} fill="currentColor" /> Resolve
              {view.wet && <span className="rv-wet">Wet</span>} <b>{view.resolve}</b>
            </div>
            <i><b style={{ width: view.resolve + '%' }} /></i>
          </>}
          <i className="rv-stamina"><b style={{ width: view.stamina + '%' }} /></i>
          {view.boost > 0 && <div><Zap size={14} /> Sprint +{Math.ceil(view.boost)}s</div>}
        </div>
        <div className="rv-callouts" aria-live="polite">
          {!bonus && <ContactWarning contact={view.contact} />}
          {view.warning && <span className="rv-warning">{view.warning}</span>}
          {view.contact.risk || view.contact.marcherRisk ? null : view.gearNotice ?
            <span className="rv-equipped">{view.gearNotice}</span> : view.message && <span>{view.message}</span>}
        </div>
      </div>
      <div className="rv-guidance" data-ready={view.near}>
        {view.near ? view.task && !view.task.listen ? view.task.label : <><Megaphone size={17} />{prompt}<kbd>E</kbd></>
          : <><ArrowUp size={18} style={{transform: 'rotate(' + (view.bearing - (kit ? march.duel.yaw : 0)) + 'rad)'}} /> {view.meters} m</>}
      </div>
      {classicActions}
      <div className="rv-controls">
        <MovementStick className="rv-stick" label="Move Turi" disabled={false} deadzone={.08}
          claim={() => true} release={() => {}} move={(x, y) => { touch.current.x = x; touch.current.y = y; }} />
        <HoldButton sprint label="Sprint" touch={v => touch.current.sprint = v} />
        {(!view.task || view.task.listen) && <HoldButton label={view.response ? 'Release' : view.action}
          active={view.near} touch={v => {
            if (v && !keys.current.has('KeyE') && !keys.current.has('Space')) actionTap.current = true;
            touch.current.action = v;
          }} />}
      </div>
    </section>}
    {playing && !surrender && (!march.session || livePlayer) && (
      view.contact.risk > 0 ? <ResistanceButton input={resistance.current} progress={view.contact.resistance} /> :
      view.contact.respite > 0 ? <div className="rv-released" role="status">U çlirove</div> : null)}
    {playing && !surrender && view.arcade && <ArcadeBar story={!march.session} view={view.arcade}
      send={command => {
        if (command.type !== 'select' || (!request.current && !controls.current.use))
          commandArcade(march,command);
      }}>
      <OriginalGear march={march} disabled={handsBusy}
        choose={choose} />
    </ArcadeBar>}
    {(phase === 'paused' || phase === 'result') && march.session && view.live && <section className="rv-overlay">
      <div className="rv-panel rv-live-pause">
        <div className="rv-kicker">{modes[march.session.mode]} · {phase === 'paused' ? 'Paused' : view.outcome === 'arrested' ? 'Encounter ended' : 'Gathering ended'}</div>
        <h2>{phase === 'paused' ? view.live.event : view.outcome === 'arrested' ? 'Turi was arrested' : won ? 'Gathering complete' : view.outcome === 'dispersed' ? 'The crowd dispersed' : 'Time ran out'}</h2>
        <p>{view.live.rounds} calls · {view.live.score} passes · {view.live.tension}% tension</p>
        {phase === 'paused' && <>
          <p>Follow the arrow to the ring. Tap Push in contact. During an arrest, tap or hold Rezisto (H) to break free.</p>
          <p>Hold E in the ring. F picks up, equips and passes the ball to the turquoise circle. Hold R to guard or tap Q to dodge.</p>
          {view.live.city && <><p>Walk straight out of a gathering and enter the next one on foot. Districts is optional. On a marked route, follow the arrows and tap Join at the ring. Earn five points with Kit, lead two calls or combine a call with a pass or point.</p>
          <p>While walking, face the passing Lancia and tap Ngjyros (F) three times for a four-second sprint boost. Hold Rezisto (H) during an arrest. Find the builder’s glove to clear glowing stars for sprint bonuses.</p></>}
          {kitHelp}
          <GearBar equipped={view.equipped} armor={view.armor} detailed />
          <p>V cycles cameras. Drag or use I J K L to look around. Pinch or use + / − to zoom. Spectator moves the camera independently.</p>
          <button className="rv-primary" onClick={start}><Play size={18} /> Resume</button>
        </>}
        <button className={phase === 'paused' ? 'rv-back' : 'rv-primary'} onClick={launch}><RotateCcw size={16}/>Restart simulation</button>
        <button className="rv-back" onClick={() => openChapter(stage, bonus)}><ArrowLeft size={16}/>Game modes</button>
        {lobby}
      </div>
    </section>}
    {phase === 'paused' && !march.session && <section className="rv-overlay rv-paused">
      <div className="rv-panel rv-pause" data-surrender={surrender}>
        {surrender ? <div>
          <div className="rv-kicker">Paused · {chapter.place}</div>
          <h2>FNSH surrenders</h2>
          <p>The crowd won every checkpoint. Resume to finish the scene.</p>
        </div> : <>
        <div>
          <div className="rv-kicker">Paused · {chapter.place}</div>
          <h2>{view.label}</h2><p>{chapter.tip}</p>
          {!bonus && <>
            <div className="rv-kicker">Push {push}% · Checkpoint {view.index + 1}/{chapter.stops.length}</div>
            <p>Hold Push, E or Space to push FNSH back. Tap on the gold beat to gain ground faster. Get the crowd past the white line and fill each gold segment to force a surrender.</p>
            <p>Use Kit inside a circle. Tags and blocks gain ground with the nearby crowd. Chant still needs the crowd’s reply.</p>
            {kitHelp}
            <p>Shqiponjat and Operacionalja join FNSH as you advance. Step back if the arrest meter appears. Marchers can be detained too.</p>
          </>}
          <p>Hold an art icon or its number key. Drag or use I J K L to look around, then release to play. Use the camera button or V to switch between first person and the follow camera.</p>
          {!bonus && <>
          <p>Avoid red zones. Street prints grant time, resolve or sprint boosts. The red motorbike helmet combines all three headgear bonuses.</p>
          <p>Press 1–4 for pavement art or 8 for flour. Tap the fireworks icon or press 5 to light up the sky.</p>
          <p>Paintball (7) equips Ink. Drag Vepro and release to paint. Start Laser (6), choose Paintball when it lights up and land a paint splash for +{neonBonus.boost}s sprint and up to +{neonBonus.resolve} resolve once per objective.</p>
          <p>Collect the inflatable bat. Tap Cheer or press B for a four-beat chant and +{cheerBonus}s once per objective.</p></>}
        </div>
        {bonus ? <div className="rv-civic-list">{civicStops.map((stop, i) => <div key={stop.place} data-current={i === view.index}>
          {i < view.index ? <Check size={15} /> : number(i + 1)} {stop.place}
        </div>)}</div> : <GearBar equipped={view.equipped} armor={view.armor} detailed />}
        </>}
        <div className="rv-pause-actions">
          <button className="rv-primary" onClick={start}><Play size={18} /> Resume</button>
          <button className="rv-back" onClick={() => openChapter(stage, bonus)}><RotateCcw size={16} /> Restart mission</button>
          {bonus && <button className="rv-back" onClick={returnToStory}>Story missions</button>}
          {lobby}
        </div>
      </div>
    </section>}
    {phase === 'result' && !march.session && bonus && <section className="rv-overlay">
      <div className="rv-panel">
        <div className="rv-kicker">Bonus · {chapter.title}</div>
        <h2>{won ? 'Five murals complete' : 'Time ran out'}</h2>
        <p>{won ? chapter.report : 'Murals completed · ' + view.index + ' / 5. Follow the gold markers and use the glowing ingredients.'}</p>
        <button className="rv-primary" onClick={() => openChapter(civicRoute, true)}>
          {won ? 'Replay bonus' : 'Retry bonus'} <RotateCcw size={18} />
        </button>
        <button className="rv-back" onClick={returnToStory}>Story missions</button>
        {lobby}
      </div>
    </section>}
    {phase === 'result' && !march.session && !bonus && <section className="rv-overlay">
      <div className="rv-panel">
        <div className="rv-kicker">{won ? final ? 'Campaign complete' : 'Mission complete' : 'Mission failed'} · {chapter.place}</div>
        <h2>{won ? final ? 'The PM resigns' : 'FNSH surrenders' : view.outcome === 'arrested' ? 'Turi was arrested'
          : view.outcome === 'timeout' ? 'Time ran out' : 'The crowd dispersed'}</h2>
        <div className="rv-kicker">Push {push}% · Checkpoints won {won ? chapter.stops.length : view.index}/{chapter.stops.length}</div>
        <p>{won ? chapter.report : view.outcome === 'arrested'
          ? 'Turi stayed too close to ' + view.contact.nearby + '. Step back as soon as the arrest meter appears.'
          : 'FNSH held the line. Tap Push on the gold beat to gain ground faster and collect street prints along the way.'}</p>
        {view.contact.detained > 0 && <p>{view.contact.detained} {view.contact.detained === 1 ? 'marcher was' : 'marchers were'} detained during this mission.</p>}
        {won && <>
          <div className="rv-kicker">Street prints · {collection.length} / {prints.length}</div>
          <p>{collection.map(p => p.name).join(' · ') || 'Look for the floating posters on the street.'}</p>
          {!saved && <p role="status">Saving is unavailable. Progress lasts for this session.</p>}
        </>}
        <button className="rv-primary" onClick={() => openChapter(won ? final ? 0 : stage + 1 : stage)}>
          {won ? final ? 'Replay campaign' : 'Next mission' : 'Retry mission'} <ChevronRight />
        </button>
        {lobby}
      </div>
    </section>}
    {phase === 'error' && <section className="rv-overlay"><div className="rv-panel" role="alert">
      <h2>Couldn’t load Tirana</h2>
      <p>Check your connection and make sure WebGL is available in this browser.</p>
      <button className="rv-primary" onClick={() => {
        setAttempt(n => n + 1);
        setLoading('Loading Turi and the Tirana map');
        setPhase('loading');
        setReload(n => n + 1);
      }}>Try again</button>
      {lobby}
    </div></section>}
    <a className="rv-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
  </main>;
}
