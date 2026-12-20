import { RelayEntry, RelayCard } from './CityRelayHUD';
import { relayStartDistrict, relayStops, relayView, startRelay, stepRelay } from './cityRelay.mjs';
import { assignReport, closeLens, startPhotoWalk, stopReport, toggleLens } from './reportage.mjs';
import { readAlbum, finishExposure } from './reportAlbum.mjs';
import { fnshGifts, readFnshGifts, collectFnshGift } from './fnshGifts.mjs';
import type { ReportAction } from './Reportage';
import {TerrainCredit} from '../../tirana-east/TerrainMap';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import {
  ArrowLeft, Droplet, Eye, Footprints,
  Shield, MapPin, Megaphone, Navigation2, Square, Pause, Play, RotateCcw, Truck, Volume2, VolumeX, Zap
} from 'lucide-react';
import { StreetBag } from './StreetBag';
import { streetBag, type Motif } from './streetKit.mjs';
import { ArcadeBar, arcadeHUD, items as kitItems } from './ArcadeBar';
import { aimArcade, commandArcade, cancelArcade } from './arcade.mjs';
import { touchAction } from '../touchActions';
import { useHeldControl } from './useHeldControl';
import { MovementStick } from '../MovementStick';
import { captureCityPointer } from '../captureCityPointer';
import { KartPrompt, RideControls } from './RideControls';
import { rideHUD } from './cityRide.mjs';
import { continueTour, walkOut } from './cityTour.mjs';
import { begin, joinTour, step } from './campaign.mjs';
import { flareLimit, truckCapacity } from './waterCycle.mjs';
import { arrestTime, warningTime } from './contact.mjs';
import { batonLimit } from './batonSequence.mjs';
import { supportUnits, unitSizes } from './formation.mjs';
import { createStreet } from './scene';
import { readStreetQuality, saveStreetQuality } from './frameBudget';
import { MarchAudio } from './sound';
import { ArtBar, artKeys, quickItems, type BindDisplay } from './ArtBar';
import { displayKind, look } from './firstPerson.mjs';
import { NeonBar } from './NeonBar';
import { canPlayNeon, neonActive, type NeonAction } from './neon.mjs';
import { OriginalGear } from './OriginalGear';
import { GearBar } from './GearBar';
import { cheerStatus, cheerBeats, cheerBonus } from './cheer.mjs';
import { artDuration, liveArtKinds, type ArtKind } from './artActions.mjs';
import './revolucion.css';
import { fixedClock } from './fixedClock.mjs';
import { nextCamera, cameraInput, resetCameraFraming, turnCamera } from './sessionCamera.mjs';
import { modes, preset, type SessionConfig } from './session.mjs';
import { Setup, LiveHUD, sessionHUD, ballAvailable, type EventKey } from './SessionUI';
import './originalGear.css';
import { drawResponse, ResponseLens } from './ResponseLens';
import './simplePlay.css';
import { nextGathering } from './CityPanel';
import { districts } from './cityWalk.mjs';
import { stopGuide, toggleGuide } from './rallyGuide.mjs';
import './focusPlay.css';

type Phase = 'loading' | 'briefing' | 'preview' | 'playing' | 'paused' | 'result' | 'error';
type March = ReturnType<typeof begin>;
type Tap = ArtKind | NeonAction | 'cheer';
const hotkeys = new Map<number, Tap>(liveArtKinds.map(kind => [artKeys[kind], kind]));
hotkeys.set(6, 'laser').set(7, 'paintball');
const truckNames = { white: 'White', black: 'Black', pair: 'Both', leak: 'Leak', patrol: 'Patrol' };
const tankLabels: Record<TankReading['state'], string> = {
  parked: 'Ready', flow: 'Flow', leaving: 'Away', refill: 'Refill', returning: 'Return', supplying: 'Refill', draining: 'Leak', offline: 'Offline'
};
const movementKeys = new Set(['KeyA', 'KeyD', 'KeyW', 'KeyS', 'ArrowLeft', 'ArrowRight', 'ArrowUp',
  'ArrowDown', 'ShiftLeft', 'ShiftRight', 'KeyE', 'Space', 'KeyI', 'KeyJ', 'KeyK', 'KeyL']);

type TankReading = Pick<March['trucks'][number], 'model' | 'state' | 'water' | 'energy' | 'painted'> & { flares:number };
const tankReadings = (trucks: March['trucks']) => trucks.filter(t => !t.reserveUnit)
  .map(({model, state, water, energy, painted, flareContacts}) => ({model, state, water, energy, painted, flares:flareContacts.length}));

function TankLevels({trucks, preview}: {trucks: TankReading[], preview?: keyof typeof truckNames}) {
  return <div className="rv-water-levels">
    {trucks.map(({model, state, water, energy, painted, flares}) => {
      if (preview && preview !== 'pair' && preview !== 'leak' && preview !== model) return null;
      const level = Math.round(water * 100);
      const condition = !preview && (painted ? 'Bojë' : !energy ? '' : flares ? 'F ' + flares + '/' + flareLimit :
        energy < truckCapacity ? energy + '/' + truckCapacity : '');
      return <div key={model} role="meter" data-state={state} aria-valuenow={level}
        aria-valuemin={0} aria-valuemax={100} aria-label={model + ' truck water · ' + tankLabels[state] + (condition ? ' · ' + condition : '')}>
        <Truck size={16} fill={model === 'white' ? '#f6fbff' : '#080b12'} aria-hidden="true" />
        <span>{condition || tankLabels[state]}{preview && ' ' + level + '%'}<i><b style={{width: level + '%'}} /></i></span>
      </div>;
    })}
  </div>;
}

function ContactWarning({ contact }: { contact: ReturnType<typeof hud>['contact'] }) {
  const personal = contact.risk > 0;
  const risk = personal ? contact.risk : contact.marcherRisk;
  if (risk <= 0 && contact.distress <= 0) return null;
  const urgent = risk >= warningTime / arrestTime;
  const phase = personal ? contact.phase : contact.marcherPhase;
  // Bystanders have their own contest. Only show a player prompt when
  // the encounter actually belongs to Turi.
  const label = contact.strikes >= 0 ? `Goditje ${contact.strikes}/${batonLimit}` :
    phase === 'hold' ? 'Ndalim' : phase === 'reach' ? 'Përpjekje për kapje' : 'Paralajmërim';
  const prompt = contact.strikes === batonLimit ? 'Ndalim' : contact.braced ? 'Në mbrojtje' :
    contact.strikes >= 0 ? 'Mbrohu ose shmangu' : contact.contested ? 'Përballje' : urgent ? 'Rezisto' : 'Mbaj distancë';
  return <div className="rv-contact" lang="sq" data-urgent={urgent} data-phase={phase}>
    {risk > 0 && <>
      <strong>{personal ? contact.nearby : 'Protestues'} · {label}{personal && ' · ' + prompt}</strong>
      <div className="rv-arrest-risk" role="meter" aria-live="off"
        aria-label={personal ? 'Turi arrest risk' : 'Marcher arrest risk'}
        aria-valuenow={Math.round(risk * 100)} aria-valuemin={0} aria-valuemax={100}>
        <i style={{ width: risk * 100 + '%' }} />
      </div>
    </>}
    {contact.distress > 0 && <small><Eye size={14} aria-hidden="true" /> Djegie në sy</small>}
  </div>;
}

const kitKeys = new Map((Object.keys(kitItems) as (keyof typeof kitItems)[])
  .map(id=>['Key'+kitItems[id].key,id] as const));

function hud(s: March) {
  const { risk, marcherRisk, distress, detained, officers, support, officer, attending, surrender, surrenderTime } = s.contact;
  const units = supportUnits.filter(({unit}) => support.some(person => person.visible && person.unit === unit));
  const closest = support[(risk > 0 ? officer : attending) - officers.length];
  const activeUnit = s.tour?.walking ? s.tour.traffic.crew.find(a => a.id === s.contact.ownerId)?.unit :
    s.session ? s.session.crowd.agents[s.contact.ownerId]?.unit : closest?.unit;
  const nearby = supportUnits.find(({unit}) => unit === activeUnit)?.name ?? 'FNSH';
  return {
    live: sessionHUD(s), ride: rideHUD(s), bag: streetBag(s),
    arcade: !s.tour?.walking && !s.civic && !s.art && !neonActive(s.neon) && s.cheer.age < 0 &&
      s.session?.item.phase !== 'passing' && s.session?.camera.kind !== 'spectator' &&
      s.session?.camera.kind !== 'overview' ? arcadeHUD(s) : null,
    camera: { enabled: s.view.enabled, held: s.view.held, active: !!displayKind(s), surface: s.view.surface },
    art: s.art?.kind, remaining: s.art ? 1 - s.art.age / artDuration(s.art.kind) : 0,
    neon: { ...s.neon }, laserReady: canPlayNeon(s, 'laser'), paintReady: canPlayNeon(s, 'paintball'),
    equipped: { ...s.equipped }, armor: s.armor, gearNotice: s.gearNotice,
    trucks: tankReadings(s.trucks),
    contact: { strikes:s.contact.baton.age >= 0 ? s.contact.baton.count : -1,
      contested:s.contact.contested, braced:s.contact.braced, resistance:s.contact.resistance, respite:s.contact.respite, phase:s.contact.phase, marcherPhase:s.contact.marcherPhase, risk, marcherRisk, distress, detained, nearby, units, surrender, surrenderTime },
    cheer: cheerStatus(s), beat: cheerBeats.filter(at => s.cheer.age >= at).length,
    hit: s.stagger > 0 && !distress, haze: s.blur > 0, outcome: s.outcome, escort: !!s.player.custodyPose
  };
}

function HoldButton({ sprint, guard, touch, label, active, progress }: {
  progress?: number;
  sprint?: boolean; guard?: boolean; touch: (down: boolean, cancelled: boolean) => void; label: string; active?: boolean;
}) {
  const hold = useHeldControl(touch);
  return <button type="button" onClick={e => {
    // Keyboard/assistive activation doesn't send a captured pointer pair.
    if (!e.detail && !guard && !sprint) { touch(true, false); touch(false, false); }
  }} className={sprint ? 'rv-sprint' : guard ? 'rv-guard' : 'rv-action'} data-ready={active} {...hold}>
    {progress != null && <svg className="rv-call-progress" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="47" pathLength="100" strokeDasharray={Math.round(progress*100)+' 100'} />
    </svg>}
    {sprint ? <Footprints size={20} /> : guard ? <Shield size={18} /> : <Megaphone size={24} />}
    <span>{label}</span><kbd>{sprint ? 'Shift' : guard ? 'R' : 'E'}</kbd>
  </button>;
}

// A walk commits on release. Replacing the button on arrival must never
// carry a pressed finger through to the next action.
function WalkButton({guiding, heading, distance, toggle}:{
  guiding:boolean, heading:number, distance:number, toggle:()=>void
}) {
  const held = useHeldControl((down,cancelled) => { if (!down && !cancelled) toggle(); });
  return <button type="button" className="rv-action rv-step-in" data-guiding={guiding}
    {...held} onClick={e=>{if (!e.detail) toggle();}}>
    {guiding ? <Square size={17} fill="currentColor" aria-hidden/> :
      <Navigation2 size={23} aria-hidden fill="currentColor" style={{transform:'rotate('+heading+'rad)'}}/>}
    <span>{guiding ? 'Ndalo' : 'Afrohu'}</span><small>{distance} m</small>
  </button>;
}

function ResistanceButton({ input, progress }: { input: { tap: boolean, held: boolean }, progress: number }) {
  const hold = useHeldControl((down, cancelled) => {
    input.held = down;
    if (down || cancelled) input.tap = down;
  });
  useEffect(() => () => { input.held = input.tap = false; }, [input]);
  return <button type="button" className="rv-resist" aria-label="Rezisto" aria-keyshortcuts="H" {...hold}
    onClick={e => { if (!e.detail) input.tap = true; }}>
    Rezisto <kbd>H</kbd>
    <span aria-hidden="true"><i style={{ transform: 'scaleX(' + progress + ')' }} /></span>
  </button>;
}

export default function Revolucion({ onExit }: { onExit: () => void }) {
  const [setup, setSetup] = useState<SessionConfig>(() => ({ ...preset('free'), count:100, district:1 }));
  const [run, setRun] = useState<(SessionConfig & {relay?:boolean}) | null>(null);
  const controls = useRef<{drive?:boolean, gas?:boolean, brake?:boolean, rear?:boolean, guard?: boolean, dodge?: boolean, use?: boolean, stamp?: boolean, streetItem?: Motif, mark?:boolean, event?: EventKey}>({});
  const relayHeld = useRef(false);
  const [relayClosed, setRelayClosed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [browsing, setBrowsing] = useState(false);
  const [kitOpen, setKitOpen] = useState(false);
  const [fullDeck, setFullDeck] = useState(false);
  const resumeMapAudio = useRef(false);
  const [phase, setPhase] = useState<Phase>('loading');
  const [preview, setPreview] = useState<1 | 2 | 3 | keyof typeof truckNames>(1);
  const previewRows = phase === 'preview' && typeof preview === 'number' ? preview : undefined;
  const previewTruck = phase === 'preview' && typeof preview === 'string' ? preview : undefined;
  const [demo, setDemo] = useState<TankReading[]>([]);
  const [loading, setLoading] = useState('Po ngarkohen Turi dhe harta e Tiranës');
  const [reload, setReload] = useState(0);
  const afterLoad = useRef<Phase>('briefing');
  const [muted, setMuted] = useState(false);
  const [motion,setMotion] = useState({ bob:false, shake:false });
  const [quality, setQuality] = useState(readStreetQuality);
  const audio = useMemo(() => new MarchAudio(), []);
  const host = useRef<HTMLDivElement>(null);
  const lens = useRef<HTMLDivElement>(null);
  const touch = useRef({ x: 0, y: 0, action: false, tap: false, sprint: false });
  const keys = useRef(new Set<string>());
  // Keyboard and pointer taps are buffered separately. A cancelled touch
  // must not erase an independent key press between simulation steps.
  const actionTap = useRef(false);
  const resistance = useRef({ tap: false, held: false });
  const request = useRef<Tap>();
  const firstPerson = useRef(true);
  const [gifts] = useState(() => readFnshGifts());
  const press = useRef<{id: number; x: number; y: number} | string>();
  const march = useMemo(() => {
    const s = begin(0, false, run);
    s.view.enabled = firstPerson.current;
    if (run?.relay) walkOut(s, relayStops[0].district);
    if (s.tour?.report) s.tour.report.album = readAlbum();
    return s;
  }, [attempt, run]);
  const relayRun = useMemo(() => run?.relay ? startRelay() : null, [attempt, run]);
  const relay = relayClosed ? null : relayRun;
  const tick = useMemo(() => fixedClock(), [march]);
  const [view, setView] = useState(() => hud(march));
  const { chapter } = march;
  const playing = phase === 'playing', won = view.outcome === 'win';
  // Paused rendering normally sleeps. Refresh a single frame if the
  // player restores the view, without restarting the simulation clock.
  const pausedView = phase === 'paused' ? view.live : null;
  const pausedTitle = pausedView?.city?.walking ? view.ride?.street || 'Tirana' : pausedView?.event;
  const camera = pausedView && march.session?.camera;
  const framing = camera && { ...camera };
  if (framing) resetCameraFraming(framing);
  const board=view.live?.city?.contest;
  const cityResult=phase==='result' && board?.winner && !board.acknowledged;
  const scene = useRef<Awaited<ReturnType<typeof createStreet>>>();

  useEffect(() => {
    march.duel.bob = motion.bob;
    march.duel.shake = motion.shake;
  }, [motion, march]);
  useEffect(() => () => audio.dispose(), [audio]);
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
          if (!signal.aborted) setLoading(message === 'City ready' ? 'Po mblidhet turma' : message);
        });
        if (signal.aborted) return street.dispose();
        scene.current = street;
        setPhase(afterLoad.current);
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

  function launch(challenge = false) {
    clearRelayHold();
    setRelayClosed(false);
    setRun({ ...setup, mode:'free', ...(challenge ? {relay:true, district:relayStartDistrict} : {}) });
    setAttempt(n => n + 1);
    start();
  }

  function start() {
    resumeMapAudio.current = false;
    audio.enable(!muted);
    setPhase('playing');
  }

  function clearRelayHold() {
    relayHeld.current = false;
    keys.current.delete('KeyU');
    if (relay) relay.progress = 0;
  }

  function closeRelay() {
    clearRelayHold();
    const assigned = relay && relayStops[Math.min(relay.index,relayStops.length-1)].district;
    if (march.tour?.walking && !march.tour.report?.lens &&
        march.tour.destination === assigned) walkOut(march);
    setRelayClosed(true);
  }

  function cancelCall() {
    stopGuide(march.session);
    if (march.session?.calling) march.session.calling = march.session.action = march.chanting = false;
  }

  function pause() {
    cancelCall();
    clearRelayHold();
    setBrowsing(false);
    resistance.current.tap = resistance.current.held = false;
    cancelArcade(march);
    if (march.tour?.ride) march.tour.ride.rear=false;
    audio.enable(false);
    request.current = undefined;
    releaseDisplay();
    actionTap.current = false;
    setView(hud(march));
    setPhase('paused');
  }

  function briefing() {
    clearRelayHold();
    audio.enable(false);
    setRun(null);
    setAttempt(n => n + 1);
    setPhase('briefing');
  }

  // A lost WebGL context invalidates GPU resources, not the current walk.
  // Freeze inputs just as on pause and leave resumption to the player.
  function retryStreet() {
    if (march.session) pause();
    afterLoad.current = !march.session ? 'briefing' : march.outcome && !march.player.custodyPose ? 'result' : 'paused';
    setLoading('Po ngarkohen Turi dhe harta e Tiranës');
    setPhase('loading');
    setReload(n => n + 1);
  }

  useEffect(() => {
    const street = scene.current;
    // Native modal input is inert. Stop fixed steps, world rendering and
    // the frame clock too, so reading a route cannot cost a gathering.
    if (!street || phase === 'error' || phase === 'loading' || browsing || kitOpen) return;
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
        let holding = pad.action || held('KeyE') || held('Space');
        const tapped = pad.tap || actionTap.current;
        const input = {
          x: pad.x + Number(held('KeyD') || held('ArrowRight')) - Number(held('KeyA') || held('ArrowLeft')),
          y: pad.y + Number(held('KeyW') || held('ArrowUp')) - Number(held('KeyS') || held('ArrowDown')),
          resistTap: resistance.current.tap, resistHeld: resistance.current.held || held('KeyH'),
          action: holding || tapped, actionTap: tapped,
          sprint: pad.sprint || (pad.y > .25 && Math.hypot(pad.x,pad.y) > .96) || held('ShiftLeft') || held('ShiftRight'),
          art: tap === 'cheer' || tap === 'laser' || tap === 'paintball' ? undefined : tap,
          neon: tap === 'laser' || tap === 'paintball' ? tap : undefined,
          cheer: tap === 'cheer'
        };
        const padActions = controls.current;
        const liveInput = (march.session || march.duel.player.selected) ? {
          ...input, ...padActions,
          brake: padActions.brake || held('Space'),
          rear: padActions.rear || held('KeyR'),
          guard: padActions.guard || held('KeyR'),
          lookX: Number(held('KeyL')) - Number(held('KeyJ')),
          lookY: Number(held('KeyI')) - Number(held('KeyK')),
          zoom: Number(held('Equal')) - Number(held('Minus'))
        } : undefined;
        if (!liveInput && march.view.enabled && displayKind(march)) {
          Object.assign(input, cameraInput(march.view, input.x, input.y));
        }
        tick(dt, (slice: number) => {
          const driving = (march.tour?.ride?.active ?? -1) >= 0;
          const walking = march.tour?.walking;
          step(march, liveInput ?? input, slice);
          const kit = march.session?.crowd.kit;
          if (kit?.pickup) {
            const drop = kit.pickup;
            kit.pickup = null;
            let found = 0;
            for (const g of fnshGifts) {
              if (g.id === 'spray' && !drop.spray) continue;
              if (collectFnshGift(gifts, g.id)) found++;
            }
            march.gearNotice = gifts.storeFailed ? 'FNSH · Ruajtur vetëm për këtë lojë' :
              found ? 'My NFTs · +' + found + ' · ' + gifts.owned.length + '/3 FNSH' : 'FNSH · I ke në koleksion';
            march.gearNoticeTime = 2.6;
            updated = -Infinity;
          }
          if (!march.outcome && relay && stepRelay(relay, march, {
            held: !kitOpen && (relayHeld.current || held('KeyU')),
            moving: Math.hypot(input.x, input.y) > .08
          }, slice)) {
            clearRelayHold();
            march.events.push(relay.status === 'complete' ? 'win' : 'objective');
            updated = -Infinity;
          }
          if (march.tour?.walking !== walking) updated = -Infinity;
          if (driving !== ((march.tour?.ride?.active ?? -1) >= 0)) {
            // The touch surfaces unmount on a seat change. Do not let
            // their last values spill into the next fixed substep.
            touch.current.x = touch.current.y = 0;
            holding = pad.tap = pad.action = pad.sprint = false;
            keys.current.clear();
            if (liveInput) Object.assign(liveInput,{x:0,y:0,sprint:false,guard:false,action:false,gas:false,brake:false,rear:false});
            padActions.gas = padActions.brake = padActions.rear = padActions.guard = false;
            updated = -Infinity;
          }
          if (liveInput) {
            liveInput.dodge = padActions.dodge = liveInput.use = padActions.use = false;
            liveInput.streetItem = padActions.streetItem = undefined;
            liveInput.mark = padActions.mark = false;
            liveInput.event = padActions.event = undefined;
            liveInput.drive = padActions.drive = liveInput.stamp = padActions.stamp = false;
            liveInput.art = liveInput.neon = undefined;
            liveInput.cheer = false;
            liveInput.action = holding;
            liveInput.actionTap = liveInput.resistTap = false;
          }
          // Only the first simulation step consumes a tap or key press.
          input.art = input.neon = request.current = undefined;
          input.cheer = false;
          input.resistTap = resistance.current.tap = false;
          input.actionTap = pad.tap = actionTap.current = false;
          input.action = holding;
        });
        drawResponse(lens.current,march);
        audio.arcade?.(march);
        audio.tick(march.elapsed, march.session ? march.session.tension / 100 : 0, march.clash.active);
        for (const event of march.events) audio.cue(event, event === 'stone' ? march.view.surface : undefined);
        march.events.length = 0;
        const responsive = march.contact.risk > 0 || march.session?.camera.kind === 'first';
        const hudDelay = march.session ? (responsive ? 50 : 85) : (march.clash.active ? 25 : 55);
        const done = !!march.outcome && !march.player.custodyPose;
        if (now - updated > hudDelay || done) {
          updated = now;
          setView(hud(march));
        }
        if (done) setPhase('result');
      }
      try {
        const frameTime = phase === 'paused' || phase === 'result' ? 0 : dt;
        const tanks = street.draw(march, frameTime, phase === 'briefing', previewRows, previewTruck, quality, relay);
        if (playing && march.tour?.report?.pending) {
          finishExposure(march.tour.report, host.current?.querySelector('canvas'));
          setView(hud(march));
        }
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
      if ((playing && (!march.outcome || march.player.custodyPose)) || phase === 'briefing' || phase === 'preview') ticket = requestAnimationFrame(draw);
    };
    ticket = requestAnimationFrame(draw);
    const resize = () => { if (phase === 'paused' || phase === 'result') street.draw(march, 0, false, undefined, undefined, quality, relay); };
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(ticket);
      window.removeEventListener('resize', resize);
    };
  }, [audio, march, phase, playing, browsing, previewRows, previewTruck, tick, quality, pausedView, relay, kitOpen]);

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
    if (kind === 'egg' || kind === 'tomato' || kind === 'flour') return;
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

  const reporting: ReportAction = action => {
    if (action === 'lens') toggleLens(march);
    else if (action === 'stop') stopReport(march);
    else if (typeof action==='object') {
      if (!startPhotoWalk(march,action.walk,action.distances,walkOut)) return;
    } else if (!assignReport(march, action, walkOut)) return;
    releaseDisplay();
    request.current = undefined;
    actionTap.current = touch.current.tap = touch.current.action = false;
    controls.current = {};
    keys.current.clear();
    setView(hud(march));
  };

  function travel(destination?: number) {
    stopGuide(march.session);
    clearRelayHold();
    const changed = destination == null ? joinTour(march) : walkOut(march, destination);
    if (!changed) return;
    releaseDisplay();
    request.current = undefined;
    actionTap.current = touch.current.tap = touch.current.action = false;
    controls.current = {};
    keys.current.clear();
    setView(hud(march));
  }

  function toggleView() {
    cancelCall();
    clearRelayHold();
    if (march.tour?.report?.lens) {
      closeLens(march);
      setView(hud(march));
      return;
    }
    cancelArcade(march);
    releaseDisplay();
    if (march.session) {
      // Switching the view cancels the display gesture above. Pedals,
      // steering and other independent contacts still belong to their fingers.
      const camera = march.session.camera;
      const pitch = camera.pitch;
      let kind = nextCamera(camera);
      if (march.tour?.walking && kind === 'spectator') kind = nextCamera(camera);
      if (kind === 'spectator') {
        touch.current.tap = touch.current.action = actionTap.current = false;
        controls.current = {};
      }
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
    const hidden = () => { if (document.hidden) pause(); };
    window.addEventListener('blur', pause);
    window.addEventListener('pagehide', pause);
    document.addEventListener('visibilitychange', hidden);
    function detachLifecycle() {
      window.removeEventListener('blur', pause);
      window.removeEventListener('pagehide', pause);
      document.removeEventListener('visibilitychange', hidden);
    }
    if (browsing || kitOpen) {
      cancelCall();
      cancelArcade(march);
      resumeMapAudio.current = true;
      audio.enable(false);
      const sheetKey = (e: KeyboardEvent) => {
        if (e.code === 'KeyP') pause();
      };
      if (kitOpen) window.addEventListener('keydown', sheetKey);
      return () => {
        window.removeEventListener('keydown', sheetKey);
        detachLifecycle();
      };
    }
    if (resumeMapAudio.current) {
      resumeMapAudio.current = false;
      audio.enable(!muted);
    }
    const down = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest('.rv-city-sheet')) return;
      if (e.code === 'Escape' || e.code === 'KeyP') return pause();
      if (march.player.custodyPose) {
        if (e.code==='Enter') setPhase('result');
        return;
      }
      if (e.code === 'KeyU' && relay?.status === 'running' && !e.altKey && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat) keys.current.add(e.code);
        return;
      }
      if (e.code === 'KeyO' && march.tour?.walking && !e.ctrlKey && !e.altKey && !e.metaKey &&
          march.tour.report && march.tour.report.district>=0) {
        e.preventDefault();
        if (!e.repeat) reporting('lens');
        return;
      }
      if (e.code === 'KeyM' && !e.altKey && !e.ctrlKey && !e.metaKey && march.tour?.ride) {
        e.preventDefault();
        if (!e.repeat) controls.current.drive = true;
        return;
      }
      if ((march.tour?.ride?.active ?? -1)>=0 && e.code==='KeyR') {
        if (!e.altKey && !e.ctrlKey && !e.metaKey) { e.preventDefault(); keys.current.add(e.code); }
        return;
      }
      const kitKey = kitKeys.get(e.code);
      if (march.tour?.walking && march.tour.streetKit && (march.tour.ride?.active ?? -1) < 0 &&
          (kitKey || e.code === 'KeyB') && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (!e.repeat && !march.contact.risk) {
          if (kitKey) controls.current.streetItem = kitKey;
          else controls.current.mark = true;
        }
        return;
      }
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
        if (kitKey || e.code === 'KeyT') {
          e.preventDefault();
          if (!e.repeat && !request.current && !controls.current.use) commandArcade(march,{type:'select',kind: kitKey ?? null});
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
      const digit = /^(?:Digit|Numpad)([3-7])$/.exec(e.code);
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
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      detachLifecycle();
      keys.current.clear();
      resistance.current.tap = resistance.current.held = false;
      controls.current = {};
      releaseDisplay();
      request.current = undefined;
      actionTap.current = false;
      touch.current = { x: 0, y: 0, action: false, tap: false, sprint: false };
    };
  }, [playing, march, browsing, relay, kitOpen]);

  const soundButton = <button className="rv-icon" aria-label={muted ? 'Enable sound' : 'Mute sound'}
    onClick={() => { audio.enable(playing && !kitOpen && !browsing && muted); setMuted(!muted); }}>
    {muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
  </button>;
  const lobby = <button className="rv-back" onClick={onExit} aria-label="Tirana 27 lobby">
    <ArrowLeft size={17} /><span>Tirana 27 lobby</span>
  </button>;
  const surrender = view.contact.surrenderTime > 0;
  const pauseButton = <button className="rv-icon" {...touchAction(pause)} aria-label="Pause"><Pause size={21} fill="currentColor" /></button>;
  const livePlayer = view.live && view.live.camera !== 'spectator' && (view.live.city?.walking || view.live.camera !== 'overview');
  const liveTuri = livePlayer && !view.live?.city?.walking;
  const cheerLabel = view.cheer === 'spent' ? 'Next objective' : view.cheer === 'busy' ? 'Wait' : '+' + cheerBonus + (view.live ? 's sprint' : 's');
  const kit = !!view.arcade?.selected;
  const simple = !!liveTuri && !fullDeck && !view.ride?.driving;
  const focused = simple && !relay && !view.live?.report?.lens;
  const guide = focused && !kit && !!view.live?.canGuide;
  const route = focused && !kit && view.live?.city && board?.owner && !view.live.contact &&
    !view.live.approaching && !view.live.push ? nextGathering(view.live.city) : -1;
  const handsBusy = !!view.arcade?.action || march.session?.item.phase === 'passing';
  const artLocked = handsBusy || view.cheer === 'playing' || neonActive(view.neon);
  const classicActions = <div className="rv-quick">
      <NeonBar inkCount={view.arcade?.ammo.ink} inkSelected={view.arcade?.selected === 'ink'} neon={view.neon} index={view.live?.rounds ?? 0} laserReady={!handsBusy && view.laserReady} paintReady={!handsBusy && view.paintReady}
        choose={choose} />
      <fieldset className="rv-art-lock"
        disabled={artLocked}>
        <ArtBar ammo={view.arcade?.ammo} current={view.art} remaining={view.remaining} bind={bind} held={view.camera.held}
          selected={view.arcade?.selected} equip={!view.arcade ? undefined : kind => {
            if (!artLocked && !request.current && !controls.current.use && !march.duel.player.action)
              commandArcade(march,{type:'select',kind});
          }}
          />
      </fieldset>
      {view.cheer !== 'missing' && <button className="rv-cheer" data-status={view.cheer}
        aria-label={view.cheer === 'playing' ? 'Cheering · beat ' + view.beat + ' of 4' : 'Cheer · ' + cheerLabel}
        aria-keyshortcuts="B" disabled={handsBusy || view.cheer !== 'ready'}
        {...touchAction(() => choose('cheer'), !handsBusy && view.cheer === 'ready')}>
        <img src="/assets/tirana-streets/revolucion/cheer-bat.png" alt="" draggable={false} />
        <kbd>B</kbd>
        <span>Cheer{view.cheer === 'playing'
          ? <b>{cheerBeats.map((at, i) => <i key={at} data-lit={i < view.beat} />)}</b>
          : <small>{cheerLabel}</small>}</span>
      </button>}

  </div>;
  const kitHelp = <div className="rv-kit-help">
    <p lang="sq">3, 4 dhe 5 zgjedhin Gurin, Flakën dhe Fishekzjarrët. Për shfaqjet artistike hap Kit ose përdor Shift me të njëjtat taste. 6 zgjedh Laser, 7 Llastiqe me guralecë dhe B brohoritjen me shkopin e mbledhur.</p>
    <p lang="sq">Kit · Z për prekje, X për gurin, C për llastiqen me guralecë, G për Bloom, Y për fishekzjarrët dhe N për Flakën. Tërhiq Vepro për drejtimin. Me tastierë përdor Enter për veprimin, R për mbrojtje, Q për shmangie dhe T për ta hequr pajisjen.</p>
    <p lang="sq">Kur ke vend në inventar, afrohu te gurët ose shishet në rrugë për të marrë furnizime. Gjatë arrestimit prek ose mbaj Rezisto (H).</p>
  </div>;
  return <main className="rv" data-simple={simple} data-focus-play={focused} data-kit-active={kit} aria-label="Tirana 27 Revolucion">
    <div ref={host} className="rv-world" role="img" aria-label={previewTruck
      ? previewTruck === 'patrol' ? 'Two empty patrol cars with cracked glass' :
        previewTruck === 'leak' ? 'Water draining from two stopped trucks' :
        previewTruck === 'pair' ? 'White and black trucks with drifting white and blue spray' : truckNames[previewTruck] + ' truck with water spray'
      : previewRows ? `FNSH in ${previewRows} ${previewRows === 1 ? 'row' : 'rows'}` : 'Turi and the march in Tirana'} />
    {phase === 'loading' && <section className="rv-overlay"><div className="rv-panel">
      <div className="rv-kicker"><img src="/assets/tirana-streets/revolucion/crest.svg" alt="" className="rv-crest" draggable={false} /> Tirana 27</div>
      <h2>Revolucion</h2>
      <p role="status">{loading}…</p>
      {lobby}
    </div></section>}
    {phase === 'briefing' && <section className="rv-brief" data-mode={setup?.mode}>
      <div className="rv-top">
        {lobby}
        {soundButton}
      </div>
      <div className="rv-story">
        <div className="rv-kicker"><img src="/assets/tirana-streets/revolucion/crest.svg" alt="" className="rv-crest" draggable={false} /> Tirana 27 &nbsp; / &nbsp; Një lojtar</div>
        <h1>Revolucion</h1>
        <Setup config={setup} select={setSetup} launch={() => launch()}
          challenge={<RelayEntry start={() => launch(true)} />}
          previews={<div className="rv-optional-previews">
            <button type="button" className="rv-back" aria-label="Preview FNSH"
              onClick={() => { setPreview(1); setPhase('preview'); }}>
              <Eye size={17} /> Parada
            </button>
            <button type="button" className="rv-back rv-truck-open" aria-label="Preview water trucks"
              onClick={() => { setPreview('pair'); setPhase('preview'); }}>
              <Droplet size={17} /> Automjetet
            </button>
          </div>} />
        <TerrainCredit/>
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
            previewTruck ? 'Water trucks' : `FNSH · ${unitSizes[0]} officers`}</strong>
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
    {playing && view.escort && <div className="rv-custody" lang="sq">
      {pauseButton}
      <strong role="status">Turi u arrestua</strong>
      <button type="button" className="rv-back" onClick={()=>setPhase('result')}>Kalo</button>
    </div>}
    {playing && !view.escort && <ResponseLens lens={lens}/>}
    {playing && march.session && view.ride?.driving && <RideControls ride={view.ride}
      camera={march.session.camera} change={toggleView} tools={<>{soundButton}{pauseButton}
        {relay?.status === 'running' && <time lang="sq" className="rv-relay-drive">Sinjali {relay.index+1}/3 · {Math.ceil(relay.time)}s</time>}</>}
      move={(x,y)=>{touch.current.x=x; touch.current.y=y;}}
      park={()=>{controls.current.drive=true;}}
      press={(key,on)=>{controls.current[key]=on;}}/>}
    {playing && !view.escort && march.session && view.live && !view.ride?.driving && <LiveHUD view={view.live} street={view.ride?.street} camera={march.session.camera}
      simple={simple} focused={focused} primaryRoute={route >= 0} controlsHidden={browsing || kitOpen} reporting={reporting} browse={active => { if (active) clearRelayHold(); setBrowsing(active); }} travel={travel} stamp={() => { controls.current.stamp = true; }} changeCamera={toggleView} queue={e => controls.current.event = e}
      activity={relay && !browsing && !kitOpen && !view.live.report?.lens &&
        <RelayCard run={relay} view={relayView(relay,march)} hold={down => {relayHeld.current = down;}}
          retry={() => launch(true)} exit={closeRelay}/>}
      use={useBall} dodge={() => controls.current.dodge = true}
      tools={<>{soundButton}{pauseButton}</>}
      diagnostics={!view.live.city?.walking && <TankLevels trucks={view.trucks} />}>
      {liveTuri && !simple && classicActions}
      {view.bag && !view.live.report?.lens && <StreetBag bag={view.bag} select={kind=>{controls.current.streetItem=kind;}}
        mark={()=>{controls.current.mark=true;}}/>}
      {livePlayer && !view.live.report?.lens && !view.contact.risk && view.ride && <KartPrompt ride={view.ride} board={()=>{controls.current.drive=true;}}/>}
      {livePlayer && <ContactWarning contact={view.contact} />}
      {!browsing && !kitOpen && <div className="rv-controls">
        <MovementStick fastInput className="rv-stick" label={view.live.camera === 'spectator' ? 'Move camera' : 'Move Turi'}
          disabled={false} deadzone={.08} claim={() => true} release={() => {}}
          move={(x, y) => { touch.current.x = x; touch.current.y = y; }} />
        {!simple && <HoldButton sprint label="Vrapo" touch={v => touch.current.sprint = v} />}
        {!view.live.city?.walking && view.live.camera !== 'spectator' && <>
          <HoldButton guard label="Mbrohu" active={view.live.guard} touch={v => controls.current.guard = v} />
          {route >= 0 ? <button type="button" className="rv-action rv-next-area"
            onClick={() => travel(route)} title={districts[route].name}>
            <Footprints size={19} aria-hidden/><span>Nisu</span><small>{districts[route].short}</small>
          </button> : guide ? <WalkButton guiding={view.live.guiding} heading={view.live.heading}
            distance={view.live.meters} toggle={() => { toggleGuide(march); setView(hud(march)); }} /> :
          <HoldButton label={view.live.calling ? 'Ndalo' : view.live.push ? 'Shty' : 'Bashko'}
            active={view.live.near || view.live.push} progress={view.live.calling ? view.live.progress : undefined}
            touch={(down,cancelled) => {
              if (cancelled) cancelCall();
              touch.current.action = down;
              if (down || cancelled) touch.current.tap = down;
            }} />}
        </>}
      </div>}
    </LiveHUD>}
    {playing && !view.escort && !browsing && !kitOpen && !surrender && (!march.session || livePlayer) && (
      view.contact.risk > 0 && view.contact.strikes < batonLimit ? <ResistanceButton input={resistance.current} progress={view.contact.resistance} /> :
      view.contact.respite > 0 ? <div className="rv-released" role="status">U çlirove</div> : null)}
    {playing && !view.escort && !surrender && view.arcade && <ArcadeBar story={false} view={view.arcade} camera={view.live?.camera} browsing={browsing} onSheetChange={setKitOpen} simple={simple} fullDeck={fullDeck} setFullDeck={setFullDeck}
      send={command => {
        if (command.type !== 'select' || (!request.current && !controls.current.use))
          commandArcade(march,command);
      }}>
      <OriginalGear march={march} disabled={handsBusy} choose={choose} />
    </ArcadeBar>}
    {(phase === 'paused' || phase === 'result') && march.session && view.live && <section className="rv-overlay">
      <div className="rv-panel rv-live-pause" lang="sq">
        <div className="rv-kicker">{modes.free} · {phase === 'paused' ? 'Pushim' : 'Përfundimi'}</div>
        <h2>{cityResult ? won ? 'Protestuesit fituan Tiranën' : 'Policia fitoi Tiranën' : phase === 'paused' ? pausedTitle : view.outcome === 'arrested' ? 'Turi u arrestua' : won ? 'Tubimi përfundoi' : view.outcome === 'dispersed' ? 'Turma u shpërnda' : 'Koha mbaroi'}</h2>
        {cityResult && view.outcome==='arrested' && <p lang="sq">Turi u arrestua.</p>}
        {board && <p lang="sq" className="rv-city-total">Protestuesit {view.live.city!.completed.length} · {board.police.length} Policia</p>}
        {pausedView?.city?.walking ? <p>Shëndet {pausedView.health} · Energji {pausedView.stamina}</p> :
          <p>{view.live.rounds} thirrje · {view.live.score} pasime · {view.live.tension}% tension{view.live.pressure > 0 && ' · ' + view.live.pressure + '% presion'}</p>}
        {phase === 'paused' && <>
          <div className="rv-resume-row">
            <button className="rv-primary" onClick={start}><Play size={18} /> Vazhdo</button>
            {camera && framing && <button type="button" className="rv-reset-view" aria-describedby="rv-reset-tip"
              disabled={camera.pitch === framing.pitch && camera.zoom === framing.zoom}
              onClick={() => { resetCameraFraming(camera); setView(hud(march)); }}>
              <RotateCcw size={16} aria-hidden="true" /> Rivendos pamjen
            </button>}
          </div>
          <p id="rv-reset-tip">Rrëshqit për të parë përreth. Prek dy herë për të kthyer kamerën në këndin dhe zmadhimin fillestar.</p>
          {view.live.care && view.live.recovering && <p lang="sq" className="rv-care">{view.live.care}</p>}
          {march.session.field && <div className="rv-fnsh-gifts">
            <strong>My NFTs · FNSH {gifts.owned.length}/{fnshGifts.length}</strong>
            <div>{fnshGifts.map(g => <span key={g.id} data-owned={gifts.owned.includes(g.id)}>
              <img width="44" height="44" src={g.thumbnail} alt=""/>
              {g.label}{gifts.owned.includes(g.id) ? ' ✓' : ''}
            </span>)}</div>
            <p>Kalo pranë pajisjeve që bien në rrugë për t’i mbledhur. {gifts.storeFailed ?
              'Ruajtja është bllokuar.' : 'Koleksioni ruhet në këtë pajisje.'}</p>
          </div>}
          <div className="rv-kit-help">
            <label lang="sq"><input type="checkbox" name="fullDeck" checked={fullDeck}
              onChange={e => setFullDeck(e.target.checked)}/> Shfaq të gjitha komandat</label>
            {march.session.mode === 'free' && <label><input type="checkbox" name="sharp" checked={quality === 'sharp'}
              onChange={e => setQuality(saveStreetQuality(e.target.checked ? 'sharp' : 'auto'))}/> Rezolucion i lartë</label>}
            <label><input type="checkbox" checked={motion.shake} onChange={e => setMotion({...motion,shake:e.target.checked})}/> Dridhje në kontakt</label>
            <label><input type="checkbox" checked={motion.bob} onChange={e => setMotion({...motion,bob:e.target.checked})}/> Lëkundje gjatë ecjes</label>
          </div>
          <details className="rv-instructions">
          <summary>Komandat dhe qëllimi</summary>
          <p>Ndërro kamerën me V. Përdor I J K L për të parë përreth dhe + / − për zmadhim. Në pamjen Vëzhgo kamera lëviz lirshëm.</p>
          <p>Tensioni tregon gjendjen e gjithë turmës. Presioni tregon sa i rrethuar është Turi. Për ndihmë ndiq shigjetën te Parku Rinia dhe ndalo për dy sekonda.</p>
          {board && <p lang="sq">Pala e parë që fiton {board.goal} zona fiton Tiranën. Mbaje grupin te pika e grumbullimit. Kur njëra palë tërhiqet, tjetra fiton terren. Nëse Turi rrëzohet pa shëndet, humbet vendosmërinë ose arrestohet, policia fiton zonën e hapur.</p>}
          <p>Pranë një karti prek «Hip» ose shtyp M. Drejto me levën ose A/D, ec me W, kthehu mbrapsht me S, freno me Space dhe shiko pas me R. Për të zbritur shtyp M.</p>
          <p>Shtyje levën deri në fund për të vrapuar. Në kontakt prek «Shty». Gjatë një ndalimi prek ose mbaj «Rezisto» (H).</p>
          <p>Prek «Afrohu» për të ecur deri te pika e grumbullimit. Prek «Ndalo» ose përdor levën për të marrë drejtimin. Kur të shfaqet «Bashko», shtyp E për të nisur thirrjen dhe përsëri për ta ndalur. Me F merr, mban dhe pason topin te rrethi i kaltër. Mbaj R për mbrojtje ose prek Q për shmangie.</p>
          {view.live.report && <p lang="sq">Prek Reportazh dhe zgjidh lagjen. Ndiq shigjetat deri te unaza, hap kamerën me O ose me prekje dhe mbaji të dyja pamjet në qendër. Albumi ruan rezultatin më të mirë për çdo lagje.</p>}
          {view.live.city && <><p>Ec nga një zonë në tjetrën ose zgjidh një drejtim te Harta. Për të fituar zonën bëj dy thirrje, fito pesë pikë me pajisje ose kombino një thirrje me një pasim apo pikë.</p>
          <p lang="sq">Në rrugë hap çantën dhe zgjidh një pajisje. Lër tri shenja të ndryshme me butonin Shenjo ose B, të paktën 6 m larg njëra-tjetrës, për 4 sekonda sprint falas. Shenjat nuk konsumojnë rezervat.</p>
          <p>Kur kalon Lancia, kthehu nga makina dhe prek «Ngjyros» (F) tri herë për katër sekonda sprint. Me dorezën e punës mund të kapësh kapsulën te shenja blu ose vjollcë. Kthe kamerën dhe prek «Lësho kapsulën» ose F për bonus sprinti.</p></>}
          {kitHelp}
          <GearBar equipped={view.equipped} armor={view.armor} detailed />
          </details>
        </>}
        {phase==='result' && board && <button type="button" className="rv-primary" lang="sq"
          onClick={()=>{ if (continueTour(march)) { setView(hud(march)); start(); } }}>
          <Footprints size={17}/> Vazhdo në qytet
        </button>}
        <button className={phase === 'paused' || board ? 'rv-back' : 'rv-primary'} onClick={() => launch(!!relay)}><RotateCcw size={16}/>Rifillo lojën</button>
        <button className="rv-back" onClick={briefing}><ArrowLeft size={16}/>Tubim i lirë</button>
        {lobby}
      </div>
    </section>}
    {phase === 'error' && <section className="rv-overlay"><div className="rv-panel" role="alert">
      <h2>Couldn’t load Tirana</h2>
      <p>Check your connection and make sure WebGL is available in this browser.</p>
      <button className="rv-primary" onClick={retryStreet}>Try again</button>
      {lobby}
    </div></section>}
    <a className="rv-credit" href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
  </main>;
}
