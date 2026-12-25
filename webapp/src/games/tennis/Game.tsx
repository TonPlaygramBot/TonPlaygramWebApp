'use client';
import { ArcadeCareer } from '../ArcadeCareer';
import React, { useEffect, useRef, useState } from 'react';
import { Button } from './Button';
import { TennisRenderer } from './render';
import { detailedTennisAppearances, detailedTennisOpponentAppearances } from './detailedLocalActor.mjs';
import { createMatchAiRoster, eligibleArenaAiIdentities } from '../shared/matchAiRoster.mjs';
import { createAiAppearanceAdmission } from '../shared/aiAppearanceAdmission.mjs';
import { NEUTRAL_DETAIL_PROFILES } from '../tiranastreets-november/street-career/neutralDetailRoster.mjs';
import { CAMERA_VIEWS, type CameraView } from './camera';
import { TennisAudio } from './audio';
import { launchSpeed, nextSwingId } from './courtRead';
import { PrecisionPad } from './PrecisionPad';
import { Footwork, canRun } from './footwork';
import { FootworkPad } from './FootworkPad';
import { precisionPower, precisionZone, validHold, type PrecisionHold } from './precision';
import { ServeSchool } from './ServeSchool';
import { ServeChallenge } from './serveChallenge';
import { RallyReplay } from './RallyReplay';
import { AI_LEVELS, RallyPlayback, RallyRecorder, setExhibitionLevel } from './replay';
import { LineReview } from './LineReview';
import {
  STROKES,
  courtCue,
  scoreMoment,
  freshStats,
  collectStats
} from './feedback';
import {
  beginSwipe,
  readSwipe,
  sampleSwipe,
  TAP_POWER,
  type Swipe
} from '../../../../shared/tennis/swipe';
import {
  advance,
  canQueueSwing,
  createMatch,
  HALF_WIDTH,
  neutralInput,
  pointLabels,
  reviewActive,
  setInput,
  side,
  TRAINING_GAIN,
  Input,
  MatchState,
  Seat,
  Shot,
  Surface
} from './engine';
import {
  Career,
  freshCareer,
  careerDrill,
  type ArcadeDrill,
  GameServices,
  matchConfig,
  normalizeCareer,
  RoomSnapshot,
  TOUR
} from './career';

const TRAINING = [
  { name: 'Speed', gain: `+${TRAINING_GAIN.speed} m/s` },
  { name: 'Power', gain: `Up to ${TRAINING_GAIN.power * 100}% more pace` },
  { name: 'Reach', gain: `+${TRAINING_GAIN.reach * 100} cm` }
];

function ForwardIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 20 20"
      aria-hidden stroke="currentColor" strokeWidth="2" fill="none">
      <path d="M3 10H17M10 3L17 10L10 17"/>
    </svg>
  );
}

export default function TennisGame({
  services,
  inline = false,
  launch,
  onLobby
}: {
  services: GameServices;
  inline?: boolean;
  launch?: {
    mode: string;
    surface: Surface;
    format: string;
    tableId?: string;
  };
  onLobby?: () => void;
}) {
  const canvas = useRef<HTMLDivElement>(null),
    frame = useRef<MatchState>(createMatch()),
    renderer = useRef<TennisRenderer | null>(null),
    audio = useRef<TennisAudio | null>(null),
    input = useRef<Input>(neutralInput());
  const running = useRef(false),
    pausedRef = useRef(false),
    modeRef = useRef('quick'),
    roomRef = useRef<RoomSnapshot | null>(null),
    careerId = useRef(''),
    settledId = useRef(''),
    movement = useRef(new Footwork()),
    pointer = useRef<number | null>(null),
    touches = useRef(new Set<number>()),
    charging = useRef(false),
    gesture = useRef<Swipe | null>(null),
    gestureViewport = useRef<{width:number;height:number}|null>(null),
    precision = useRef<PrecisionHold | null>(null),
    stats = useRef(freshStats()),
    recorder = useRef(new RallyRecorder()),
    playback = useRef<RallyPlayback | null>(null),
    practice = useRef<ServeChallenge | null>(null),
    bestServes = useRef<Record<Surface,number>>({hard:0,clay:0,grass:0}),
    exhibitionLevel = useRef(2),
    nextSwing = useRef(0),
    detailEpoch = useRef(0);
  const autoAiRoster=useRef(createMatchAiRoster());
  const autoAiAdmission=useRef(createAiAppearanceAdmission());
  const autoMatchSerial=useRef(0);
  const autoSource=useRef<{scene:TennisRenderer;owner:object}|null>(null);
  const [screen, setScreen] = useState<
      'home' | 'career' | 'online' | 'match' | 'help' | 'credits'
    >('home'),
    [hud, setHud] = useState<MatchState>(() => createMatch()),
    [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [paused, setPaused] = useState(false),
    [muted, setMuted] = useState(false),
    [assist, setAssist] = useState(true),
    [hints, setHints] = useState(true),
    [eco, setEco] = useState(false),
    [detailStatus,setDetailStatus] = useState<'default'|'loading'|'selected'|'unavailable'>('default'),
    [detailTarget,setDetailTarget] = useState<'player'|'opponent'>('player'),
    [automaticOpponent,setAutomaticOpponent]=useState(''),
    [automaticRosterApplied,setAutomaticRosterApplied]=useState(false),
    [cameraView, setCameraView] = useState<CameraView>('close'),
    [practicing, setPracticing] = useState(false),
    [replaying, setReplaying] = useState(false),
    [replayView, setReplayView] = useState<CameraView>('wide'),
    [, setRevision] = useState(0),
    [padOpen, setPadOpen] = useState(false),
    [strokeMenu, setStrokeMenu] = useState(false),
    [confirmExit, setConfirmExit] = useState(false),
    [surface, setSurface] = useState<Surface>(launch?.surface ?? 'hard'),
    [format, setFormat] = useState(launch?.format ?? 'quick'),
    [shot, setShot] = useState<Shot>('flat'),
    [aim, setAim] = useState(0),
    [charge, setCharge] = useState(0),
    [career, setCareer] = useState<Career>(freshCareer()),
    [busy, setBusy] = useState(false),
    [room, setRoom] = useState<RoomSnapshot | null>(null),
    [code, setCode] = useState(''),
    [onlineStatus, setOnlineStatus] = useState(''),
    [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle');
  const launched = useRef(false);
  const refreshOverlay = () => setRevision(n => n + 1);
  const detailedOptions=detailedTennisAppearances();
  const opponentDetailedOptions=detailedTennisOpponentAppearances();
  const detailAvailability=renderer.current?.detailedLocalAppearanceAvailability(eco)??'loading';
  const opponentDetailAvailability=renderer.current?.detailedLocalAppearanceAvailability(eco,'opponent')??'loading';
  const detailHint=(target:'player'|'opponent')=>{
    if(target==='player'&&automaticOpponent&&detailStatus==='selected')return 'Choosing a detailed player restores the standard AI (one detailed actor).';
    const availability=target==='player'?detailAvailability:opponentDetailAvailability;
    if(detailStatus==='selected')return detailTarget===target?'Optional for this local AI session only':'Only one detailed appearance per court';
    if(detailStatus==='loading')return detailTarget===target?'Loading selected appearance…':'Only one detailed appearance per court';
    return detailStatus==='unavailable'||availability==='used'?'Default appearance retained for this court.':
      availability==='graphics'?'Detailed players require WebGL.':
      availability==='saver'?'Turn off battery saver and data saver to enable detailed players.':
      availability==='loading'?'Waiting for the original player to load.':
      availability==='unavailable'?'Detailed player unavailable. Default retained.':
      'Optional for this local AI session only';
  };
  const localExhibition=()=>running.current&&pausedRef.current&&!roomRef.current&&!practice.current&&!playback.current&&
    ['quick','set','full'].includes(modeRef.current)&&frame.current.config.ai&&!frame.current.drill&&frame.current.phase!=='over';
  const resetDetailedAppearance=()=>{
    detailEpoch.current++;
    setAutomaticOpponent('');
    const used=renderer.current?.clearDetailedLocalAppearance();
    setDetailStatus(used?'unavailable':'default');
  };
  const chooseDetailedAppearance=async(id:string,target:'player'|'opponent')=>{
    const view=renderer.current;
    if(!view||!(target==='player'?detailedOptions:opponentDetailedOptions).some(option=>option.id===id)||detailStatus!=='default'||!localExhibition()||
      view.detailedLocalAppearanceAvailability(eco,target)!=='ready')return;
    const attempt=++detailEpoch.current;
    setDetailTarget(target);
    setDetailStatus('loading');
    const installed=await view.selectDetailedLocalAppearance(true,true,eco,localExhibition,id,target);
    if(detailEpoch.current===attempt)setDetailStatus(installed?'selected':'unavailable');
  };
  const choosePlayerInsteadOfAutomatic=async(id:string)=>{
    const scene=renderer.current, previousAuto=autoSource.current;
    if(!scene||!previousAuto||previousAuto.scene!==scene||!automaticOpponent||
      detailStatus!=='selected'||detailTarget!=='opponent'||!localExhibition()||eco||
      !detailedOptions.some(option=>option.id===id))return;
    // Explicit local player choice wins the single detail slot; restore the
    // standard AI completely before admitting the selected local character.
    if(!scene.rearmRetiredAutomaticOpponent()||!autoAiAdmission.current.retire(previousAuto.owner,true))return;
    autoSource.current=null;
    setAutomaticOpponent('');
    const attempt=++detailEpoch.current;
    setDetailTarget('player');setDetailStatus('loading');
    let installed=false;
    try{installed=await scene.selectDetailedLocalAppearance(true,true,eco,localExhibition,id,'player');}catch{}
    if(detailEpoch.current===attempt)setDetailStatus(installed?'selected':'unavailable');
  };
  const clearStroke = () => {
    precision.current = null;
    charging.current = false;
    pointer.current = null;
    gesture.current = null;
    gestureViewport.current = null;
    touches.current.clear();
    if (renderer.current) renderer.current.intent = null;
    setCharge(0);
  };
  const clearTouch = () => {
    clearStroke();
    movement.current.reset(input.current);
  };
  useEffect(() => {
    if (!ready || !launch || launched.current) return;
    launched.current = true;
    if (launch.mode === 'online') {
      setBusy(true);
      services
        .joinRoom(launch.tableId || '')
        .then((r) => {
          reset();
          frame.current = r.state;
          roomRef.current = r;
          setRoom(r);
          running.current = true;
          modeRef.current = 'online';
          setScreen('match');
          updateHud();
        })
        .catch((e) => setError(e.message))
        .finally(() => setBusy(false));
    } else if (launch.mode === 'career') setScreen('career');
    else start(launch.format);
  }, [ready]);
  const own: Seat = room?.seat ?? 0;
  const updateHud = () => setHud(structuredClone(frame.current));
  useEffect(() => {
    let cancelled = false;
    services
      .career()
      .then((c) => {
        if (!cancelled) setCareer(normalizeCareer(c));
      })
      .catch(() => {
        if (!cancelled)
          setNotice(
            'Career save is unavailable. Quick matches are still ready.'
          );
      });
    return () => {
      cancelled = true;
    };
  }, [services]);
  useEffect(() => {
    if (!canvas.current) return;
    let view: TennisRenderer;
    try {
      view = new TennisRenderer(canvas.current, 0);
      renderer.current = view;
      view.onDetailedAppearanceReadinessChange=refreshOverlay;
      audio.current = new TennisAudio();
      view.ready.then(() => {
        if (!view.disposed) setReady(!view.loadError);
      });
    } catch {
      setError(
        '3D graphics are unavailable in this browser. Try opening the full game in Safari or Chrome.'
      );
      return;
    }
    let raf = 0,
      last = 0,
      acc = 0,
      lastHud = 0,
      lastStep = 0,
      reportedError = '';
    const tick = (now: number) => {
      const replay = playback.current;
      const drill = practice.current;
      const idle = drill ? drill.paused || drill.done :
        replay ? !replay.playing : !running.current || pausedRef.current;
      if (idle && now - last < 1000 / 30) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const dt = last ? Math.min((now - last) / 1000, 0.06) : 0;
      last = now;
      if (drill) {
        // Keep the exhibition suspended, including its input and event IDs.
        const wasPlaying = !drill.done && !drill.paused;
        const result = drill.feedback;
        drill.advance(dt);
        view.draw(drill.state,dt,false,undefined,drill);
        if (wasPlaying && (drill.done || result !== drill.feedback || now - lastHud > 90)) {
          if (drill.done) bestServes.current[drill.surface] =
            Math.max(bestServes.current[drill.surface],drill.score);
          refreshOverlay();
          lastHud = now;
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      if (replay) {
        // The room may still publish settlement snapshots while viewing a
        // finished match. Only the render cursor advances here.
        const wasPlaying = replay.playing;
        replay.tick(dt);
        view.draw(replay.state, replay.playing ? dt * replay.rate : 0, false, replay);
        if (wasPlaying && (!replay.playing || now - lastHud > 66)) {
          refreshOverlay();
          lastHud = now;
        }
        raf = requestAnimationFrame(tick);
        return;
      }
      movement.current.sync(frame.current, roomRef.current?.seat ?? 0, input.current);
      if (running.current && !pausedRef.current && !roomRef.current) {
        setInput(frame.current, 0, input.current);
        acc += dt;
        while (acc >= 1 / 120) {
          advance(frame.current, 1 / 120);
          acc -= 1 / 120;
        }
      }
      if (gesture.current && (reviewActive(frame.current) ||
          ['over','fault','point'].includes(frame.current.phase))) clearTouch();
      view.intent = null;
      const hold = precision.current;
      if (hold) {
        if (!validHold(frame.current, view.seat, hold)) clearStroke();
        else {
          const power = precisionPower(now - hold.at);
          if (view.guides && hold.placement)
            view.intent = { ...input.current, direction: null, placement: hold.placement, power };
          if (now - lastHud > 80) setCharge(hold.placement ? power : 0);
        }
      } else if (charging.current && gesture.current) {
        const { power, dx, dy } = readSwipe(gesture.current, now);
        if (view.guides) {
          const points = gesture.current.samples, finger = points[points.length-1];
          view.intent = {
            ...input.current, aim: dx*side(view.seat), power,
            direction: view.shotDirection(dx,dy,frame.current),
            placement: dx || dy ? null : view.placementAt(finger.x,finger.y)
          };
        }
        if (now - lastHud > 80) {
          setCharge(power);
          setAim(dx);
        }
      }
      if (running.current && !pausedRef.current) recorder.current.record(frame.current);
      view.draw(frame.current, dt, !!roomRef.current);
      collectStats(stats.current, frame.current);
      if (audio.current) audio.current.seat = roomRef.current?.seat ?? 0;
      audio.current?.events(frame.current.events, frame.current.config.surface, frame.current);
      if (
        running.current &&
        frame.current.phase === 'rally' &&
        now - lastStep > 270 &&
        !pausedRef.current &&
        Math.hypot(
          frame.current.players[view.seat].x -
            frame.current.players[view.seat].targetX,
          frame.current.players[view.seat].z -
            frame.current.players[view.seat].targetZ
        ) > 0.3
      ) {
        audio.current?.sample('step', 1.3);
        lastStep = now;
      }
      if (view.loadError && view.loadError !== reportedError) {
        reportedError = view.loadError;
        setError(view.loadError);
      }
      if (running.current && !pausedRef.current && now - lastHud > 85) {
        updateHud();
        lastHud = now;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const suspendPractice = () => {
      if (!practice.current) return false;
      practice.current.suspend();
      refreshOverlay();
      return true;
    };
    const blur = () => {
      clearTouch();
      suspendPractice();
    };
    const suspendReplay = () => {
      if (playback.current?.playing) {
        playback.current.playing = false;
        refreshOverlay();
      }
    };
    const hidden = () => {
      if (document.hidden) {
        cancelAnimationFrame(raf);
        last = 0;
        acc = 0;
        clearTouch();
        suspendReplay();
        if (!suspendPractice() && running.current && !roomRef.current && frame.current.phase !== 'over') {
          pausedRef.current = true;
          setPaused(true);
        }
      } else {
        last = 0;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(tick);
      }
    };
    const contextLost = (event: Event) => {
      event.preventDefault();
      clearTouch();
      suspendReplay();
      if (!suspendPractice() && running.current && !roomRef.current && frame.current.phase !== 'over') {
        pausedRef.current = true;
        setPaused(true);
      }
      setNotice('Graphics interrupted. Waiting for the court to recover…');
    };
    const contextRestored = () =>
      setNotice('Court restored. You can continue playing.');
    view.renderer.domElement.addEventListener('webglcontextlost', contextLost);
    view.renderer.domElement.addEventListener(
      'webglcontextrestored',
      contextRestored
    );
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', hidden);
    const connection=(navigator as Navigator & {connection?:EventTarget}).connection;
    connection?.addEventListener?.('change',refreshOverlay);
    return () => {
      cancelAnimationFrame(raf);
      view.onDetailedAppearanceReadinessChange=undefined;
      connection?.removeEventListener?.('change',refreshOverlay);
      detailEpoch.current++;
      view.dispose();
      audio.current?.dispose();
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', hidden);
      view.renderer.domElement.removeEventListener(
        'webglcontextlost',
        contextLost
      );
      view.renderer.domElement.removeEventListener(
        'webglcontextrestored',
        contextRestored
      );
    };
    // This effect owns the renderer and simulation loop for the life of the game.
  }, []);
  useEffect(() => {
    input.current.assist = assist;
    movement.current.reset(input.current);
  }, [assist]);
  useEffect(() => {
    if (audio.current) audio.current.enabled = !muted;
  }, [muted]);
  useEffect(() => {
    renderer.current?.setQuality(eco ? 'low' : 'high');
  }, [eco]);
  useEffect(() => {
    if (renderer.current) renderer.current.guides = hints;
  }, [hints]);
  useEffect(() => {
    if (renderer.current) {
      renderer.current.setLocalSeat(own);
      renderer.current.resizeToFit();
    }
  }, [own]);
  useEffect(() => {
    if (!room) return;
    let live = true,
      timer: ReturnType<typeof setTimeout>,
      failures = 0;
    const sync = async () => {
      try {
        movement.current.sync(frame.current, room.seat, input.current);
        const next = await services.syncRoom(room.code, input.current);
        if (!live) return;
        roomRef.current = next;
        frame.current = next.state;
        failures = 0;
        setRoom((prev) =>
          prev
            ? { ...prev, joined: next.joined, settlement: next.settlement }
            : prev
        );
        setOnlineStatus(
          !next.joined
            ? 'Waiting for opponent…'
            : Date.now() - next.peerSeen > 12000
              ? 'Opponent disconnected. Waiting to reconnect…'
              : 'Connected · live match'
        );
      } catch (e) {
        if (!live) return;
        failures++;
        const message = e instanceof Error ? e.message : '';
        if (message.includes('ended or expired')) {
          setOnlineStatus('This room has ended. Leave to start a new match.');
          return;
        }
        setOnlineStatus(
          failures > 2 ? 'Connection interrupted. Reconnecting…' : 'Connecting…'
        );
      }
      if (live) timer = setTimeout(sync, 140);
    };
    sync();
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [room?.code, services]);
  const saveDrillResult = async () => {
    const { drill, phase, bestRally } = frame.current;
    const id = careerId.current;
    if (!drill || phase !== 'over' || !id || settledId.current === id) return;
    settledId.current = id;
    setSaveState('saving');
    try {
      const saved = await services.finishCareer(id, drill.score, drill.attemptsUsed, bestRally);
      if (careerId.current === id) {
        setCareer(normalizeCareer(saved));
        setSaveState('saved');
      }
    } catch {
      if (careerId.current === id) {
        settledId.current = '';
        setSaveState('failed');
      }
    }
  };
  useEffect(() => {
    if (hud.phase === 'over') void saveDrillResult();
  }, [hud.phase, services]);
  const unlock = () => {
    audio.current?.unlock().catch(() => {});
  };
  const reset = () => {
    resetDetailedAppearance();
    setAutomaticRosterApplied(false);
    input.current = { ...neutralInput(), assist };
    clearTouch();
    stats.current = freshStats();
    recorder.current = new RallyRecorder();
    setPadOpen(false);
    setStrokeMenu(false);
    setConfirmExit(false);
    nextSwing.current = 0;
    setShot('flat');
    setAim(0);
    pausedRef.current = false;
    setPaused(false);
    setError('');
    setNotice('');
    setSaveState('idle');
    if (audio.current) audio.current.lastEvent = 0;
  };
  const start = async (mode: string, taskIndex?: number) => {
    if (!ready || busy) return;
    unlock();
    setBusy(true);
    try {
      let c = career;
      let task: ArcadeDrill | undefined;
      reset();
      // Explicit fresh local match: only a previously automatic source may
      // retire and rearm. Manual player choices never open another slot.
      const previousAuto=autoSource.current;
      if(previousAuto&&previousAuto.scene===renderer.current&&['quick','set','full'].includes(mode)&&
         previousAuto.scene.rearmRetiredAutomaticOpponent()&&autoAiAdmission.current.retire(previousAuto.owner,true)){
        autoSource.current=null;setDetailStatus('default');
      }
      modeRef.current = mode;
      if (mode === 'career') {
        const result = await services.startCareer(taskIndex);
        careerId.current = result.id;
        c = normalizeCareer(result.career);
        task = careerDrill(c, result.taskIndex);
        setCareer(c);
      } else careerId.current = '';
      const config = matchConfig(mode, c, surface);
      if (task) config.surface = TOUR[task.tour].surface;
      if (!task) config.difficulty = exhibitionLevel.current;
      frame.current = createMatch(config, task);
      // A fresh local match may reserve one automatic ordinary opponent only
      // while the court's original model is ready and its one-source slot unused.
      // Keep the simulation stopped until this exact mount attempt settles.
      const matchKey='tennis-local-'+(++autoMatchSerial.current);
      const scene=renderer.current, nextFrame=frame.current;
      if(!inline&&!task&&config.ai&&['quick','set','full'].includes(mode)&&!eco&&scene&&
        scene.detailedLocalAppearanceAvailability(eco,'opponent')==='ready'){
        const eligible=eligibleArenaAiIdentities(opponentDetailedOptions,NEUTRAL_DETAIL_PROFILES);
        const assignment=autoAiRoster.current.begin(matchKey,{eligible,excludedIds:['turi']});
        const owner={};
        const ticket=autoAiAdmission.current.claim({matchKey,assignment,scene:owner,ready:true,allowed:true});
        if(ticket){
          autoSource.current={scene,owner};
          running.current=false;
          const attempt=++detailEpoch.current;
          const stillAllowed=()=>renderer.current===scene&&frame.current===nextFrame&&
            detailEpoch.current===attempt&&!scene.disposed&&!running.current&&!roomRef.current;
          setDetailTarget('opponent');setDetailStatus('loading');
          let installed=false;
          try{installed=await scene.selectDetailedLocalAppearance(true,true,eco,stillAllowed,ticket.id,'opponent');}catch{}
          if(!stillAllowed())return;
          autoAiAdmission.current.settle(owner,ticket,installed);
          setDetailStatus(installed?'selected':'unavailable');
          setAutomaticOpponent(installed?ticket.id:'');
          setAutomaticRosterApplied(installed);
        }
      }
      running.current = true;
      roomRef.current = null;
      setRoom(null);
      setScreen('match');
      updateHud();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start match.');
    } finally {
      setBusy(false);
    }
  };
  const awaitingSave = !!hud.drill && hud.phase === 'over' && (saveState === 'idle' || saveState === 'saving');
  const exit = async () => {
    if (awaitingSave) return;
    if (roomRef.current)
      await services.leaveRoom(roomRef.current.code).catch(() => {});
    roomRef.current = null;
    setRoom(null);
    running.current = false;
    reset();
    setScreen(modeRef.current === 'career' ? 'career' : 'home');
    if (modeRef.current !== 'career') onLobby?.();
    frame.current = createMatch({ surface });
    updateHud();
  };
  const openPractice = () => {
    if (!ready || busy || roomRef.current || playback.current ||
        (running.current && !pausedRef.current && frame.current.phase !== 'over')) return;
    clearTouch();
    unlock();
    resetDetailedAppearance();
    const surfaceForPractice = screen === 'match' ? frame.current.config.surface : surface;
    practice.current = new ServeChallenge(surfaceForPractice, kind => {
      const a = audio.current;
      if (!a) return;
      if (kind === 'serve') a.sample('hit',1.27);
      else if (kind === 'bounce') a.sample('bounce', surfaceForPractice === 'grass' ? .89 :
        surfaceForPractice === 'clay' ? 1.07 : 1.3);
      else if (kind === 'done') a.crowd();
      else if (kind === 'fault') a.tone(185,.18);
      else {
        a.tone(622,.16);
        a.tone(kind === 'bull' ? 988 : 740,.21,.09);
      }
    });
    renderer.current?.setCameraView('wide');
    setPracticing(true);
    refreshOverlay();
  };
  const closePractice = () => {
    practice.current?.cancel();
    practice.current = null;
    setPracticing(false);
    renderer.current?.setCameraView(cameraView);
  };
  const practiceButton = !room && !hud.drill && (
    <button className="tr-watch-rally tr-practice-link" disabled={!ready || busy}
      type="button" onClick={openPractice}>
      <svg viewBox="0 0 24 24" aria-hidden width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7">
        <circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="5.5"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/>
      </svg>
      Serve challenge <small>8 balls</small>
    </button>
  );
  const changeReplayView = (view: CameraView) => {
    setReplayView(view);
    renderer.current?.setCameraView(view);
  };
  const openReplay = () => {
    const clip = recorder.current.best;
    if (!clip || (!pausedRef.current && frame.current.phase !== 'over')) return;
    resetDetailedAppearance();
    clearTouch();
    if (renderer.current) renderer.current.guides = false;
    playback.current = new RallyPlayback(clip);
    changeReplayView('wide');
    setReplaying(true);
  };
  const closeReplay = () => {
    playback.current = null;
    setReplaying(false);
    if (renderer.current) {
      renderer.current.guides = hints;
      renderer.current.setCameraView(cameraView);
    }
  };
  const pause = () => {
    if (roomRef.current || frame.current.phase === 'over') return;
    const next = !pausedRef.current;
    if(!next&&detailStatus==='loading')resetDetailedAppearance();
    pausedRef.current = next;
    setPaused(next);
    setStrokeMenu(false);
    setConfirmExit(false);
    if (!next) unlock();
    clearTouch();
  };
  const release = (power: number) => {
    charging.current = false;
    input.current.power = power;
    nextSwing.current = nextSwingId(frame.current, own, nextSwing.current);
    input.current.swing = nextSwing.current;
    // Keep the released power visible until the next gesture.
    setCharge(power);
  };
  const chooseAim = (v: number) => {
    setAim(v);
    input.current.aim = v * side(own);
  };
  const chooseShot = (v: Shot) => {
    setShot(v);
    input.current.shot = v;
    setStrokeMenu(false);
  };
  const sameGestureViewport = (element:HTMLDivElement) => {
    const start=gestureViewport.current;
    return !!start && start.width===element.clientWidth && start.height===element.clientHeight;
  };
  const move = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointer.current !== e.pointerId) return;
    if (gesture.current) {
      if(!sameGestureViewport(e.currentTarget)){clearStroke();return;}
      const coalesced = e.nativeEvent.getCoalescedEvents?.() || [];
      for (const point of coalesced)
        sampleSwipe(
          gesture.current,
          point.clientX,
          point.clientY,
          point.timeStamp
        );
      sampleSwipe(gesture.current, e.clientX, e.clientY, e.timeStamp);
    }
  };
  const openRoom = async (join: boolean) => {
    resetDetailedAppearance();
    setBusy(true);
    setError('');
    unlock();
    try {
      const r = join
        ? await services.joinRoom(code)
        : await services.createRoom();
      reset();
      frame.current = r.state;
      roomRef.current = r;
      setRoom(r);
      running.current = true;
      modeRef.current = 'online';
      setScreen('match');
      updateHud();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not connect.');
    } finally {
      setBusy(false);
    }
  };
  const train = async (stat: number) => {
    setBusy(true);
    try {
      setCareer(normalizeCareer(await services.upgrade(stat)));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save upgrade.');
    } finally {
      setBusy(false);
    }
  };
  const scores = pointLabels(hud.score),
    op = own === 0 ? 1 : 0,
    opponentName = room ? room.players?.[op]?.name || 'Online player' : AI_LEVELS[hud.config.difficulty] + ' AI';
  const best = recorder.current.best;
  const watchRally = best && (
    <button type="button" className="tr-watch-rally" onClick={openReplay}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden>
        <path d="M4 2v16l13-8z" fill="currentColor" />
      </svg>
      Replay best point
      <small>Point {best.point}</small>
    </button>
  );
  const speed = launchSpeed(hud);
  const visibleAim = precision.current?.placement
    ? precision.current.placement.x * side(own) / HALF_WIDTH : aim;
  const drill = hud.drill;
  const moment = drill ? '' : scoreMoment(hud, own);
  const drillUnit = drill?.task.kind === 'target' ? 'Targets hit'
    : drill?.task.kind === 'defend' ? 'Returns in' : 'Points won';
  const canHit = () =>
    screen === 'match' &&
    !pausedRef.current &&
    !confirmExit &&
    (!roomRef.current || roomRef.current.joined) &&
    canQueueSwing(frame.current, own);
  // Equivalent to a centre tap on the court, without requiring a gesture.
  const quickHit = () => {
    if (pointer.current !== null || !canHit()) return;
    input.current.placement = null;
    input.current.direction =
      renderer.current?.shotDirection(0, 0, frame.current) ?? null;
    chooseAim(0);
    unlock();
    release(TAP_POWER);
  };
  const canQuickHit = !paused && !confirmExit &&
    (!room || room.joined) && canQueueSwing(hud, own);
  const finishCourtTouch = (e: React.PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (pointer.current !== e.pointerId || !gesture.current) return;
    if(!sameGestureViewport(e.currentTarget)){
      clearStroke();
      if(e.currentTarget.hasPointerCapture?.(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);
      return;
    }
    sampleSwipe(gesture.current, e.clientX, e.clientY, e.timeStamp);
    const { power, dx, dy } = readSwipe(gesture.current);
    if (canHit()) {
      const placement = dx === 0 && dy === 0
        ? renderer.current?.placementAt(e.clientX, e.clientY) ?? null
        : null;
      input.current.placement = placement;
      input.current.direction =
        renderer.current?.shotDirection(dx, dy, frame.current, true) ?? null;
      chooseAim(placement ? placement.x * side(own) / HALF_WIDTH : dx);
      unlock();
      release(power);
    } else {
      charging.current = false;
      setCharge(0);
    }
    pointer.current = null;
    gesture.current = null;
    gestureViewport.current = null;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const cancelCourtTouch = (e: React.PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (pointer.current === e.pointerId && gesture.current) clearStroke();
  };
  useEffect(() => {
    const dialogs =
      canvas.current?.parentElement?.querySelectorAll<HTMLElement>('.tr-modal');
    const dialog = dialogs?.[dialogs.length - 1];
    if (!dialog) return;
    const previous = document.activeElement as HTMLElement | null;
    const controls = () =>
      Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), a[href]'
        )
      );
    controls()[0]?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (practice.current) closePractice();
        else if (playback.current) closeReplay();
        else if (confirmExit) setConfirmExit(false);
        else if (pausedRef.current) pause();
      }
      if (event.key !== 'Tab') return;
      const items = controls(),
        first = items[0],
        last = items[items.length - 1];
      if (
        !dialog.contains(document.activeElement) ||
        (event.shiftKey && document.activeElement === first)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', keydown);
    return () => {
      document.removeEventListener('keydown', keydown);
      if (previous?.isConnected) previous.focus();
    };
  }, [paused, confirmExit, screen, hud.phase, reviewActive(hud), replaying, practicing, practice.current?.done, practice.current?.paused]);
  const manual = !assist && screen === 'match' && !practicing && !replaying &&
    !reviewActive(hud) && hud.phase !== 'over' && !paused && !confirmExit;
  const movementReady = manual && (!room || room.joined) && canRun(hud, own);
  return (
    <div
      className={`tr-game ${inline ? 'tr-inline' : ''}`}
      data-screen={practicing ? 'match' : screen}
      data-pad={(padOpen || manual) && !practicing && !replaying && !reviewActive(hud) && hud.phase !== 'over'}
      data-practice={practicing}
      data-drill={!!drill}
      data-online={!!room}
      data-replay={replaying}
    >
      {!practicing && onLobby && screen !== 'match' && (
        <button className="tr-app-lobby" onClick={onLobby}>
          ← Games lobby
        </button>
      )}
      <div
        className="tr-court"
        ref={canvas}
        onPointerDown={(e) => {
          if (
            e.button !== 0 ||
            precision.current ||
            practice.current ||
            playback.current ||
            screen !== 'match' ||
            pausedRef.current ||
            confirmExit ||
            reviewActive(frame.current)
          )
            return;
          touches.current.add(e.pointerId);
          try { e.currentTarget.setPointerCapture(e.pointerId); }
          catch { /* On WebViews without capture, leaving the court cancels the swipe. */ }
          if (touches.current.size > 1) {
            pointer.current = null;
            gesture.current = null;
            gestureViewport.current = null;
            charging.current = false;
            setCharge(0);
            return;
          }
          if (pointer.current !== null) return;
          setStrokeMenu(false);
          pointer.current = e.pointerId;
          gestureViewport.current={width:e.currentTarget.clientWidth,height:e.currentTarget.clientHeight};
          gesture.current = beginSwipe(
            e.clientX,
            e.clientY,
            e.timeStamp,
            e.currentTarget.clientWidth
          );
          move(e);
          if (canHit()) {
            unlock();
            charging.current = true;
            setCharge(TAP_POWER);
          }
        }}
        onPointerMove={move}
        onPointerUp={finishCourtTouch}
        onLostPointerCapture={cancelCourtTouch}
        onPointerCancel={cancelCourtTouch}
        onPointerLeave={e => {
          if (!e.currentTarget.hasPointerCapture?.(e.pointerId)) cancelCourtTouch(e);
        }}
      />
      <div className="tr-vignette" />
      {practicing && practice.current && (
        <ServeSchool run={practice.current} best={bestServes.current[practice.current.surface]}
          place={(x,y)=>renderer.current?.placementAt(x,y)??null}
          close={closePractice} retry={openPractice} update={refreshOverlay} />
      )}
      {replaying && playback.current && (
        <RallyReplay replay={playback.current} own={own} view={replayView}
          setView={changeReplayView} refresh={refreshOverlay}
          result={hud.phase === 'over'} close={closeReplay} />
      )}
      {!practicing && !replaying && <header className="tr-top">
        <button
          className="tr-brand"
          onClick={() => {
            if (screen === 'match') pause();
            else if (onLobby) onLobby();
            else setScreen('home');
          }}
          aria-label="Tennis Royal home"
        >
          <svg viewBox="0 0 24 24" width="23" height="23" className="tr-brand-ball" aria-hidden>
            <circle cx="12" cy="12" r="11" fill="currentColor" />
            <path d="M3 6Q15 7 12 23M12 1Q9 17 21 18" fill="none" stroke="#0b292e" strokeWidth="1.8"/>
          </svg> TENNIS <b>ROYAL</b>
        </button>
        <div className="tr-top-actions">
          {screen === 'match' && (
            <label className="tr-camera">
              <select
                aria-label="Camera view"
                value={cameraView}
                onChange={(e) => {
                  const view = e.target.value as CameraView;
                  renderer.current?.setCameraView(view);
                  setCameraView(view);
                }}
              >
                {Object.entries(CAMERA_VIEWS).map(([view, label]) => (
                  <option
                    key={view}
                    value={view}
                    aria-label={view === 'eyes' ? 'First-person view' : label}
                  >
                    {label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <Button
            variant="ghost"
            className="tr-icon"
            aria-label={muted ? 'Enable sound' : 'Mute sound'}
            onClick={() => {
              unlock();
              setMuted(!muted);
            }}
          >
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none">
              <path d="M3 9h4l5-4v14l-5-4H3z"/>
              <path d={muted ? 'M16 9l6 6m0-6l-6 6' : 'M16 8q3 4 0 8m3-11q6 7 0 14'}/>
            </svg>
          </Button>
          <Button
            variant="ghost"
            className="tr-icon"
            aria-label={screen === 'match' ? 'Pause match' : 'How to play'}
            disabled={screen === 'match' && (!!room || hud.phase === 'over')}
            onClick={() => (screen === 'match' ? pause() : setScreen('help'))}
          >
            {screen === 'match' ? (
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path fill="currentColor" d="M5 4h5v16H5zm9 0h5v16h-5z"/>
              </svg>
            ) : '?'}
          </Button>
        </div>
      </header>}
      {!practicing && !replaying && screen === 'match' && (
        <>
          {drill ? (
            <div className="tr-scoreboard tr-drill-board" aria-label="Training progress">
              <div className="tr-match-label">
                <b>{drill.task.name}</b>
                <span>{drillUnit} · {drill.score}/{drill.task.goal}</span>
              </div>
              <p>{drill.task.detail}</p>
              <small>Attempts used · {drill.attemptsUsed}/{drill.task.attempts}</small>
            </div>
          ) : (
            <div className="tr-scoreboard">
              <div className="tr-match-label">
                {room ? 'ONLINE' : 'EXHIBITION'}
                <span>
                  {hud.config.surface.toUpperCase()} ·{' '}
                  {hud.score.tie
                    ? 'TIE-BREAK'
                    : hud.config.gamesToWin === 1
                      ? '1 GAME'
                      : hud.config.setsToWin === 2
                        ? 'BEST OF 3 SETS'
                        : 'SHORT SET'}
                </span>
              </div>
              <div className="tr-score-head" aria-hidden="true">
                <span>PLAYER</span>
                <span>SETS</span>
                <span>GAMES</span>
                <span>PTS</span>
              </div>
              <div className="tr-score-row">
                <span className="tr-player-name">
                  <i className="tr-player-dot" />
                  <span className="tr-name-text">You</span>{' '}
                  {hud.score.server === own && (
                    <small aria-label="Serving">●</small>
                  )}
                </span>
                <span className="tr-set-score">{hud.score.sets[own]}</span>
                <span className="tr-games-score">{hud.score.games[own]}</span>
                <b>{scores[own]}</b>
              </div>
              <div className="tr-score-row tr-opponent">
                <span className="tr-player-name">
                  <i className="tr-player-dot" />
                  <span className="tr-name-text">{opponentName}</span>
                  {hud.score.server === op && (
                    <small aria-label="Serving">●</small>
                  )}
                </span>
                <span className="tr-set-score">{hud.score.sets[op]}</span>
                <span className="tr-games-score">{hud.score.games[op]}</span>
                <b>{scores[op]}</b>
              </div>
            </div>
          )}
          {moment &&
            !reviewActive(hud) &&
            (hud.phase === 'serve' ||
              hud.phase === 'rally' ||
              hud.phase === 'toss') && (
              <div className="tr-moment" role="status">
                {moment}
              </div>
            )}
          {room && (
            <div className="tr-network" role="status">
              {onLobby ? 'LIVE' : 'ROOM'}{' '}
              {!onLobby && <b>{room.code}</b>} · {onlineStatus}
            </div>
          )}
          <div className="tr-call" role="status" hidden={reviewActive(hud) || hud.phase === 'over'}>
            <span>
            {drill && (hud.phase === 'point' || hud.phase === 'fault')
              ? hud.message
              : hud.phase === 'serve'
              ? hud.score.server === own
                ? hud.fault
                  ? 'Second serve'
                  : 'Your serve'
                : 'Opponent serves'
              : hud.phase === 'fault'
                ? hud.message
                : hud.phase === 'point'
                  ? `${hud.message.split(' · ')[0]} · ${hud.lastPoint === own ? 'Your' : 'Opponent'} point`
                  : hud.phase === 'toss'
                    ? 'Ball toss'
                    : hud.phase === 'over'
                      ? ''
                      : hud.rally > 1
                        ? `${hud.rally} shot rally`
                        : hud.ball.last === own ? 'Serve in play' : 'Return the serve'}
            </span>
            {speed && <span className="tr-pace">{speed} km/h</span>}
          </div>
          <div className="tr-touch-hud" hidden={reviewActive(hud)}>
            <div className={manual ? 'tr-manual' : 'tr-auto'} hidden={strokeMenu}>
              {manual && <FootworkPad state={hud} seat={own} input={input} frame={frame}
                control={movement.current} hints={hints} enabled={!room || room.joined} />}
              {padOpen && hud.phase !== 'over' && !paused && !confirmExit ? (
                <PrecisionPad
                  state={hud}
                  seat={own}
                  enabled={canQuickHit}
                  hold={precision.current}
                  start={(id, placement) => {
                    const state = frame.current;
                    const zone = precisionZone(state, own);
                    if (!zone || !canHit() || pointer.current !== null || precision.current) return false;
                    pointer.current = id;
                    precision.current = {
                      id, at: performance.now(), zone, point: state.score.totalPoints,
                      fault: !!state.fault, placement
                    };
                    unlock();
                    setStrokeMenu(false);
                    setCharge(precisionPower(0));
                    return true;
                  }}
                  move={(id, placement, commit) => {
                    const hold = precision.current;
                    if (!hold || hold.id !== id) return;
                    hold.placement = placement;
                    if (!commit) return;
                    precision.current = null;
                    pointer.current = null;
                    if (renderer.current) renderer.current.intent = null;
                    if (!placement || !canHit() || !validHold(frame.current, own, hold)) {
                      setCharge(0);
                      return;
                    }
                    input.current.placement = placement;
                    input.current.direction = null;
                    chooseAim(placement.x * side(own) / HALF_WIDTH);
                    release(precisionPower(performance.now() - hold.at));
                  }}
                  cancel={id => {
                    if (precision.current?.id === id) clearStroke();
                  }}
                />
              ) : manual ? (
                <div className="tr-footwork-copy">
                  <strong>{movementReady ? 'Tap to run' : 'Get ready'}</strong>
                  <span>{movementReady ? 'Swipe the court to hit' : 'Move when the pad lights up'}</span>
                  {hints && <span role="status">{courtCue(hud, own, false)}</span>}
                </div>
              ) : hints && (
                <p className="tr-live-cue" role="status">
                  {courtCue(hud, own, true)}
                </p>
              )}
            </div>
            {strokeMenu && (
              <div
                className="tr-strokes"
                role="group"
                aria-label="Choose your stroke and movement"
              >
                {STROKES.map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    aria-pressed={shot === option.value}
                    onClick={() => chooseShot(option.value)}
                  >
                    <b>{option.label}</b>
                    <small>{option.hint}</small>
                  </button>
                ))}
                <button type="button" className="tr-move-mode" aria-pressed={!assist}
                  aria-label="Manual movement"
                  onClick={() => { clearTouch(); setAssist(!assist); setStrokeMenu(false); }}>
                  <b>Manual movement · {assist ? 'Off' : 'On'}</b>
                  <small>{assist ? 'Switch to the left move pad' : 'Switch back to automatic movement'}</small>
                </button>
              </div>
            )}
            <div className="tr-touch-state">
              <button
                type="button"
                className="tr-stroke-picker"
                aria-label={`Shot type: ${shot}. Change stroke or movement`}
                aria-expanded={strokeMenu}
                onClick={() => { clearTouch(); setStrokeMenu(!strokeMenu); }}
              >
                {shot === 'flat' ? 'Drive' : shot} ▾
              </button>
              <button
                type="button"
                className="tr-quick-hit"
                disabled={!canQuickHit}
                aria-label={
                  hud.phase === 'serve' && hud.score.server === own
                    ? 'Quick serve toward the opposite box'
                    : 'Quick hit toward centre court'
                }
                onClick={quickHit}
              >
                {hud.phase === 'serve' && hud.score.server === own ? 'Serve' :
                  hud.players[own].queued > hud.time ? 'Queued' : 'Quick hit'}
              </button>
              <button type="button" className="tr-power-value tr-placement-toggle"
                aria-pressed={padOpen}
                aria-label="Precision placement pad"
                onClick={() => { clearStroke(); setStrokeMenu(false); setPadOpen(!padOpen); }}>
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden
                  stroke="currentColor" fill="none" strokeWidth="2">
                  <circle cx="12" cy="12" r="8"/><path d="M12 1v6m0 10v6M1 12h6m10 0h6"/>
                  <circle cx="12" cy="12" r="1"/>
                </svg>
                {padOpen ? 'Close pad' : 'Aim pad'}
                <small>{visibleAim < -.15 ? 'Left' : visibleAim > .15 ? 'Right' : 'Centre'} · {Math.round(charge * 100)}%</small>
              </button>
            </div>
            <div
              className="tr-power"
              role="meter"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(charge * 100)}
              aria-label={`Shot power ${Math.round(charge * 100)} percent`}
            >
              <i style={{ width: `${charge * 100}%` }} />
            </div>
            <p className="tr-control-note" hidden={hints || padOpen || manual}>
              Auto movement · tap to place or swipe to hit
            </p>
          </div>
          {reviewActive(hud) && hud.review && (
            <LineReview review={hud.review} time={hud.time} />
          )}
        </>
      )}
      {screen === 'home' && (
        <div className="tr-home">
          <div className="tr-kicker">
            <span /> THE COURT IS YOURS
          </div>
          <h1>
            TENNIS
            <br />
            <em>ROYAL</em>
          </h1>
          <p className="tr-home-sub">Find your rhythm. Own the rally.</p>
          <div className="tr-home-bottom">
            <Button
              className="tr-primary"
              disabled={!ready || busy}
              onClick={() => start(format)}
            >
              {!ready ? 'Loading court…' : 'PLAY VS AI'}
              <ForwardIcon />
            </Button>
            <div className="tr-secondary-row">
              <Button className="tr-mode" onClick={() => setScreen('career')}>
                <span>✦</span>
                <b>Career</b>
                <small>Targets, returns & points</small>
              </Button>
              <Button
                className="tr-mode"
                onClick={() => (onLobby ? onLobby() : setScreen('online'))}
              >
                <span>◎</span>
                <b>Play online</b>
                <small>Challenge a friend</small>
              </Button>
            </div>
            <div className="tr-options">
              <label>
                Court
                <select
                  aria-label="Court surface"
                  value={surface}
                  onChange={(e) => {
                    const next = e.target.value as Surface;
                    setSurface(next);
                    frame.current.config.surface = next;
                  }}
                >
                  <option value="hard">Hard</option>
                  <option value="clay">Clay</option>
                  <option value="grass">Grass</option>
                </select>
              </label>
              <label>
                Match
                <select
                  aria-label="Match length"
                  value={format}
                  onChange={(e) => setFormat(e.target.value)}
                >
                  <option value="quick">1 game</option>
                  <option value="set">1 set</option>
                  <option value="full">3 sets</option>
                </select>
              </label>
            </div>
            <div className="tr-home-footer">
              <button onClick={() => setScreen('help')}>How to play</button>
              <span>3D · TOUCH · SOUND</span>
              <button onClick={() => setScreen('credits')}>Credits</button>
            </div>
          </div>
        </div>
      )}
      {!practicing && screen === 'career' && (
        <div className="tr-panel">
          <Button
            variant="ghost"
            className="tr-back"
            onClick={() => setScreen('home')}
          >
            ← Court
          </Button>
          {practiceButton}
          <ArcadeCareer
            career={career}
            stops={TOUR}
            theme="tr"
            disabled={busy || !ready}
            onPlay={index => start('career', index)}
          />
          <div className="tr-training">
            <h3>
              Train your player <small>2 points per upgrade</small>
            </h3>
            {TRAINING.map(({ name, gain }, i) => (
              <Button
                key={name}
                className="tr-upgrade"
                aria-label={`${name}, level ${career.upgrades[i]} of 3. ${gain} per level`}
                disabled={busy || career.credits < 2 || career.upgrades[i] >= 3}
                onClick={() => train(i)}
              >
                <span>
                  {name}
                  <small>{gain} per level</small>
                </span>
                <span className="tr-upgrade-level">
                  {'●'.repeat(career.upgrades[i])}
                  {'○'.repeat(3 - career.upgrades[i])}
                </span>
                <b>{career.upgrades[i] >= 3 ? 'Max' : '+'}</b>
              </Button>
            ))}
            <small className="tr-save-note">
              Power scales with your swing. Soft taps and lobs keep their usual pace.
            </small>
          </div>
          {inline && (
            <small className="tr-save-note">
              Preview career lasts for this session. The full game saves
              progress.
            </small>
          )}
        </div>
      )}
      {screen === 'online' && (
        <div className="tr-panel tr-online-panel">
          <Button
            variant="ghost"
            className="tr-back"
            onClick={() => setScreen('home')}
          >
            ← Court
          </Button>
          <span className="tr-eyebrow">HEAD TO HEAD</span>
          <h2>Meet on court.</h2>
          <p>
            Create a room, then share its code with a friend. Both players use
            the full game.
          </p>
          {services.online ? (
            <>
              <Button
                className="tr-primary"
                disabled={busy}
                onClick={() => openRoom(false)}
              >
                CREATE ROOM<ForwardIcon />
              </Button>
              <div className="tr-or">OR JOIN A FRIEND</div>
              <label className="tr-room-label">
                Room code
                <input
                  value={code}
                  maxLength={6}
                  placeholder="ABC123"
                  autoCapitalize="characters"
                  autoComplete="off"
                  onChange={(e) =>
                    setCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
                    )
                  }
                />
              </label>
              <Button
                className="tr-secondary"
                disabled={busy || code.length !== 6}
                onClick={() => openRoom(true)}
              >
                JOIN ROOM
              </Button>
              <small>
                First to 3 games · tie-break at 3–3 · no AI substitution
              </small>
            </>
          ) : (
            <div className="tr-online-info">
              <b>Online rooms are in the full game.</b>
              <p>
                You can play AI matches and try the career here. Open the
                full-game link beside this preview to play with a friend.
              </p>
              <Button className="tr-primary" onClick={() => start(format)}>
                PLAY VS AI
              </Button>
            </div>
          )}
        </div>
      )}
      {screen === 'help' && (
        <div className="tr-panel">
          <Button
            variant="ghost"
            className="tr-back"
            onClick={() => setScreen('home')}
          >
            ← Court
          </Button>
          <span className="tr-eyebrow">FIRST RALLY</span>
          <h2>Make your move.</h2>
          <ol className="tr-help">
            <li>
              <b>Serve</b>
              <p>
                Tap a spot inside the opposite service box to place a soft
                serve there, or swipe toward it for more pace.
              </p>
            </li>
            <li>
              <b>Return</b>
              <p>
                Your player moves to intercept the ball. Tap the far court to
                choose where your return lands, or swipe toward open space.
                You can queue the return during
                the opponent’s toss. Your shot plays when the ball is in reach
                after the first legal bounce.
              </p>
            </li>
            <li>
              <b>Find the space</b>
              <p>
                Swipe toward the opponent and angle your finger left or right to
                steer. The direction follows your movement, wherever the gesture
                starts on screen. Tap the stroke badge to choose drive, topspin,
                slice or lob without changing your swipe direction.
              </p>
            </li>
            <li>
              <b>Manual movement</b>
              <p>
                Open the stroke menu and switch off Auto movement. Tap or drag
                on the left pad to run. White marks your player, lime your
                destination and blue the bounce. Use your other thumb to swipe
                or place a shot on the Aim pad.
              </p>
            </li>
            <li>
              <b>Precision placement</b>
              <p>
                Open Aim pad to see the receiving half from above. The orange dot
                is your opponent. The correct service box fills the pad on your
                serve. Tap for a controlled shot, or hold to add pace and drag
                to adjust. Lift outside the pad to cancel.
              </p>
            </li>
            <li>
              <b>Close line calls</b>
              <p>
                A bounce on or close to a line is replayed after the point.
                Watch the slow-motion approach and the ball mark with the IN or
                OUT decision. Play resumes automatically.
              </p>
            </li>
          </ol>
          <p className="tr-rules-note">
            Two bounces, a net shot, or landing outside the singles lines loses
            the point. Win deuce by two points. Full matches are best of three
            six-game sets.
          </p>
          <Button className="tr-primary" onClick={() => start(format)}>
            LET’S PLAY<ForwardIcon />
          </Button>
        </div>
      )}
      {screen === 'credits' && (
        <div className="tr-panel">
          <Button
            variant="ghost"
            className="tr-back"
            onClick={() => setScreen('home')}
          >
            ← Court
          </Button>
          <span className="tr-eyebrow">MADE FOR THE COURT</span>
          <h2>
            Open assets.
            <br />
            Original tennis.
          </h2>
          <p>
            Turi: the user-supplied Tirana Streets character, with his original
            face, black outfit and UÇK emblem.
          </p>
          <p>
            Opponent athlete models:{' '}
            <a
              href="https://quaternius.com/packs/universalbasecharacters.html"
              target="_blank"
              rel="noreferrer"
            >
              Quaternius Universal Base Characters
            </a>
            , CC0. Tennis kits and skeletal movement adapted for this game.
          </p>
          <p>
            Impact and footstep samples:{' '}
            <a
              href="https://kenney.nl/assets/impact-sounds"
              target="_blank"
              rel="noreferrer"
            >
              Kenney Impact Sounds
            </a>
            , CC0. Crowd and match stings synthesized.
          </p>
          <p>
            Court, rackets, match simulation, career, and interface created for
            Tennis Royal. Three.js and React are MIT licensed.
          </p>
          <small>
            All opponents in solo and career modes are AI. Career events and
            names are fictional.
          </small>
        </div>
      )}
      {!practicing && !replaying && paused && screen === 'match' && (
        <div
          className="tr-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Match paused"
        >
          <div className="tr-modal-card">
            <span className="tr-eyebrow">TAKE A BREATHER</span>
            <h2>Match paused.</h2>
            {practiceButton}
            {watchRally}
            <div className="tr-settings">
              {!drill && !room && hud.config.ai && (
                <label>
                  <span>Opponent<small>Changes pace and reactions</small></span>
                  <select aria-label="Exhibition opponent" value={hud.config.difficulty}
                    onChange={e => {
                      const level = Number(e.currentTarget.value);
                      if (setExhibitionLevel(frame.current, level)) {
                        exhibitionLevel.current = level;
                        updateHud();
                      }
                    }}>
                    {AI_LEVELS.map((level,i) => <option key={level} value={i}>{level}</option>)}
                  </select>
                </label>
              )}
              {detailedOptions.length>0 && !drill && !room && hud.config.ai && ['quick','set','full'].includes(modeRef.current) && (
                <>
                  {(automaticRosterApplied ? (['player'] as const) : (['player','opponent'] as const)).map(target=>{
                    const isPlayer=target==='player';
                    const availability=isPlayer?detailAvailability:opponentDetailAvailability;
                    const label=isPlayer?'Player appearance':'AI opponent appearance';
                    const canSwapPlayer=isPlayer&&!!automaticOpponent&&detailStatus==='selected'&&detailTarget==='opponent'&&!eco;
                    const restoreLabel=isPlayer?'Use Turi':'Restore default opponent';
                    return <label key={target}>
                      <span>{label}<small>{detailHint(target)}</small></span>
                      {detailStatus==='selected'&&detailTarget===target?
                        <button type="button" className="tr-appearance-restore" aria-label={restoreLabel} onClick={resetDetailedAppearance}>{restoreLabel}</button> :
                        <select aria-label={label} value="" onChange={e=>void (canSwapPlayer?choosePlayerInsteadOfAutomatic(e.currentTarget.value):chooseDetailedAppearance(e.currentTarget.value,target))}
                          disabled={!canSwapPlayer&&(detailStatus!=='default'||availability!=='ready')}>
                          <option value="" disabled>{canSwapPlayer?'Choose player (standard AI)':detailStatus==='loading'&&detailTarget===target?'Loading…':detailStatus!=='default'||availability==='used'?'Default':isPlayer?'Choose player':'Choose opponent'}</option>
                          {(isPlayer?detailedOptions:opponentDetailedOptions).map(option=><option key={option.id} value={option.id}>{option.name}</option>)}
                        </select>}
                    </label>;
                  })}
                  {automaticRosterApplied && <p role="status">{automaticOpponent?`AI opponent: ${opponentDetailedOptions.find(option=>option.id===automaticOpponent)?.name || 'Randomly selected'} · this match`:'Standard AI opponent · one high-detail actor per court'}</p>}
                </>
              )}
              <label>
                <span>
                  Auto movement<small>{assist ? 'Player follows the ball' : 'Run with the left pad'}</small>
                </span>
                <input
                  type="checkbox"
                  checked={assist}
                  onChange={(e) => setAssist(e.target.checked)}
                />
              </label>
              <label>
                <span>
                  Coaching hints<small>Blue marks the bounce. Lime shows your aim.</small>
                </span>
                <input
                  type="checkbox"
                  checked={hints}
                  onChange={(e) => setHints(e.target.checked)}
                />
              </label>
              <label>
                <span>
                  Battery saver<small>Lower resolution, fewer shadows</small>
                </span>
                <input
                  type="checkbox"
                  checked={eco}
                  onChange={(e) => { if(e.target.checked)resetDetailedAppearance();setEco(e.target.checked); }}
                />
              </label>
              <label>
                <span>Sound</span>
                <input
                  type="checkbox"
                  checked={!muted}
                  onChange={(e) => {
                    unlock();
                    setMuted(!e.target.checked);
                  }}
                />
              </label>
            </div>
            <Button className="tr-primary" onClick={pause}>
              BACK TO COURT<ForwardIcon />
            </Button>
            <Button
              className="tr-secondary"
              onClick={() => setConfirmExit(true)}
            >
              LEAVE MATCH
            </Button>
          </div>
        </div>
      )}
      {!practicing && !replaying && hud.phase === 'over' && !reviewActive(hud) && screen === 'match' && (
        <div className="tr-modal" role="dialog" aria-modal="true" aria-label="Match results">
          <div className="tr-modal-card tr-results">
            <span className="tr-eyebrow">{drill ? drill.task.name : 'GAME. SET. MATCH.'}</span>
            <h2>
              {drill ? (hud.winner === 0 ? 'Task complete.' : 'Try again.')
                : room && hud.winner === null
                ? 'Match closed.'
                : hud.winner === own
                  ? 'You win.'
                  : 'Opponent wins.'}
            </h2>
            {room && (
              <p>
                {room.settlement?.status === 'refunded'
                  ? 'Stakes refunded.'
                  : room.settlement?.status === 'finished'
                    ? 'Stake settlement complete.'
                    : 'Settling stakes… Please wait.'}
              </p>
            )}
            <p>
              {drill ? `${drillUnit} · ${drill.score}/${drill.task.goal}` :
                [opponentName, ...hud.score.history.map((s) => `${s[own]}–${s[op]}`)].join(' · ')}
            </p>
            <div
              className="tr-result-stats"
              aria-label={
                room ? 'Your stats since joining' : 'Your match stats'
              }
            >
              <div>
                <b>{drill ? drill.attemptsUsed : stats.current.points[own]}</b>
                <span>{drill ? 'Attempts used' : 'Points won'}</span>
              </div>
              <div>
                <b>{stats.current.shots[own]}</b>
                <span>Shots hit</span>
              </div>
              <div>
                <b>{hud.bestRally}</b>
                <span>Best rally</span>
              </div>
            </div>
            {stats.current.shots[0] + stats.current.shots[1] > 0 && (
              <div className="tr-stroke-report" aria-label="Strokes by player">
                <div className="tr-report-title">
                  <span>You</span><span>Shots played</span><span>Opponent</span>
                </div>
                {[{value:'serve' as const,label:'Serve'}, ...STROKES].map(({value,label}) => {
                  const counts = stats.current.strokes[value];
                  const total = counts[own] + counts[op];
                  if (!total) return null;
                  const width = (seat: Seat) => (100 * counts[seat] /
                    Math.max(...stats.current.shots, 1)) + '%';
                  return (
                    <div key={value} className="tr-report-row" aria-label={label}>
                      <b>{counts[own]}</b>
                      <i><span style={{width:width(own)}}/></i>
                      <span>{label}</span>
                      <i><span style={{width:width(op)}}/></i>
                      <b>{counts[op]}</b>
                    </div>
                  );
                })}
              </div>
            )}
            {room && (
              <small className="tr-session-note">
                Shot and point stats since joining
              </small>
            )}
            {drill && (
              <p role="status">
                {saveState === 'saved' ? 'Training result saved.' :
                  saveState === 'failed' ? 'Could not save your result.' : 'Saving training result…'}
              </p>
            )}
            {drill && saveState === 'failed' && (
              <Button className="tr-secondary" onClick={saveDrillResult}>Retry save</Button>
            )}
            {watchRally}
            {practiceButton}
            <Button className="tr-primary" disabled={awaitingSave} onClick={exit}>
              {modeRef.current === 'career'
                ? 'BACK TO CAREER'
                : 'BACK TO COURT'}
              <ForwardIcon />
            </Button>
            {modeRef.current !== 'career' && !room && (
              <Button
                className="tr-secondary"
                onClick={() => start(modeRef.current)}
              >
                REMATCH
              </Button>
            )}
          </div>
        </div>
      )}
      {!practicing && !replaying && room && !room.joined && screen === 'match' && (
        <div className="tr-wait">
          <b>{onLobby ? 'Match found' : room.code}</b>
          <p>
            {onLobby
              ? 'Waiting for your opponent to load the court.'
              : 'Share this code with your opponent.'}
          </p>
          <Button className="tr-secondary" onClick={exit}>
            {onLobby ? 'LEAVE MATCH' : 'CANCEL ROOM'}
          </Button>
        </div>
      )}
      {!practicing && !replaying && room && room.joined && (
        <button
          className="tr-leave-online"
          onClick={() => { clearTouch(); setConfirmExit(true); }}
        >
          Leave
        </button>
      )}
      {confirmExit && (
        <div
          className="tr-modal tr-confirm"
          role="dialog"
          aria-modal="true"
          aria-label="Leave this match?"
        >
          <div className="tr-modal-card">
            <h2>Leave this match?</h2>
            <p>
              {room
                ? 'Leaving retires you from this online match.'
                : 'Your current match will end.'}
            </p>
            <Button
              className="tr-primary"
              onClick={() => setConfirmExit(false)}
            >
              KEEP PLAYING
            </Button>
            <Button className="tr-secondary" onClick={exit}>
              LEAVE MATCH
            </Button>
          </div>
        </div>
      )}
      {(error || notice) && (
        <div className="tr-toast" role={error ? 'alert' : 'status'}>
          {error || notice}
          <button
            aria-label="Dismiss message"
            onClick={() => {
              setError('');
              setNotice('');
            }}
          >
            ×
          </button>
        </div>
      )}
    </div>
  );
}

