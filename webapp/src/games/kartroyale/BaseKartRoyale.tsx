import {useOptionalRaceFonts} from './useOptionalRaceFonts';
import {TerrainCredit} from '../tirana-east/TerrainMap';
import { raceWeatherFromSearch, type RaceWeather } from './raceRainProfile.mjs';
import {LOCAL_RACING_DIFFICULTY} from './localRacingPolicy';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Ghost,
  Rocket,
  Flag,
  LockKeyhole,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Settings2,
  X,
  Pause,
  Play,
  Copy,
  Check,
  Zap,
  RotateCcw,
  Cpu,
  Camera,
  Wifi,
  WifiOff
} from 'lucide-react';
import {createHeldRaceInput,readSteeringProfile,steeringProfileKey,type SteeringProfile} from './heldRaceInput.mjs';
import {RacingAtlas} from './RacingAtlas';
import {MapNeedle,RouteReadout} from './RouteReadout';
import {recoveryWait} from './raceNavigation.mjs';
import { KartControls } from './KartControls';
import {SteeringSetup} from './SteeringSetup';
import {CombatControls,createHeldActionInput} from './ActionControls';
import { KartRenderer, RACE_GRAPHICS_PAUSED } from './renderer';
import type { Quality, Frame, Result, CameraMode } from './renderer';
import {openSprintChoice,openSprintMap} from './openSprintPresentation.mjs';
import {
  COLORS,
  TRACKS,
  KARTS,
  makeTrack,
  normalizeKart,
  normalizeTrack
} from './simulation.mjs';
import { loadCareer, recordRace, formatTime } from './career';
import {CAPTAIN_ID,CAPTAIN_NAME,captainDuelOutcome} from './captainDuel.mjs';
import {DRIFT_MIN_SPEED} from './arcadeRules.mjs';
import {firstBattleEvent,secondBattleEvent,recordFirstBattleFinish,recordSecondBattleFinish,DRIFT_BATTLE_MISSION_ID,FIRST_BATTLE_COURSE_ID,FIRST_BATTLE_MISSION_ID} from './battleCareerClassic.mjs';
import {readBattleCareer,saveBattleCareer} from './kartBattleCareer.mjs';

import { KartAudio } from './audio';
import {LapReplay} from './LapReplay';
import {RearView} from './RearView';
import {DrivingLineControl,drivingLineKey,readDrivingLine} from './DrivingLineControl';
import type {LineMode} from './drivingLine.mjs';
import type {RecordedLap} from './ghostLap.mjs';
import {SectorHud,PracticeReport,type Attempt} from './SectorChallenge';
import {KartRadar} from './KartRadar';
import {RaceTelemetryHud,RaceRevBar,RaceDebrief} from './RaceTelemetryHud';
import { request, saveSession, loadSession } from './network';
import { RUSH } from './rocketRush.mjs';
import { bestTrialLap, type RaceFormat } from './raceFormats.mjs';
import type { Room, Session } from './network';
import './kart-royale.css';
import './kart-mobile.css';
import './kart-controls.css';
import './portraitRaceLayout.css';
import './rocketRush.css';
import './city-branch-hud.css';
import {CircuitTools,CircuitList,SectorReport,roadIsWet} from './CircuitBook';
import {recordId,readBook,scoreCircuit,storeBook,type Score} from './circuitBook.mjs';
import './raceGarage.css';
import { CUP_STAGES, classifyCup, readCup, saveCup, type Round } from './tiranaCup.mjs';
import { makeCupTrack } from './tiranaCupTracks.mjs';
import { CupBrief, CupEntry, CupFinish } from './TiranaCup';
import './royalGrid.css';
import {LocalRaceChallengePanel,LocalRaceHighlightPanel} from './LocalRaceHighlights';
import {readLocalRaceHighlights} from './localRaceHighlights.mjs';

function readLocalBattleCareer() {
  try { return readBattleCareer(localStorage); }
  catch { return readBattleCareer({getItem:()=>null}); }
}

type Mode = 'ai' | 'online';
interface Props {
  getSocket?: () => Promise<Socket>;
  onExit?: () => void;
  exitLabel?: string;
  onCareer?: () => void;
  playerName?: string;
  renderOnlineLobby?: (props: {
    onMatched: (match: { tableId: string; accountId: string }) => Promise<void>;
    trackId: string;
    playerName: string;
    loaded: boolean;
    onResume: () => void;
    canResume: boolean;
  }) => React.ReactNode;
}
const modes = [
  { id: 'ai', title: 'VS AI', sub: 'Find your racing line', icon: Cpu },
  { id: 'online', title: 'MULTIPLAYER', sub: 'Race your friends', icon: Users }
] as const;
function CircuitMap({ id, frame }: { id: string; frame?: Frame | null }) {
  // makeTrack caches geometry; importing the garage must not build every route.
  const t = frame?.track || (CUP_STAGES.some(stage => stage.id === id) ? makeCupTrack(id) : makeTrack(id));
  const sector=frame?.practice?.sector;
  const {place,line,section}=useMemo(()=>{
    const scale=42/(Math.max(t.x,t.z)+12);
    const place=({x,z}:{x:number;z:number})=>({x:(x-t.center.x)*scale+50,y:(z-t.center.z)*scale+50});
    const line=t.points.concat(t.points[0]).map(point=>{
      const {x,y}=place(point);
      return x.toFixed(2)+','+y.toFixed(2);
    }).join(' ');
    const n=t.points.length;
    const section=sector?line.split(' ').slice(Math.ceil((sector-1)*n/4),Math.ceil(sector*n/4)+1).join(' '):null;
    return {place,line,section};
  },[t,sector]);
  const ghost=frame?.practice?.ghost&&place(frame.practice.ghost);
  const me=frame?.racers.find(r=>r.id===frame.playerId);
  const gate=me&&t.points[Math.ceil(me.nextGate*t.points.length/4)];
  const target=gate&&place(gate);
  return (
    <svg
      className="kr-map"
      viewBox="0 0 100 100"
      role="img"
      aria-label={`${t.name} circuit map`}
    >
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {section&&<polyline points={section} fill="none" stroke="#73f1ff" strokeWidth="4" strokeLinejoin="round"/>}
      {ghost&&<circle cx={ghost.x} cy={ghost.y} r="4" fill="#73f1ff" stroke="#182630" strokeWidth="1"/>}
      {target&&<circle cx={target.x} cy={target.y} r="4.7" fill="#182630" stroke="#ffd574" strokeWidth="2.5"/>}
      {frame?.racers.filter(r=>r!==me&&!r.disconnected).map(r=>{
        const {x,y}=place(r);
        return <circle key={r.id} cx={x} cy={y} r="3" fill={r.color} stroke="#101819" strokeWidth="1"/>;
      })}
      {me&&<MapNeedle {...place(me)} yaw={me.yaw}/>}
    </svg>
  );
}
function SprintMap({frame}:{frame:Frame|null}){
  const points=frame?.track.points,branches=frame?.openSprint?.branches;
  const map=useMemo(()=>points?openSprintMap(points,branches?.[1]):null,[points,branches]);
  const me=frame?.racers.find(r=>r.id===frame.playerId);
  if(!map||!points?.length||!frame?.openSprint)return null;
  const start=map.place(points[0]),end=map.place(points[points.length-1]);
  const target=frame.openSprint.target&&map.place(frame.openSprint.target);
  const player=me&&map.place(me);
  return <svg className="kr-map" viewBox="0 0 100 100" role="img" aria-label="Ali Demi to Astir route map. Yellow: next checkpoint.">
    {map.alternate&&<polyline points={map.alternate} fill="none" stroke="#ffc56f" strokeWidth="2" opacity={frame.openSprint.route==='direct'?.45:1} strokeLinejoin="round"/>}
    <polyline points={map.line} fill="none" stroke={map.alternate?'#8aebf5':'currentColor'} strokeWidth="3" opacity={frame.openSprint.route==='alternate'?.5:1} strokeLinejoin="round"/>
    <circle cx={start[0]} cy={start[1]} r="2.5" fill="white"/>
    <rect x={end[0]-2.5} y={end[1]-2.5} width="5" height="5" fill="white"/>
    {target&&<circle cx={target[0]} cy={target[1]} r="4" fill="none" stroke="#ffd564" strokeWidth="2"/>}
    {frame.openSprint.targetAlternates?.map((point,i)=>{
      const [x,y]=map.place(point);return <circle key={i} cx={x} cy={y} r="4" fill="none" stroke="#ffc56f" strokeWidth="2"/>;
    })}
    {player&&me&&<MapNeedle x={player[0]} y={player[1]} yaw={me.yaw}/>}
  </svg>;
}
export default function KartRoyale({
  getSocket,
  onExit,
  exitLabel,
  onCareer,
  playerName = 'Racer',
  renderOnlineLobby
}: Props) {
  const canvas = useRef<HTMLDivElement>(null),
    engine = useRef<KartRenderer | null>(null),
    audio = useRef<KartAudio | null>(null);
  const swipeStart = useRef<{ x: number; y: number; pointer: number } | null>(
    null
  );
  const slideDirection = useRef(0);
  const heldInput = useRef(createHeldRaceInput());
  const combatHeld = useRef(createHeldActionInput());
  const [book,setBook]=useState(()=>readBook());
  const [score,setScore]=useState<Score>();
  const [stored,setStored]=useState(true);
  const regular=useRef(false);
  const [cup, setCup] = useState<Round[]>(readCup);
  const [cupStage, setCupStage] = useState<number | null>(null);
  const cupAttempt = useRef<Round[] | null>(null);
  const stage = cupStage === null ? null : CUP_STAGES[cupStage];
  const [loaded, setLoaded] = useState(false),
    [error, setError] = useState(''),
    [mode, setMode] = useState<Mode>('ai'),
    [raceFormat] = useState<RaceFormat>('race'),
    [sprintActive,setSprintActive]=useState(false),
    [sprintError,setSprintError]=useState(''),
    [onlineEntry, setOnlineEntry] = useState<'free'|'tpg'>(renderOnlineLobby ? 'tpg' : 'free'),
    [trackId, setTrackId] = useState(TRACKS[0].id),
    [paint, setPaint] = useState(0),
    [kartId, setKartId] = useState(() => {
      try {
        return normalizeKart(
          localStorage.getItem('racingRoyal.kart') || 'apex'
        );
      } catch {
        return 'apex';
      }
    });
  const [screen, setScreen] = useState<'lobby' | 'race' | 'results'>('lobby'),
    [hud, setHud] = useState<Frame | null>(null),
    [result, setResult] = useState<Result | null>(null),
    [captainDuel,setCaptainDuel]=useState(false),
    [battleEvent,setBattleEvent]=useState<Result['battleCareerMission']>(),
    [battleProgress,setBattleProgress]=useState(readLocalBattleCareer),
    [battleXp,setBattleXp]=useState(0),
    [battlePassed,setBattlePassed]=useState(false),
    [career, setCareer] = useState(loadCareer),
    [reward, setReward] = useState(0),
    [saved, setSaved] = useState(true);
  useOptionalRaceFonts();
  const [cameraMode, setCameraMode] = useState<CameraMode>(() => {
    try {
      return localStorage.getItem('racingRoyal.camera') === 'driver'
        ? 'driver'
        : 'chase';
    } catch {
      return 'chase';
    }
  });
  const [practice,setPractice]=useState<Attempt|null>(null);
  const [steering,setSteering]=useState(readSteeringProfile);
  const selectSteering=(next:SteeringProfile)=>{
    setSteering(next);
    try{localStorage.setItem(steeringProfileKey,next);}catch{}
  };
  const [lineMode,setLineMode]=useState(readDrivingLine);
  const selectLine=(choice:LineMode)=>{
    setLineMode(choice);
    if(screen==='race'&&(regular.current||sprintActive||stage||engine.current?.inRocketRush)&&!session)engine.current?.setDrivingLine(choice);
    try { localStorage.setItem(drivingLineKey,choice); } catch {}
  };
  const [lapGhost, setLapGhost] = useState(() => {
    try { return localStorage.getItem('racingRoyal.lapGhost') === 'on'; }
    catch { return false; }
  });
  const [radar, setRadar] = useState(() => {
    try { return localStorage.getItem('racingRoyal.radar') !== 'off'; }
    catch { return true; }
  });
  const [muted, setMuted] = useState(() => {
      try {
        return localStorage.getItem('racingRoyal.muted') === 'true';
      } catch {
        return false;
      }
    }),
    [quality, setQuality] = useState<Quality>(() => {
      try {
        const q=localStorage.getItem('racingRoyal.quality');
        return q==='high'||q==='performance' ? q : 'auto';
      } catch { return 'auto'; }
    }),
    [modal, setModal] = useState<'settings' | 'help' | 'pause' | 'circuits' | 'cup' | null>(null);
  const [roadWeather, setRoadWeather] = useState<RaceWeather>(() => {
    try {
      if(new URLSearchParams(window.location.search).has('weather'))
        return raceWeatherFromSearch(window.location.search);
      return localStorage.getItem('racingRoyal.roadWeather')==='rain'?'rain':'dry';
    } catch { return 'dry'; }
  });
  const [room, setRoom] = useState<Room | null>(null),
    [session, setSession] = useState<Session | null>(null),
    [code, setCode] = useState(''),
    [name, setName] = useState(playerName),
    [busy, setBusy] = useState(false),
    [notice, setNotice] = useState(''),
    [copied, setCopied] = useState(false),
    [resume, setResume] = useState(() => !!loadSession());
  const socket = useRef<Socket | null>(null),
    sessionRef = useRef(session),
    screenRef = useRef(screen),
    careerRef = useRef(career),
    raceCup = useRef<number | null>(null),
    pendingBattle = useRef<Result['battleCareerMission']>(),
    done = useRef(false),
    cleanupSocket = useRef<(() => void) | null>(null),
    mounted = useRef(false),
    modalRef = useRef(modal),
    formatRef = useRef(raceFormat),
    roomRef = useRef(room);
  formatRef.current = room?.raceFormat || raceFormat;
  roomRef.current = room;
  sessionRef.current = session;
  screenRef.current = screen;
  careerRef.current = career;
  modalRef.current = modal;
  const track = (TRACKS.find((t) => t.id === normalizeTrack(trackId)) || TRACKS[0]),
    activeTrack = trackId;
  const entry=book[recordId(track.id,roadIsWet(track,roadWeather))];
  const finish = useRef<(r: Result) => void>(() => {});
  finish.current = (r) => {
    if (done.current) return;
    const attempt = cupAttempt.current;
    if (attempt) {
      if (sessionRef.current || roomRef.current) return;
      const nextRounds = classifyCup(attempt, r);
      if (!nextRounds) return;
      setCup(nextRounds);
      setSaved(saveCup(nextRounds));
      cupAttempt.current = null;
    }
    done.current = true;
    const next=regular.current && !sessionRef.current && r.trackId===track.id
      ? scoreCircuit(book,r,roadIsWet(track,roadWeather)) : undefined;
    setScore(next);
    if(next) { setStored(storeBook(next.book)); setBook(next.book); }
    regular.current=false;
    setResult(r);
    setScreen('results');
    setModal(null);
    heldInput.current.clear();combatHeld.current.clear();
    engine.current?.clearInput();
    audio.current?.silence();
    audio.current?.beep(880, 0.3);
    if (attempt) return;
    if (pendingBattle.current || r.battleCareerMission) {
      const launched = pendingBattle.current;
      pendingBattle.current = undefined;
      if (!launched || r.battleCareerMission!==launched || sessionRef.current || roomRef.current) return;
      const prior = readLocalBattleCareer();
      const report = launched===DRIFT_BATTLE_MISSION_ID?recordSecondBattleFinish(prior,r):recordFirstBattleFinish(prior,r);
      const persisted = !report.accepted || (() => {
        try { return saveBattleCareer(localStorage,report.progress); }
        catch { return false; }
      })();
      setBattleProgress(persisted?report.progress:prior);
      setBattleXp(persisted?report.xpAward:0);
      setBattlePassed(report.accepted);
      setSaved(persisted);
      return;
    }
    // A solo challenge never records a career cup, shared time or TPG result.
    if((r.captainDuel||r.nightBoulevard||r.openSprint||r.rivalRun||r.rush)&&!r.online){setSaved(true);return;}
    if(r.combat){setSaved(true);return;}
    if(r.timeTrial){setSaved(r.ghostSaved!==false);return;}
    if (!sessionRef.current || (!sessionRef.current.tableId && roomRef.current?.raceFormat === 'championship')) {
      const me = r.racers.find((p) => p.id === r.playerId)!,
        place = r.racers.indexOf(me) + 1,
        n = recordRace(
          careerRef.current,
          r.trackId,
          me.finished ? place : 7,
          me.finished ? me.finishTime : 0,
          sessionRef.current ? roomRef.current?.cupIndex ?? null : raceCup.current
        );
      setCareer(n.career);
      setReward(n.reward);
      setSaved(n.saved);
    }
  };
  useEffect(() => {
    mounted.current = true;
    audio.current = new KartAudio();
    let active = true;
    try {
      const view = new KartRenderer(
        canvas.current!,
        (f) => {
          if (!active) return;
          setHud(f);
          audio.current?.update(
            f,
            screenRef.current === 'race' && !modalRef.current
          );

        },
        (r) => finish.current(r),
        (message) => {
          if (!active) return;
          if (message === RACE_GRAPHICS_PAUSED) {
            heldInput.current.clear();
            combatHeld.current.clear();
            audio.current?.silence();
            if (screenRef.current === 'race' && !sessionRef.current) setModal('pause');
          }
          setError(current => !message && current !== RACE_GRAPHICS_PAUSED ? current : message);
        },
        (player,depth) => {
          if (active && screenRef.current === 'race' && !modalRef.current)
            audio.current?.updateWetContact(player,depth);
        }
      );
      engine.current = view;
      view
        .load(kartId)
        .then(() => {
          if (active) setLoaded(true);
        })
        .catch(() => {
          if (active)
            setError(
              'The kart could not load. Check your connection, then reload the game.'
            );
        });
    } catch {
      setError(
        'WebGL could not start. Try opening this game in your phone’s browser.'
      );
    }
    return () => {
      active = false;
      mounted.current = false;
      cleanupSocket.current?.();
      engine.current?.destroy();
      audio.current?.destroy();
    };
  }, []);
  useEffect(() => {
    engine.current?.setColor(COLORS[paint]);
  }, [paint, loaded]);
  useEffect(() => {
    engine.current?.setKart(kartId, slideDirection.current);
    slideDirection.current = 0;
    try {
      localStorage.setItem('racingRoyal.kart', kartId);
    } catch {}
  }, [kartId, loaded]);
  useEffect(() => {
    engine.current?.setQuality(quality);
    try { localStorage.setItem('racingRoyal.quality',quality); } catch {}
  }, [quality]);
  useEffect(() => {
    engine.current?.setRoadWeather(roadWeather);
    try { localStorage.setItem('racingRoyal.roadWeather',roadWeather); } catch {}
  }, [roadWeather, loaded]);
  useEffect(() => {
    engine.current?.setCameraMode(cameraMode);
    try {
      localStorage.setItem('racingRoyal.camera', cameraMode);
    } catch {}
  }, [cameraMode, loaded]);
  useEffect(() => {
    audio.current?.setMuted(muted);
    try {
      localStorage.setItem('racingRoyal.muted', String(muted));
    } catch {}
  }, [muted]);
  useEffect(() => {
    const mapping: Record<string, [string, number | boolean]> = {
      ArrowRight:['steer',1],d:['steer',1],ArrowLeft:['steer',-1],a:['steer',-1],
      ArrowUp:['throttle',true],w:['throttle',true],ArrowDown:['brake',true],s:['brake',true],r:['reverse',true],' ':['drift',true],Shift:['boost',true],e:['useItem',true]
    };
    const apply = () => { if(engine.current){Object.assign(engine.current.input,heldInput.current.read());engine.current.combatInput.reload=combatHeld.current.read().reload;} };
    const down = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (
        screenRef.current !== 'race' ||
        modalRef.current ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        (e.target as HTMLElement)?.closest?.('textarea,[contenteditable="true"]') ||
        e.ctrlKey || e.metaKey || e.altKey
      )
        return;
      if(key==='t'){
        e.preventDefault();
        if(!e.repeat)engine.current?.queueRecovery();
      }else if(formatRef.current==='combat'&&['f','q','r','e'].includes(key)){
        e.preventDefault();
        if(key==='e'){if(!e.repeat)engine.current?.queueCombatPulse();}
        else if(key==='r'){combatHeld.current.hold(`key:${key}`,'reload',true);if(!e.repeat)engine.current?.queueCombatReload();}
        else heldInput.current.hold(`key:${key}`,key==='f'?'fire':'shield',true);
        apply();
      }else if ((key==='q'||key==='e'||key==='b')&&engine.current?.inRocketRush) {
        e.preventDefault();
        if(!e.repeat)engine.current.queueRushTap(key==='q'?'shield':key==='b'?'shootBack':'useItem');
      }else if (mapping[key]) {
        e.preventDefault(); heldInput.current.hold(`key:${key}`, ...mapping[key]); apply();
      }
      if (e.key === 'Escape') setModal('pause');
    };
    const up = (e: KeyboardEvent) => {
      const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      heldInput.current.release(`key:${key}`);combatHeld.current.release(`key:${key}`);
      if (!modalRef.current) apply();
    };
    const blur = () => {
      heldInput.current.clear();combatHeld.current.clear();
      engine.current?.clearInput();
      audio.current?.silence();
      if (screenRef.current === 'race' && !sessionRef.current)
        setModal('pause');
    };
    const visibility = () => {
      if (document.hidden) blur();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', visibility);
    };
  }, []);
  useEffect(() => {
    engine.current?.pause(modal === 'pause' && !session);
    if (modal) {
      heldInput.current.clear();combatHeld.current.clear();
      engine.current?.clearInput();
      audio.current?.silence();
    }
    if (!modal) return;
    const prior = document.activeElement as HTMLElement | null,
      dialog = document.querySelector('.kr-modal');
    const items = () =>
      Array.from(
        dialog?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),select,input'
        ) || []
      );
    items()[0]?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setModal(null);
      if (e.key === 'Tab') {
        const all = items(),
          first = all[0],
          last = all[all.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('keydown', key);
      prior?.focus();
    };
  }, [modal, session]);
  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => {
      if (socket.current?.connected && screenRef.current === 'race')
        socket.current.emit('kart:input', engine.current?.networkInput());
    }, 1000 / 30);
    return () => clearInterval(id);
  }, [session]);
  const connect = async () => {
    if (!getSocket)
      throw new Error(
        'Online racing is unavailable in this preview. VS AI activities are ready to play.'
      );
    if (!socket.current) {
      const s = await getSocket();
      socket.current = s;
      const state = (r: Room) => {
        if (
          !mounted.current ||
          !sessionRef.current ||
          r.code !== sessionRef.current.code
        )
          return;
        roomRef.current = r;
        setRoom(r);
        setNotice('');
        if (r.tableId && r.status === 'finished' && !r.racers.length) {
          setNotice(
            r.settlement?.status === 'refunded'
              ? 'Race cancelled. Your TPG stake was refunded.'
              : 'Race cancelled. Your TPG refund is processing.'
          );
          return;
        }
        if (['countdown', 'racing', 'finished'].includes(r.status)) {
          if (r.status === 'countdown') {done.current = false;setReward(0);setSaved(true);}
          if (r.status !== 'finished') setScreen('race');
          engine.current?.networkState(r, sessionRef.current.playerId);
        } else if (screenRef.current !== 'lobby') {
          engine.current?.showGarage();
          audio.current?.silence();
          setScreen('lobby');
          setResult(null);
        }
      };
      const disconnected = () => {
        if (sessionRef.current)
          setNotice('Connection lost. Reconnecting to your race…');
        engine.current?.clearInput();
      };
      const reconnect = () => {
        if (sessionRef.current)
          request(s, 'resume', sessionRef.current).catch((e) =>
            setNotice(e.message)
          );
      };
      const closed = (d: { error: string }) => {
        saveSession(null);
        sessionRef.current = null;
        setSession(null);
        setRoom(null);
        setScreen('lobby');
        engine.current?.showGarage();
        audio.current?.silence();
        setNotice(d.error);
      };
      s.on('kart:state', state);
      s.on('disconnect', disconnected);
      s.on('connect', reconnect);
      s.on('kart:closed', closed);
      cleanupSocket.current = () => {
        s.off('kart:state', state);
        s.off('disconnect', disconnected);
        s.off('connect', reconnect);
        s.off('kart:closed', closed);
        if (sessionRef.current) s.emit('kart:leave', {});
      };
    }
    const s = socket.current;
    if (!s.connected) {
      s.connect();
      await new Promise<void>((resolve, reject) => {
        const clean = () => {
          clearTimeout(timer);
          s.off('connect', yes);
          s.off('connect_error', no);
        };
        const yes = () => {
          clean();
          resolve();
        };
        const no = () => {
          clean();
          reject(
            new Error(
              'Unable to connect. Sign in to TonPlaygram and try again.'
            )
          );
        };
        const timer = setTimeout(no, 10000);
        s.once('connect', yes);
        s.once('connect_error', no);
      });
    }
    return s;
  };
  const roomAction = async (action: 'create' | 'join' | 'quick' | 'resume') => {
    setBusy(true);
    setNotice('');
    try {
      const s = await connect(),
        data =
          action === 'resume'
            ? loadSession()
            : { name: name.trim() || 'Racer', trackId: activeTrack, code, raceFormat: 'race' };
      if (!data) throw new Error('No saved race session was found.');
      const r = await request(s, action, data),
        n = {
          code: r.code!,
          playerId: r.playerId!,
          token: r.token!,
          ...(r.state?.tableId
            ? { tableId: r.state.tableId, accountId: r.playerId! }
            : {})
        };
      sessionRef.current = n;
      setSession(n);
      saveSession(n);
      if (r.state && ['waiting', 'countdown'].includes(r.state.status))
        await request(s, 'appearance', { kartId }).catch(() => {});
      setResume(false);
      if (r.state) {
        roomRef.current = r.state;
        setMode('online');
        setRoom(r.state);
        if (r.state.status !== 'waiting') {
          done.current = false;
          setScreen('race');
          engine.current?.networkState(r.state, n.playerId);
        }
      }
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const joinMatch = async (match: { tableId: string; accountId: string }) => {
    setBusy(true);
    try {
      const s = await connect();
      const reply = await request(s, 'match', match);
      if (!mounted.current) {
        s.emit('kart:leave', {});
        return;
      }
      const next = {
        code: reply.code!,
        playerId: reply.playerId!,
        token: reply.token!,
        tableId: match.tableId,
        accountId: match.accountId
      };
      sessionRef.current = next;
      setSession(next);
      saveSession(next);
      await request(s, 'appearance', { kartId }).catch(() => {});
      setResume(false);
      setNotice('');
      done.current = false;
      setReward(0);
      audio.current?.unlock();
      if (reply.state) {
        setRoom(reply.state);
        if (reply.state.status !== 'waiting') {
          setScreen('race');
          engine.current?.networkState(reply.state, next.playerId);
        }
      }
      // The final ready player may receive countdown just before its join ack.
      await request(s, 'sync');
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  const updateRoom = async (action: string, data: object = {}) => {
    setBusy(true);
    try {
      await request(await connect(), action, data);
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const leave = () => {
    socket.current?.emit('kart:leave', {});
    sessionRef.current = null;
    setSession(null);
    setRoom(null);
    saveSession(null);
    setNotice('');
    setScreen('lobby');
    setModal(null);
    engine.current?.showGarage();
    audio.current?.silence();
  };
  const garage = () => {
    cupAttempt.current = null;
    setCupStage(null);
    setPractice(null);
    heldInput.current.clear();combatHeld.current.clear();
    if (session) {
      leave();
      return;
    }
    engine.current?.showGarage();
    audio.current?.silence();
    setScreen('lobby');
    setModal(null);
    setResult(null);
    setCaptainDuel(false);
    setBattleEvent(undefined);
    setSprintActive(false);
    setSprintError('');
    pendingBattle.current = undefined;
  };
  const startCup = () => {
    if (!loaded || error || busy || mode !== 'ai' || sessionRef.current || roomRef.current ||
        !engine.current || cupAttempt.current || screenRef.current === 'race') return;
    const rounds = cup.length === CUP_STAGES.length ? [] : cup;
    heldInput.current.clear();
    combatHeld.current.clear();
    audio.current?.unlock();
    engine.current.startTiranaCup(rounds);
    engine.current.setDrivingLine(lineMode);
    done.current = regular.current = false;
    cupAttempt.current = rounds;
    setCupStage(rounds.length);
    setHud(null);
    setResult(null);
    setModal(null);
    setNotice('');
    setScreen('race');
  };
  const start = ({duel=false,battle,night=false,rivalRun=false,rush=false}:{
    duel?:boolean; battle?:Result['battleCareerMission']; night?:boolean; rivalRun?:boolean; rush?:boolean
  } = {}) => {
    if (!loaded || !engine.current || sessionRef.current || busy || ((duel||battle||night||rivalRun||rush)&&(mode!=='ai'||roomRef.current||!!error))) return;
    if (battle && ((!firstBattleEvent(battle,FIRST_BATTLE_COURSE_ID)&&!secondBattleEvent(battle,FIRST_BATTLE_COURSE_ID))
      || !TRACKS.some(t=>t.id===FIRST_BATTLE_COURSE_ID))) return;
    if (battle===DRIFT_BATTLE_MISSION_ID && !readLocalBattleCareer().completedMissionIds.includes(FIRST_BATTLE_MISSION_ID)) return;
    heldInput.current.clear();combatHeld.current.clear();
    audio.current?.unlock();
    done.current = false;
    raceCup.current = null;
    setReward(0);
    setResult(null);
    setHud(null);
    setModal(null);
    setSprintActive(false);setSprintError('');
    setCaptainDuel(duel);
    setBattleEvent(battle);
    setBattleXp(0);
    setBattlePassed(false);
    regular.current=!duel&&!battle&&!night&&!rivalRun&&!rush;
    pendingBattle.current = battle;
    setScreen('race');
    if(battle===DRIFT_BATTLE_MISSION_ID)engine.current.startDriftBattleCareer(LOCAL_RACING_DIFFICULTY);
    else if(battle===FIRST_BATTLE_MISSION_ID)engine.current.startFirstBattleCareer(LOCAL_RACING_DIFFICULTY);
    else if(duel)engine.current.startCaptainDuel(trackId,LOCAL_RACING_DIFFICULTY);
    else if(rush) {
      engine.current.startRocketRush(trackId);
      engine.current.setDrivingLine(lineMode);
    }
    else if(night)engine.current.startNightBoulevard(LOCAL_RACING_DIFFICULTY);
    else {
      engine.current.startLocal(trackId,LOCAL_RACING_DIFFICULTY,false);
      if(rivalRun)engine.current.enableRivalRun();
      else {
        engine.current.enableGridLaunch();
        engine.current.followCircuitPace(entry);
      }
      engine.current.setDrivingLine(lineMode);
      if(lapGhost&&!rivalRun)engine.current.enableLapGhost();
    }
  };
  const [watchingReplay,setWatchingReplay]=useState(false);
  const [driverReplay,setDriverReplay]=useState(false);
  const practiceSector=(entry:RecordedLap,sector:number)=>{
    const view=engine.current;
    if(!view||sessionRef.current||roomRef.current||!result?.recordedLaps?.includes(entry)||busy||error)return false;
    const started=view.startSectorPractice(entry,sector,report=>{
      if(!mounted.current)return;
      heldInput.current.clear();combatHeld.current.clear();
      audio.current?.silence();
      setPractice(prev=>prev&&{...prev,report,best:report.outcome==='finished'
        ?Math.min(prev.best??Infinity,report.elapsed):prev.best});
      setScreen('results');setModal(null);
    });
    if(!started)return false;
    heldInput.current.clear();combatHeld.current.clear();
    audio.current?.unlock();
    setPractice(prev=>{
      const same=prev?.entry===entry&&prev.sector===sector;
      return {entry,sector,attempts:same?prev.attempts+1:1,best:same?prev.best:undefined};
    });
    setModal(null);setHud(null);setScreen('race');
    return true;
  };
  const exitPractice=()=>{
    engine.current?.endSectorPractice();
    heldInput.current.clear();combatHeld.current.clear();
    audio.current?.silence();
    setPractice(null);setHud(null);setModal(null);setScreen('results');
  };
  const watchReplay=()=>{
    const clip=result?.localHighlights?.replay,view=engine.current;
    if(!clip||!view||watchingReplay)return;
    if(view.playLocalReplay(clip,()=>{setWatchingReplay(false);setDriverReplay(false);}))setWatchingReplay(true);
  };
  const startSprint=async()=>{
    regular.current=false;
    if(!loaded||error||busy||mode!=='ai'||roomRef.current||sessionRef.current||!engine.current)return;
    const from=screenRef.current;
    const view=engine.current;
    setBusy(true);setSprintError('');setWatchingReplay(false);
    try{
      // Resolve the city routes only on explicit entry, not during normal lobby load.
      const {loadAliDemiAstirSprint}=await import('./aliDemiAstirSprint.mjs');
      const event=loadAliDemiAstirSprint();
      if(!mounted.current||screenRef.current!==from||roomRef.current||sessionRef.current||engine.current!==view)return;
      if(!event)throw new Error('The city sprint route is not available.');
      heldInput.current.clear();combatHeld.current.clear();
      audio.current?.unlock();
      view.startBranchSprint(event.routes);
      view.setDrivingLine(lineMode);
      done.current=false;raceCup.current=null;pendingBattle.current=undefined;
      setReward(0);setResult(null);setHud(null);setModal(null);
      setCaptainDuel(false);setBattleEvent(undefined);setBattleXp(0);setBattlePassed(false);
      setSprintActive(true);setScreen('race');
    }catch{
      if(mounted.current&&engine.current===view&&screenRef.current===from){
        view.showGarage();
        setSprintError('The city sprint could not start. Try again.');
      }
    }finally{if(mounted.current)setBusy(false);}
  };
  const driver=hud?.racers?.find(r=>r.id===hud.playerId);
  const cooldown=recoveryWait(driver,hud?.time);
  const canRecover=!!driver&&!modal&&!hud?.countdown&&!driver.finished&&!driver.retired&&!driver.waterRecovery&&!cooldown;
  const copy = async () => {
    if (!room) return;
    try {
      await navigator.clipboard.writeText(room.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setNotice(`Share this room code: ${room.code}`);
    }
  };
  const changeVehicle = (direction: number) => {
    if (!loaded || room || busy || screen !== 'lobby') return;
    slideDirection.current = direction;
    setKartId(
      (current) =>
        KARTS[
          (KARTS.findIndex((k) => k.id === current) +
            direction +
            KARTS.length) %
            KARTS.length
        ].id
    );
  };
  const selectedFormat = room?.raceFormat || raceFormat;
  const showPickups = stage?.theme !== 'Rain'&&!sprintActive&&!practice&&!hud?.freeRoam&&!hud?.rivalRun;
  const me = room?.players.find((p) => p.id === session?.playerId),
    host = room?.hostId === session?.playerId,
    finishedMe = result?.racers.find((r) => r.id === result.playerId),
    place = result
      ? result.racers.findIndex((r) => r.id === result.playerId) + 1
      : 0;
  const firstMission=firstBattleEvent(FIRST_BATTLE_MISSION_ID,FIRST_BATTLE_COURSE_ID);
  const driftMission=secondBattleEvent(DRIFT_BATTLE_MISSION_ID,FIRST_BATTLE_COURSE_ID);
  const driftTarget=driftMission?.criteria.minDriftPoints??0;
  const driftEvent=battleEvent===DRIFT_BATTLE_MISSION_ID;
  const driftHint=driftEvent&&hud&&!hud.countdown
    ? (hud.battleDriftPoints??0)>=driftTarget?'FINISH LAPS':hud.battleDriftHint
    : '';
  const driftComplete=battleProgress.completedMissionIds.includes(DRIFT_BATTLE_MISSION_ID);
  const currentBattleComplete=driftEvent?driftComplete:battleProgress.completedMissionIds.includes(FIRST_BATTLE_MISSION_ID);
  const battleComplete=battleProgress.completedMissionIds.includes(FIRST_BATTLE_MISSION_ID);
  const duelResult=result?.captainDuel&&!result.online;
  const duelOutcome=duelResult?captainDuelOutcome(finishedMe,result?.racers.find(r=>r.id===CAPTAIN_ID)):null;
  const rankedTrial = !!(session && result?.timeTrial && finishedMe && Number.isFinite(bestTrialLap(finishedMe)));
  return (
    <div
      className={`kr-app rr-remake kr-${screen}`}
      onPointerDownCapture={(e) => {
        audio.current?.unlock();
        if (screen !== 'lobby' || !loaded || room || busy || modal) return;
        if (
          (e.target as HTMLElement).closest(
            'button, a, input, select, summary, textarea, [role="dialog"]'
          )
        )
          return;
        swipeStart.current = {
          x: e.clientX,
          y: e.clientY,
          pointer: e.pointerId
        };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerUp={(e) => {
        const start = swipeStart.current;
        swipeStart.current = null;
        if (!start || start.pointer !== e.pointerId) return;
        const dx = e.clientX - start.x,
          dy = e.clientY - start.y;
        if (Math.abs(dx) >= 40 && Math.abs(dx) > Math.abs(dy) * 1.3)
          changeVehicle(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => {
        swipeStart.current = null;
      }}
      onLostPointerCapture={() => {
        swipeStart.current = null;
      }}
    >
      <div ref={canvas} className="kr-canvas" />
      <a
        className="kr-map-credit"
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noreferrer"
      >
        © OpenStreetMap contributors
      </a>
      {screen === 'lobby' && (
        <>
          <div className="kr-vignette" />
          <header className="kr-header">
            <button
              className="kr-brand"
              onClick={onExit || (() => setMode('ai'))}
              aria-label={exitLabel ?? 'Return to games'}
            >
              <ArrowLeft size={18} aria-hidden/>
              {exitLabel ? <span>{exitLabel}</span> : <span>RACING <em>ROYAL</em><small>TONPLAYGRAM · TIRANA</small></span>}
            </button>
            <div className="kr-header-actions">
              <span className="kr-wallet">
                <Trophy size={16} />
                <b>{career.credits}</b>
                <small>CR</small>
              </span>
              <button
                className="kr-icon"
                onClick={() => setModal('settings')}
                aria-label="Game settings"
              >
                <Settings2 size={19} />
              </button>
            </div>
          </header>
          <main className="kr-lobby-layout">
            <h1 className="rr-garage-heading">Tirana Racing Streets</h1>
            <div className="rr-showcase" aria-hidden="true" />
            <section className="rr-kart-picker" aria-label="Choose your kart">
              <div className="rr-kart-title">
                <button className="kr-icon" aria-label="Previous kart" disabled={!loaded || !!room || busy} onClick={()=>changeVehicle(-1)}><ChevronLeft/></button>
                <div><span className="kr-label">KART {KARTS.findIndex(k=>k.id===kartId)+1} / {KARTS.length}</span><h2>{KARTS.find(k=>k.id===kartId)?.name}</h2><p>{KARTS.find(k=>k.id===kartId)?.detail}</p></div>
                <button className="kr-icon" aria-label="Next kart" disabled={!loaded || !!room || busy} onClick={()=>changeVehicle(1)}><ChevronRight/></button>
              </div>
              <div className="rr-kart-bottom">
                <div className="kr-swatches">{COLORS.slice(0,5).map((c,i)=><button key={c} aria-label={`Select ${['lime','blue','pink','violet','orange'][i]} paint`} aria-pressed={paint===i} className={paint===i?'active':''} style={{'--swatch':c} as React.CSSProperties} onClick={()=>setPaint(i)}/>)}</div>
                <div className="rr-stats"><span>SPEED <b>{Math.round((KARTS.find(k=>k.id===kartId)?.speed||1)*100)}</b></span><span>GRIP <b>{Math.round((KARTS.find(k=>k.id===kartId)?.handling||1)*100)}</b></span></div>
              </div>
            </section>
            <section className="kr-controls-panel">
              {(onCareer || mode==='ai') && <div className="rr-feature">
                {mode==='ai' && <CupEntry rounds={cup} disabled={!!room || !!session || busy} open={()=>setModal('cup')}/>}
                {onCareer && <button className="rr-series" disabled={!!room || !!session || busy} onClick={() => {
                  if (!busy && !sessionRef.current && !roomRef.current) onCareer();
                }}><Flag size={20} aria-hidden/><span>CAREER <small>· Street series</small></span></button>}
              </div>}
              <div className="kr-mode-list" aria-label="Race mode">
                {modes.map((m) => (
                  <button
                    className={`kr-mode ${mode === m.id ? 'active' : ''}`}
                    aria-pressed={mode === m.id}
                    disabled={
                      !!room || busy || (m.id === 'online' && !getSocket)
                    }
                    key={m.id}
                    onClick={() => {
                      setMode(m.id);
                      setNotice('');
                    }}
                  >
                    <m.icon size={21} />
                    <span>
                      <b>{m.title}</b>
                      <small>
                        {m.id === 'online' && !getSocket
                          ? 'In TonPlaygram'
                          : m.sub}
                      </small>
                    </span>
                    {mode === m.id && <Check className="kr-tick" size={13} />}
                  </button>
                ))}
              </div>
              {mode === 'ai' && selectedFormat !== 'championship' && (
                <div className="kr-options">
                  <div className="kr-track-selector">
                    <RacingAtlas track={makeTrack(trackId)}>
                      <CircuitMap id={trackId} />
                    </RacingAtlas>
                    <div>
                      <span className="kr-label">CIRCUIT {String(TRACKS.indexOf(track)+1).padStart(2,'0')} · {(track.surface||'Asphalt').toUpperCase()}</span>
                      <h3>{track.name}</h3>
                      <p>
                        {(makeTrack(trackId).length / 1000).toFixed(2)} km{' '}
                        <span>·</span> 3 laps
                      </p>
                      {entry?.best && <p className="rr-track-pb">BEST LAP {formatTime(entry.best.time)}</p>}
                    </div>
                    <div className="kr-track-arrows">
                      {[-1, 1].map((d) => (
                        <button
                          key={d}
                          className="kr-icon"
                          aria-label={
                            d < 0 ? 'Previous circuit' : 'Next circuit'
                          }
                          onClick={() =>
                            setTrackId(
                              TRACKS[
                                (TRACKS.findIndex((t) => t.id === trackId) +
                                  d +
                                  TRACKS.length) %
                                  TRACKS.length
                              ].id
                            )
                          }
                        >
                          {d < 0 ? (
                            <ChevronLeft size={20} />
                          ) : (
                            <ChevronRight size={20} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                  <CircuitTools track={track} entry={entry} weather={roadWeather} count={TRACKS.length}
                    browse={()=>setModal('circuits')} toggle={()=>setRoadWeather(roadWeather==='rain'?'dry':'rain')}/>

                </div>
              )}
              {mode === 'online' && (
                <div className="kr-options kr-online">
                  {!room && selectedFormat !== 'championship' && (
                    <label className="kr-circuit-choice">
                      Tirana circuit
                      <select
                        className="kr-input"
                        aria-label="Online racing circuit"
                        value={trackId}
                        disabled={busy}
                        onChange={(e) => setTrackId(e.target.value)}
                      >
                        {TRACKS.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!room && renderOnlineLobby && selectedFormat==='race' && <div className="kr-row" aria-label="Online race entry">
                    <button className="kr-secondary" aria-pressed={onlineEntry==='free'} onClick={()=>setOnlineEntry('free')}>FREE ROOMS</button>
                    <button className="kr-secondary" aria-pressed={onlineEntry==='tpg'} onClick={()=>setOnlineEntry('tpg')}>TPG RACES</button>
                  </div>}
                  {!room ? (
                    renderOnlineLobby && onlineEntry==='tpg' && selectedFormat==='race' ? (
                      renderOnlineLobby({
                        onMatched: joinMatch,
                        trackId,
                        playerName,
                        loaded: loaded && !error,
                        onResume: () => roomAction('resume'),
                        canResume: resume
                      })
                    ) : (
                      <>
                        <div className="kr-section-line">
                          <span className="kr-label">
                            2–6 PLAYERS · FREE RACING
                          </span>
                          <Wifi size={16} />
                        </div>
                        <input
                          className="kr-input"
                          aria-label="Racer name"
                          value={name}
                          maxLength={18}
                          onChange={(e) => setName(e.target.value)}
                          placeholder="Your racer name"
                        />
                        <div className="kr-row">
                          <button
                            className="kr-secondary"
                            disabled={busy}
                            onClick={() => roomAction('quick')}
                          >
                            Quick match
                          </button>
                          <button
                            className="kr-secondary"
                            disabled={busy}
                            onClick={() => roomAction('create')}
                          >
                            Create room
                          </button>
                        </div>
                        <div className="kr-row">
                          <input
                            className="kr-input kr-code"
                            value={code}
                            maxLength={6}
                            onChange={(e) =>
                              setCode(
                                e.target.value
                                  .replace(/[^a-f0-9]/gi, '')
                                  .toUpperCase()
                              )
                            }
                            aria-label="Six-character room code"
                            placeholder="ROOM CODE"
                          />
                          <button
                            className="kr-secondary"
                            disabled={busy || code.length !== 6}
                            onClick={() => roomAction('join')}
                          >
                            Join <ArrowRight size={16} />
                          </button>
                        </div>
                        {resume && (
                          <button
                            className="kr-text"
                            disabled={busy}
                            onClick={() => roomAction('resume')}
                          >
                            Reconnect to previous room
                          </button>
                        )}
                      </>
                    )
                  ) : (
                    <>
                      <div className="kr-section-line">
                        <span className="kr-label">
                          {room.tableId
                            ? `${room.stake?.toLocaleString()} TPG RACE`
                            : room.public
                              ? 'PUBLIC ROOM'
                              : 'PRIVATE ROOM'}
                        </span>
                        <button className="kr-copy" onClick={copy}>
                          <b>
                            {room.tableId
                              ? room.code.slice(-8).toUpperCase()
                              : room.code}
                          </b>
                          {copied ? <Check size={15} /> : <Copy size={15} />}
                        </button>
                      </div>
                      <div className="kr-room-players">
                        {room.players.map((p, i) => (
                          <div key={p.id}>
                            <span style={{ color: COLORS[i] }}>
                              {String(i + 1).padStart(2, '0')}
                            </span>
                            <b>
                              {p.name}
                              {p.id === session?.playerId ? ' (you)' : ''}
                            </b>
                            <small className={p.ready ? 'ready' : ''}>
                              {!p.connected
                                ? 'Reconnecting'
                                : p.ready
                                  ? 'Ready'
                                  : 'Not ready'}
                            </small>
                          </div>
                        ))}
                      </div>
                      <div className="kr-room-bottom">
                        <span>
                          {room.raceFormat==='trial'?'TIME TRIAL · ':room.raceFormat==='combat'?'COMBAT · ':room.raceFormat==='championship'?'CUP · ':''}{room.players.length}/
                          {room.tableId ? room.players.length : 6} ·{' '}
                          {TRACKS.find((t) => t.id === normalizeTrack(room.trackId))?.name}
                        </span>
                        <button className="kr-text" onClick={leave}>
                          Leave
                        </button>
                      </div>
                      <p className="kr-room-note">
                        {room.tableId
                          ? room.status === 'finished'
                            ? 'Return to the lobby to queue for another race.'
                            : 'Grid reserved. The countdown starts when every racer joins.'
                          : room.raceFormat==='trial' ? 'Fastest valid lap wins. Everyone must be ready. No kart collisions.' : 'Empty seats fill with AI. Everyone must be ready.'}
                      </p>
                      {!room.tableId && (
                        <button
                          className="kr-secondary kr-full"
                          disabled={busy}
                          onClick={() =>
                            updateRoom('ready', { ready: !me?.ready })
                          }
                        >
                          {me?.ready ? (
                            <>
                              <Check size={17} /> You’re ready
                            </>
                          ) : (
                            'Ready to race'
                          )}
                        </button>
                      )}
                    </>
                  )}
                  {notice && (
                    <p className="kr-notice" role="status">
                      {notice}
                    </p>
                  )}
                </div>
              )}
              {mode !== 'online' ? (
                <button
                  className="kr-start rr-local-launch"
                  disabled={!loaded || !!error || busy}
                  onClick={()=>start()}
                >
                  <Flag size={23} />
                  <span>
                    {!loaded
                      ? 'LOADING YOUR KART…'
                      : selectedFormat === 'trial' ? 'CHASE YOUR BEST'
                      : selectedFormat === 'combat' ? 'START COMBAT RACE'
                      : selectedFormat === 'championship'
                        ? 'RACE FOR THE CUP'
                        : 'LET’S RACE'}
                  </span>
                  <ArrowRight size={23} />
                </button>
              ) : (
                room &&
                !room.tableId && (
                  <button
                    className="kr-start"
                    disabled={
                      busy ||
                      !host ||
                      room.players.length < 2 ||
                      room.players.some((p) => !p.ready || !p.connected) ||
                      !loaded
                    }
                    onClick={() => {
                      audio.current?.unlock();
                      updateRoom('start');
                    }}
                  >
                    <Flag size={23} />
                    <span>{host ? 'START RACE' : 'WAITING FOR HOST'}</span>
                    <ArrowRight size={23} />
                  </button>
                )
              )}
              {mode==='ai' && selectedFormat!=='championship' && <details className="rr-fold">
                    <summary>Racing line &amp; lap ghost</summary>
                    <DrivingLineControl mode={lineMode} select={selectLine}/>
                  <button type="button" className="rr-ghost-switch" aria-pressed={lapGhost}
                    aria-label="Personal lap ghost" aria-describedby="rr-ghost-help"
                    onClick={()=>{
                      setLapGhost(!lapGhost);
                      try { localStorage.setItem('racingRoyal.lapGhost',lapGhost?'off':'on'); } catch {}
                    }}>
                    <Ghost size={19} aria-hidden/>
                    <span>Lap ghost<small id="rr-ghost-help">Chase your best, replay laps and practise sectors.</small></span>
                    <b>{lapGhost?'ON':'OFF'}</b>
                  </button>
                  </details>}
              {mode==='ai' && selectedFormat==='race' && <details className="rr-fold rr-events">
                <summary>Duels, city sprints &amp; battle races</summary>
                <button className="kr-secondary kr-captain-launch rr-rush-launch"
                  disabled={!loaded||!!error||!!room||!!session||busy} onClick={()=>start({rush:true})}>
                  <Rocket size={20} aria-hidden/><span><b>ROCKET RUSH</b>
                    <small>{track.name} · Land {RUSH.goal} hits and reach the podium. Shoot ahead or behind. Pass a kart you hit for turbo.</small>
                  </span><ArrowRight size={17} aria-hidden/>
                </button>
              {mode==='ai'&&selectedFormat==='race'&&<button className="kr-secondary kr-captain-launch"
                disabled={!loaded||!!error||!!room||!!session||busy} onClick={()=>start({duel:true})}>
                <Trophy size={18} aria-hidden="true"/><span><b>ALI DEMI CAPTAIN DUEL</b>
                <small>1 vs 1 · Selected circuit · No credits or records</small></span><ArrowRight size={17} aria-hidden="true"/>
              </button>}
              {mode==='ai'&&selectedFormat==='race'&&<button className="kr-secondary kr-captain-launch kr-rival-launch"
                disabled={!loaded||!!error||!!room||!!session||busy} onClick={()=>start({rivalRun:true})}>
                <Trophy size={18} aria-hidden="true"/><span><b>TIRANA · RIVAL RUN</b>
                <small>Clean overtakes earn boost · Selected circuit · No stakes</small></span><ArrowRight size={17} aria-hidden="true"/>
              </button>}
              {mode==='ai'&&selectedFormat==='race'&&<button className="kr-secondary kr-captain-launch"
                disabled={!loaded||!!error||!!room||!!session||busy} onClick={()=>start({night:true})}>
                <Flag size={18} aria-hidden="true"/><span><b>LANA · NIGHT RACE</b>
                <small>5 rivals, 3 driving styles · No fees or records</small></span><ArrowRight size={17} aria-hidden="true"/>
              </button>}
              {mode==='ai'&&selectedFormat==='race'&&!room&&!session&&<fieldset>
                <legend>ALI DEMI → ASTIR · CITY SPRINT</legend>
                <p>Five rivals · Choose the route in the city</p>
                <LocalRaceChallengePanel weekly={readLocalRaceHighlights()}/>
                <button className="kr-secondary kr-captain-launch" disabled={!loaded||!!error||busy} onClick={startSprint}>
                  <Flag size={18} aria-hidden="true"/><span><b>START CITY SPRINT</b><small>Two branches · No entry fee</small></span><ArrowRight size={17} aria-hidden="true"/>
                </button>
                {sprintError&&<p className="kr-notice" role="alert">{sprintError}</p>}
              </fieldset>}
              {mode==='ai'&&selectedFormat==='race'&&firstMission&&TRACKS.some(t=>t.id===FIRST_BATTLE_COURSE_ID)&&
                <button className="kr-secondary kr-captain-launch kr-battle-launch"
                  disabled={!loaded||!!error||!!room||!!session||busy} onClick={()=>start({battle:FIRST_BATTLE_MISSION_ID})}>
                  <Flag size={18} aria-hidden="true"/><span><b>BATTLE CAREER · VIJA E PARË</b>
                  <small>Brryli · Top 3 of 6 · {battleComplete?`Completed · ${battleProgress.xp} XP`:`${firstMission.xpAward} local XP · No entry fee`}</small></span>
                  <ArrowRight size={17} aria-hidden="true"/>
                </button>}
              {mode==='ai'&&selectedFormat==='race'&&driftMission&&TRACKS.some(t=>t.id===FIRST_BATTLE_COURSE_ID)&&
                <button className="kr-secondary kr-captain-launch kr-battle-drift-launch"
                  disabled={!battleComplete||!loaded||!!error||!!room||!!session||busy} onClick={()=>start({battle:DRIFT_BATTLE_MISSION_ID})}>
                  <Flag size={18} aria-hidden="true"/><span><b>BATTLE CAREER · KTHESA TE URA</b>
                  <small>{!battleComplete?'Complete Vija e parë to unlock':`Brryli · ${driftTarget} drift points · ${driftComplete?'Completed':`${driftMission.xpAward} local XP`}`}</small></span>
                  <ArrowRight size={17} aria-hidden="true"/>
                </button>}
              </details>}
              <div className="kr-panel-footer">
                <span>
                  {selectedFormat === 'championship'
                    ? 'Progress saved on this device'
                    : mode === 'online'
                      ? renderOnlineLobby && onlineEntry==='tpg' && selectedFormat==='race'
                        ? 'TPG races · Shared Royal matchmaking'
                        : 'Live races · No entry fee'
                      : 'Touch & keyboard'}
                </span>
                <button onClick={() => setModal('help')}>
                  How to play <b>?</b>
                </button>
              </div>
            </section>
            <div className="kr-garage-bottom">
              <span>{TRACKS.length} CIRCUITS · {KARTS.length} KARTS. ONE TIRANA.</span>
              <span>EST. TONPLAYGRAM</span>
            </div>
          </main>
        </>
      )}
      {screen === 'race' && (
        <div className={`rr-race-ui${hud?.combat?" rr-race-ui--combat":""}${practice?" rr-practice-ui":""}`}>
          <div className="rr-race-top">
            {practice?<><div className="rr-place"><b>S{practice.sector}</b><span><small>RUN {practice.attempts}</small></span></div>
            <div className="rr-lap"><span>PRACTICE</span>
              <time>{formatTime(hud?.practice?.elapsed??0)}</time>
              <small>GHOST {formatTime(practice.entry.ghost.sectors[practice.sector-1])}</small>
            </div></>:<>
            {sprintActive?<div className="rr-place"><b>{hud?.position||1}</b><span>/{hud?.racers.length||6}<small>POSITION</small></span></div>:<div className="rr-place"><b>{hud?.position || 1}</b><span>/{hud?.racers.length || (captainDuel?2:6)}<small>{driftEvent?`DRIFT ${hud?.battleDriftPoints??0}/${driftTarget}`:battleEvent?'BATTLE CAREER':captainDuel?'CAPTAIN DUEL':hud?.timeTrial?'TIME TRIAL':'POSITION'}</small></span></div>}
            <div className="rr-lap"><span>{stage?<>CUP <b>{(cupStage??0)+1}</b> / 3</>:sprintActive?'TO ASTIR':<>LAP <b>{hud?.lap || 1}</b> / 3</>}</span><time aria-label="Current lap time">{formatTime(hud?.lapTime || 0)}</time>
              {driftHint?<small className="rr-drift-hint" data-gain={driftHint==='SCORING'}>{driftHint}</small>
                :hud?.lapGhost?<small className="rr-lap-ghost">
                <Ghost size={11} aria-hidden/> {hud.personalBest?'GHOST '+formatTime(hud.personalBest)
                  :hud.telemetry?.valid===false?'NO RECORD':hud.lap===1&&hud.countdown?'LAP GHOST':'RECORDING'}
              </small>:!!hud?.bestLap && <small>BEST {formatTime(hud.bestLap)}</small>}
            </div>
            </>}
            <button className="kr-icon" aria-label="Pause menu" onClick={()=>setModal('pause')}><Pause size={22}/></button>
          </div>
          <div className="rr-map">{sprintActive?<SprintMap frame={hud}/>:<CircuitMap id={stage?.id??trackId} frame={hud}/>}</div>
          <button className="rr-camera" aria-label={`Switch to ${cameraMode==='driver'?'chase':'driver'} camera`} onClick={()=>setCameraMode(v=>v==='driver'?'chase':'driver')}><Camera size={18}/></button>
          <button type="button" className="rr-recover" aria-label={practice?'End sector attempt':'Recover kart on track'} aria-keyshortcuts="T"
            disabled={!canRecover} title={practice?'End sector attempt':sprintActive?'Return to the last checkpoint':'Recover kart · invalidates the current lap'}
            onClick={()=>{audio.current?.unlock();engine.current?.queueRecovery();}}>
            {cooldown>0?<span>{(Math.ceil(cooldown*10)/10).toFixed(1)}</span>:<RotateCcw size={18}/>}
          </button>
          {!modal&&!session&&!hud?.combat&&<RearView onLook={active=>engine.current?.setRearView(active)}/>}
          {sprintActive&&<RouteReadout frame={hud}/>}
          {hud?.nightShowdown==='ahead'&&<p className="rr-showdown-call" role="status">FINAL LAP · BOOST GATE AHEAD</p>}
          {(hud?.countdown || 0)>0 && <div className="rr-countdown" data-launch={hud?.gridLaunch||undefined} role="status"><div className="rr-start-lights" aria-hidden="true">{[3,2,1].map(n=><i key={n} className={hud!.countdown<=n?'on':''}/>)}</div><span>{stage?stage.name:'READY TO RACE'}</span><b>{hud!.countdown}</b>{hud?.gridLaunch?<p className="rr-grid-instruction">{hud.gridLaunch==='waiting'?'Press and hold GAS when the counter shows 1.':hud.gridLaunch==='staged'?'READY · KEEP HOLDING GAS':hud.gridLaunch==='release'?'For a clean launch, release and press GAS again.':'PRESS AND HOLD GAS NOW'}</p>:practice?<p>Follow the cyan arrows. Amber marks a slower section.<br/>Beat your ghost to the gate.</p>
            :driftEvent?<p>Hold DRIFT as you turn at {Math.ceil(DRIFT_MIN_SPEED*3.6)}+ km/h.<br/>Earn {driftTarget} points over 3 laps.</p>
            :<p>Slide from GAS to BRAKE. Coast in the middle.<br/>Slide the stick up to drift or GAS up to boost. {sprintActive?'Choose a route at Karl Topia.':''}</p>}</div>}
          {hud?.gridLaunch==='clean'&&<div className="rr-grid-go" role="status"><strong>CLEAN LAUNCH</strong><span>EXTRA GRIP OFF THE LINE</span></div>}
          {notice && <div className="rr-notice" role="status"><WifiOff size={16}/>{notice}</div>}
          <div className="rr-speed" data-power={hud?.turbo||driver?.boosting?'boost':driver?.braking?'brake':undefined}><b>{hud?.reversing&&<small>R </small>}{Math.round(Math.abs(hud?.speed||0)*3.6)}</b><span>KM/H</span><RaceRevBar frame={hud}/></div>
          {practice&&hud?.practice&&!hud.countdown&&<SectorHud live={hud.practice}/>}
          {!practice&&radar&&!sprintActive&&!notice&&<KartRadar frame={hud}/>}
          {!practice&&!sprintActive&&!hud?.combat&&<RaceTelemetryHud frame={hud} benchmark={regular.current&&!session?entry?.best:null}/>}
          {hud?.combat&&<>
            <div className="rr-combat-hud" aria-label="Combat status"><strong>COMBAT RACE</strong><span>{Math.ceil(hud.health)}% CONDITION · {hud.combat.player.kills} DISABLED · {hud.combat.player.score} PTS</span><span>{hud.combat.player.reload>0?`RELOAD ${hud.combat.player.reload.toFixed(1)}s`:`AMMO ${hud.combat.player.ammo} / ${hud.combat.player.reserve}`}</span>{hud.combat.warnings.some(w=>w.targetId===hud.playerId)&&<span className="rr-incoming">INCOMING · STEER CLEAR OR SHIELD</span>}</div>
            <CombatControls disabled={!!modal} reloading={hud.combat.player.reload>0} shield={hud.combat.player.shield} shieldActive={hud.combat.player.shieldActive} pulseCooldown={hud.combat.player.pulseCooldown} disrupted={hud.combat.player.disrupted>0}
              hold={(id,key,value)=>{if(modalRef.current)return;audio.current?.unlock();if(key==='pulse'){if(value===true)engine.current?.queueCombatPulse();return;}if(key==='reload'){combatHeld.current.hold(id,'reload',value);if(value===true)engine.current?.queueCombatReload();}else heldInput.current.hold(id,key,value);if(engine.current){Object.assign(engine.current.input,heldInput.current.read());engine.current.combatInput.reload=combatHeld.current.read().reload;}}}
              release={id=>{heldInput.current.release(id);combatHeld.current.release(id);if(engine.current){Object.assign(engine.current.input,heldInput.current.read());engine.current.combatInput.reload=combatHeld.current.read().reload;}}}/>
          </>}
          <KartControls rush={hud?.rush} steeringProfile={steering} showPickups={showPickups} raceItem={hud?.raceItem} itemShield={hud?.itemShield} tireDamage={hud?.tireDamage} raceItemCues={hud?.raceItemCues} boost={hud?.boost||0} drifting={hud?.drifting} driftCharge={hud?.driftCharge} turbo={hud?.turbo} boostEvent={hud?.boostEvent} reversing={hud?.reversing} disabled={!!modal}
            hold={(id,key,value)=>{
              if(modalRef.current)return;
              audio.current?.unlock();
              if(engine.current?.inRocketRush&&(key==='useItem'||key==='shootBack'||key==='shield')){
                if(value===true)engine.current.queueRushTap(key);
                return;
              }
              heldInput.current.hold(id,key,value);if(engine.current)Object.assign(engine.current.input,heldInput.current.read());}}
            release={id=>{heldInput.current.release(id);if(engine.current)Object.assign(engine.current.input,heldInput.current.read());}}/>
          <div className="rr-key-hint">{practice?'↑ GAS · ← → STEER · SPACE DRIFT · SHIFT BOOST · ↓ BRAKE · T END RUN':hud?.rush?'E FRONT · B BACK · V LOOK BACK · Q SHIELD · ↑ GAS · ← → STEER':hud?.combat?'F FIRE · Q SHIELD · R RELOAD · E EMP · ↑ GAS · ← → STEER':!showPickups?'↑ GAS · ← → STEER · SPACE DRIFT · SHIFT BOOST · ↓ BRAKE · T RECOVER':'↑ GAS · ← → STEER · SPACE DRIFT · SHIFT BOOST · E USE PICKUP · HOLD ↓ BRAKE / REVERSE'}</div>
        </div>
      )}
      {screen==='results'&&watchingReplay&&<aside className="rr-branch-replay" aria-label="Finish replay">
        FINAL PASS
        <button type="button" aria-pressed={driverReplay} onClick={()=>{
          engine.current?.setRearView(!driverReplay);setDriverReplay(!driverReplay);
        }}>Driver cam</button>
        <button onClick={()=>engine.current?.stopLocalReplay()} type="button">Stop replay</button>
      </aside>}
      {screen==='results'&&practice?.report&&<PracticeReport attempt={practice} start={practiceSector} back={exitPractice}/>}
      {screen === 'results' && result && !watchingReplay && !practice && (
        <div className="kr-results-backdrop">
          {stage ? <CupFinish rounds={cup} result={result} saved={saved} launch={startCup} leave={garage}/> :
          <section className="kr-results">
            <div className="kr-eyebrow">
              <Flag size={16} /> {result.rush?'ROCKET RUSH':result.rivalRun?'TIRANA · RIVAL RUN':result.openSprint?'ALI DEMI → ASTIR':result.nightBoulevard?'LANA · NIGHT RACE':duelResult?'ALI DEMI CAPTAIN DUEL':result.combat?'COMBAT RACE COMPLETE':result.timeTrial?'TIME TRIAL COMPLETE':'RACE COMPLETE'}
            </div>
            <div className="kr-finish-place">
              {result.openSprint?(finishedMe?.finished?String(place).padStart(2,'0'):'DNF'):duelOutcome==='tie'?'TIE':result.timeTrial && !session?'TT':finishedMe?.finished || rankedTrial ? String(place).padStart(2, '0') : 'DNF'}
              <span>
                {result.openSprint?'BRANCH CITY SPRINT':battleEvent?(battlePassed?(driftEvent?'KTHESA TE URA COMPLETE.':'VIJA E PARË COMPLETE.'):currentBattleComplete?'BATTLE CAREER REPLAY.':driftEvent?'DRIFT GOAL NOT MET.':'REACH THE PODIUM.'):duelOutcome?(duelOutcome==='win'?'VICTORY':duelOutcome==='loss'?'CAPTAIN WINS':duelOutcome==='tie'?'DEAD HEAT':'DUEL UNFINISHED'):result.timeTrial?(session?'FASTEST LAP CHALLENGE':'PERSONAL BEST CHALLENGE'):finishedMe?.finished
                  ? place === 1
                    ? 'VICTORY'
                    : 'FINISH POSITION'
                  : finishedMe?.retired
                    ? 'KART RETIRED'
                    : 'RACE ENDED'}
              </span>
            </div>
            <h2>
              {result.openSprint?(finishedMe?.finished?'ASTIR REACHED.':'TRY THE ROUTE AGAIN.'):duelOutcome?(duelOutcome==='win'?'CAPTAIN BEATEN.':duelOutcome==='tie'?'SIDE BY SIDE.':duelOutcome==='loss'?'THE CAPTAIN TAKES IT.':'TRY THE DUEL AGAIN.'):result.timeTrial?(session ? (finishedMe && Number.isFinite(bestTrialLap(finishedMe)) ? (place===1?'FASTEST LAP.':'YOUR NEXT LAP AWAITS.') : 'NO VALID LAP RECORDED.') : result.newBest?'A NEW BENCHMARK.':'FIND YOUR NEXT TENTH.') : place === 1 && finishedMe?.finished
                ? 'THE STREETS ARE YOURS.'
                : 'ONE MORE LAP? ONE MORE RACE.'}
            </h2>
            <p>
              {result.openSprint?openSprintChoice(result.openSprint.route??'')?.label??'Branch undecided':TRACKS.find((t) => t.id === normalizeTrack(result.trackId))?.name} ·{' '}
              {formatTime(finishedMe?.finishTime || result.elapsed)}
            </p>
            {result.rush&&<div className="rr-rush-score" role="status">
              <strong>{finishedMe?.finished&&place<=3&&result.rush.hits>=RUSH.goal?'CHALLENGE COMPLETE':'TARGET · '+RUSH.goal+' HITS + PODIUM'}</strong>
              <span>{result.rush.hits} hits / {result.rush.shots} fired · {result.rush.blocks} blocked · {result.rush.perfects} perfect</span>
              <span>Rear hits · {result.rush.rearHits} / {result.rush.rearShots} · Turbo passes · {result.rush.passes}</span>
            </div>}
            {result.rivalRun&&<p className="kr-notice" role="status">{result.rivalRun.medal?result.rivalRun.medal.toUpperCase()+' MEDAL · ':''}{result.rivalRun.passes} clean overtakes. Three distinct rivals and a podium finish earn gold. No credits or records saved.</p>}
            {result.nightBoulevard&&<p className="kr-notice">Watch for rivals taking the inside or saving boost for the straight. No credits or records saved.</p>}
            {duelResult&&<p className="kr-notice">Solo practice against {CAPTAIN_NAME}. No credits, stakes or career record.</p>}
            {battleEvent&&<p className="kr-notice" role="status">
              {driftEvent&&`Drift points: ${result.battleDriftPoints??0}/${driftTarget}. `}{battleXp>0?`+${battleXp} Battle XP saved on this device.`:!saved?'Battle XP could not be saved.':currentBattleComplete?'Already completed. Replays do not award extra XP.':driftEvent?`Finish all 3 laps. Start drifting before you slow down for the turn.`:'Finish in the top three at Brryli to earn Battle XP.'}
            </p>}
            {result.openSprint
              ? <p>{result.openSprint.current} / {result.openSprint.total} checkpoints · Local race</p>
              : <RaceDebrief result={result}/>}
            {result.lapGhost && !session && !result.online && result.recordedLaps?.some(entry=>entry.lap>0) &&
              <LapReplay onPractice={practiceSector} entries={result.recordedLaps} circuit={track.name}/>}
            {!!finishedMe?.telemetry&&!result.online&&!result.openSprint&&!result.combat&&
              <SectorReport timing={finishedMe.telemetry} score={score} stored={stored}/>}
            {result.localHighlights&&<LocalRaceHighlightPanel result={result.localHighlights} onWatch={watchReplay}/>}
            {result.openSprint&&sprintError&&<p className="kr-notice" role="alert">{sprintError}</p>}
            {result.combat&&<div className="rr-action-summary"><b>{result.combat.player.kills} rival karts disabled · {result.combat.player.hits} hits · {result.combat.player.score||0} points</b><p>{result.combat.player.supplies||0} supply pickups collected. Combat races do not award championship credits or TPG.</p></div>}
            <div className="kr-result-table">
              {result.racers.map((r, i) => (
                <div
                  key={r.id}
                  className={r.id === result.playerId ? 'you' : ''}
                >
                  <span>{duelOutcome==='tie'?'T-1':String(i + 1).padStart(2, '0')}</span>
                  <b>{r.name}</b>
                  <small>
                    {r.ai ? 'AI' : r.id === result.playerId ? 'YOU' : 'PLAYER'}
                  </small>
                  <span>
                    {result.timeTrial && session ? (Number.isFinite(bestTrialLap(r)) ? formatTime(bestTrialLap(r)) : 'NO VALID LAP') : r.finished
                      ? formatTime(r.finishTime)
                      : r.disconnected
                        ? 'LEFT'
                        : session
                          ? 'DNF'
                          : `Lap ${Math.max(1, r.lap)}`}
                  </span>
                </div>
              ))}
            </div>
            {reward > 0 && (
              <div className="kr-reward">
                <Trophy size={20} /> CUP COMPLETE <b>+{reward} CR</b>
              </div>
            )}
            {!saved && (
              <p className="kr-notice">
                This browser could not save your progress.
              </p>
            )}
            {session ? (
              <>
                {room?.tableId ? (
                  <>
                    <p className="kr-notice" role="status">
                      {room.settlement?.status === 'paid'
                        ? room.settlement.winnerAccountId === session.playerId
                          ? `You won ${room.settlement.amount?.toLocaleString()} TPG. Your balance is updated.`
                          : 'The race winner received the TPG pot.'
                        : room.settlement?.status === 'refunded'
                          ? `${room.settlement.amount?.toLocaleString()} TPG refunded to each racer.`
                          : 'Confirming the TPG result…'}
                    </p>
                    <button className="kr-start" onClick={garage}>
                      BACK TO TPG LOBBY
                    </button>
                  </>
                ) : (
                  <button
                    className="kr-start"
                    disabled={!host || busy}
                    onClick={() => updateRoom('rematch')}
                  >
                    <RotateCcw size={20} />
                    {host ? 'REMATCH' : 'WAITING FOR HOST'}
                  </button>
                )}
                {!room?.tableId && (
                  <button className="kr-secondary kr-full" onClick={garage}>
                    Leave room
                  </button>
                )}
              </>
            ) : (
              <>
                <button className="kr-start" disabled={busy} onClick={()=>result.openSprint?startSprint():start({duel:!!duelResult,battle:battleEvent,night:result.nightBoulevard,rivalRun:!!result.rivalRun,rush:!!result.rush})}>
                  <RotateCcw size={20} /> {battleEvent?'RETRY BATTLE':duelResult?'REMATCH CAPTAIN':'RACE AGAIN'} <ArrowRight size={20} />
                </button>
                <button className="kr-secondary kr-full" disabled={busy} onClick={garage}>
                  <ArrowLeft size={17} /> BACK TO GARAGE
                </button>
              </>
            )}
          </section>}
        </div>
      )}
      {modal && (
        <div className="kr-modal-backdrop">
          <section
            className="kr-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              modal === 'cup' ? 'Tirana Cup' : modal === 'circuits' ? 'Circuits' : modal === 'settings'
                ? 'Game settings'
                : modal === 'help'
                  ? 'How to play'
                  : 'Pause menu'
            }
          >
            <button
              className="kr-icon kr-close"
              aria-label="Close menu"
              onClick={() => setModal(null)}
            >
              <X size={21} />
            </button>
            <div className="kr-eyebrow">TIRANA RACING STREETS</div>
            <h2>
              {modal === 'cup' ? 'Tirana Cup' : modal === 'circuits' ? 'Tirana circuits' : modal === 'settings'
                ? 'Race setup'
                : modal === 'help'
                  ? 'Find your racing line.'
                  : session
                    ? 'PIT MENU'
                    : 'TAKE A BREATHER.'}
            </h2>
            {modal==='cup' ?
              <CupBrief rounds={cup} launch={startCup} disabled={!loaded||!!error||busy}/>
              : modal==='circuits' ?
              <CircuitList tracks={TRACKS} id={trackId} book={book} weather={roadWeather}
                choose={id=>{setTrackId(id);setModal(null);}}/>
              : modal === 'settings' ? (
              <>
                <SteeringSetup mode={steering} select={selectSteering}/>
                <p>Precision softens small movements. Quick turns sooner. All settings have the same maximum steering angle.</p>
                <label className="kr-setting">
                  <span>Camera</span>
                  <select
                    value={cameraMode}
                    onChange={(e) =>
                      setCameraMode(e.target.value as CameraMode)
                    }
                  >
                    <option value="driver">Driver view</option>
                    <option value="chase">Chase view</option>
                  </select>
                </label>
                <label className="kr-setting">
                  <span>Graphics</span>
                  <select
                    value={quality}
                    onChange={(e) => setQuality(e.target.value as Quality)}
                  >
                    <option value="auto">Adaptive</option>
                    <option value="high">High resolution</option>
                    <option value="performance">Performance</option>
                  </select>
                </label>
                <label className="kr-setting">
                  <span>Weather (solo asphalt)</span>
                  <select value={roadWeather} onChange={e=>setRoadWeather(e.target.value==='rain'?'rain':'dry')}>
                    <option value="dry">Dry</option>
                    <option value="rain">Rain</option>
                  </select>
                </label>
                <button
                  className="kr-setting"
                  onClick={() => {
                    audio.current?.unlock();
                    setMuted((v) => !v);
                  }}
                >
                  <span>Engine & race audio</span>
                  {muted ? (
                    <>
                      <VolumeX size={20} /> Off
                    </>
                  ) : (
                    <>
                      <Volume2 size={20} /> On
                    </>
                  )}
                </button>
                <button className="kr-setting" type="button" aria-pressed={radar}
                  onClick={()=>{
                    setRadar(!radar);
                    try { localStorage.setItem('racingRoyal.radar',radar?'off':'on'); } catch {}
                  }}>
                  <span>Kart proximity radar</span>{radar?'On':'Off'}
                </button>
                <p>
                  Radar shows nearby karts beside and behind you. An arrow marks a closing rival.
                </p>
                <p>
                  Adaptive graphics adjusts resolution during a race to keep
                  controls responsive.
                </p>
                <p>
                  Race achievements stay on this device.
                </p>
                <details className="kr-credits">
                  <summary>Free asset credits</summary>
                  <TerrainCredit/>
                  <p>
                    Kart by{' '}
                    <a
                      href="https://poly.pizza/m/fLovOv3TAH"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Scaranto
                    </a>
                    , karts by{' '}
                    <a
                      href="https://kenney.nl/assets/car-kit"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Kenney
                    </a>
                    , asphalt by{' '}
                    <a
                      href="https://polyhaven.com/a/asphalt_02"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Rob Tuytel / Poly Haven
                    </a>
                    . Karts and asphalt: CC0.
                    Your driver is Turi, using the original user-supplied Tirana Streets character. Adapted for TonPlaygram. Tirana geography:{' '}
                    <a
                      href="https://www.openstreetmap.org/copyright"
                      target="_blank"
                      rel="noreferrer"
                    >
                      © OpenStreetMap contributors · ODbL
                    </a>
                    . Albanian flag:{' '}
                    <a
                      href="https://github.com/lipis/flag-icons"
                      target="_blank"
                      rel="noreferrer"
                    >
                      flag-icons · MIT
                    </a>
                    .
                    <a
                      href="/assets/kart-royale/ATTRIBUTION.md"
                      target="_blank"
                      rel="noreferrer"
                    >
                      Credits and sources
                    </a>
                    .
                  </p>
                </details>
              </>
            ) : modal === 'help' ? (
              <>
                <div className="kr-howto">
                  <b>01 · Hit the racing line.</b>
                  <p>
                    Hold GAS to accelerate. Slide your thumb across to BRAKE and back without
                    lifting. The middle lets you coast. Slide up from GAS to boost.
                    Press DRIFT directly to start a drift or use the steering stick.
                  </p>
                  <p>In VS AI races and City Sprint, select Corners for turn guidance or Full for the whole route. Blue arrows show the line, yellow suggests lifting and double red suggests braking. You still steer and brake. Change the guide from pause. In City Sprint the line stops at Karl Topia until you choose a branch. If you miss a gate, Recover returns you to the last checkpoint.</p>
                  <b>02 · Turn a drift into speed.</b>
                  <p>
                    Hold DRIFT while steering. Charge the meter, then release
                    for a short turbo. With two thumbs, keep GAS held and slide
                    your steering thumb upward to drift; slide it back down to release.
                  </p>
                  <b>03 · Make your move.</b>
                  <p>
                    Hold BOOST on straights, or slide your gas thumb upward to boost.
                    Build the drift meter through Mini, Super and Royal,
                    then release DRIFT for a stronger turbo. Complete three ordered laps.
                    Bumps slow you down; your kart stays in the race.
                  </p>
                  <b>04 · Find extra speed.</b>
                  <p>
                    In regular VS AI races, take the centre or inside of a turn and exit cleanly to earn boost.
                    Brake into the turn, then straighten the wheel and hold GAS on the exit for a short turbo.
                    Consecutive clean turns earn 6, 9, then 12 energy each. If your meter is full, use BOOST within three seconds.
                    The live gap compares your time at the same point on the road with your fastest lap. PB means your saved best. If no pace trace is available yet, the gap updates at sector gates. Recovering invalidates that lap. Follow a moving rival to charge a slipstream boost. Wait for the meter to refill after the boost. Green sectors beat your previous best lap at that split. Cross the gold
                    boost strips for turbo and extra boost energy. Collect orange rockets, blue shields and green boosts. Hold one pickup at a time. Tap SHOOT or press E once to use a rocket. A shield blocks an incoming hit. Impacts can flip a kart and cost condition. You recover automatically. Drop a virtual tire trap with TRAP and clear a puncture with a REPAIR pickup.
                  </p>
                </div>
                <p>
                  Hold REAR or V for a look back in solo races. Use arrows or A/D to steer, Space to drift, Shift to
                  boost, E to use your pickup, and hold the down arrow to brake, then reverse after stopping. Tap Recover or press T to rejoin the road. Recovery invalidates the current timed lap. The next split is marked in gold on the map.
                </p>
              </>
            ) : (
              <>
                {session && (
                  <p>The online race continues while this menu is open.</p>
                )}
                <button className="kr-start" onClick={() => setModal(null)}>
                  <Play size={20} /> BACK TO RACING
                </button>
                {hud && <RacingAtlas track={hud.track} frame={hud}/>}
                {!session&&<SteeringSetup mode={steering} select={selectSteering}/>}
                {!session&&(regular.current||sprintActive||stage||hud?.rush)&&!practice&&<DrivingLineControl mode={lineMode} select={selectLine}/>}
                {practice&&<>
                  <button className="kr-secondary kr-full" onClick={()=>practiceSector(practice.entry,practice.sector)}>Restart sector</button>
                  <button className="kr-secondary kr-full" onClick={exitPractice}>Back to race results</button>
                </>}
                <button className="kr-secondary kr-full" onClick={garage}>
                  <ArrowLeft size={18} />
                  {session ? 'LEAVE RACE' : 'RETURN TO GARAGE'}
                </button>
              </>
            )}
          </section>
        </div>
      )}
      {error && (
        <div className="kr-fatal" role="alert">
          <h2>Let’s get you racing.</h2>
          <p>{error}</p>
          {error !== RACE_GRAPHICS_PAUSED && (
            <button className="kr-start" onClick={() => location.reload()}>
              Reload game
            </button>
          )}
        </div>
      )}
    </div>
  );
}
