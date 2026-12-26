import { ReturnLab, type Pace } from './returnLab';
import { ReturnPanel } from './ReturnPanel';
import { ArcadeCareer } from '../ArcadeCareer';
import React, { useEffect, useRef, useState } from 'react';
import { TableTennisRenderer } from './render';
import { TableTennisAudio } from './audio';
import {
  advance,
  canQueueSwing,
  createMatch,
  queuedReturn,
  stampSwing,
  neutralInput,
  setInput,
  Input,
  MatchState,
  Seat,
  Shot
} from './engine';
import {
  Career,
  GameServices,
  RoomSnapshot,
  freshCareer,
  normalizeCareer,
  type ArcadeDrill,
  careerDrill,
  TOUR
} from './career';
import { CHARACTERS, ARENAS, type AppearanceChoices } from './options';
import { isDetailedTTId, detailedLocalAppearances, dataSaverEnabled } from './detailedLocalActor.mjs';
import { createMatchAiRoster, eligibleArenaAiIdentities } from '../shared/matchAiRoster.mjs';
import { createAiAppearanceAdmission } from '../shared/aiAppearanceAdmission.mjs';
import { NEUTRAL_DETAIL_PROFILES } from '../tiranastreets-november/street-career/neutralDetailRoster.mjs';
import { TAP_POWER } from '../../../../shared/tabletennis/swipe';
import { TableTouches, touchShot, type TouchResult } from './touch';
import {
  BroadcastScoreboard,
  MatchReport,
  type PlayerIdentity
} from './BroadcastScoreboard';
const drillUnits = {
  target: 'targets hit',
  defend: 'returns landed',
  score: 'points won'
};
export type Launch = {
  mode: string;
  returns?: boolean;
  arena: string;
  format: string;
  character: string;
  tableId?: string;
};
export default function TableTennisGame({
  services,
  launch,
  onLobby,
  profile = { name: 'You' },
  appearanceChoices,
  inline = false
}: {
  services: GameServices;
  launch?: Launch;
  onLobby?: () => void;
  profile?: PlayerIdentity;
  appearanceChoices?: AppearanceChoices;
  inline?: boolean;
}) {
  const characterChoices = appearanceChoices?.characters || CHARACTERS;
  const arenaChoices = appearanceChoices?.arenas || ARENAS;
  const [detailedAttempted,setDetailedAttempted] = useState(false);
  const [detailedOpponent,setDetailedOpponent] = useState<string>('');
  const [automaticOpponent,setAutomaticOpponent]=useState('');
  const [automaticRosterApplied,setAutomaticRosterApplied]=useState(false);
  const [autoSwitching,setAutoSwitching]=useState(false);
  const preparingLocalCourt=useRef(false);
  const autoSource=useRef<{scene:TableTennisRenderer;owner:object}|null>(null);
  const autoAiRoster=useRef(createMatchAiRoster());
  const autoAiAdmission=useRef(createAiAppearanceAdmission());
  // Appearance pilot is an explicit local AI session choice, not a saved
  // preference or a room/network character. Existing launch choice is untouched.
  const detailedOptions = !inline && launch?.mode === 'ai' && !launch.returns && !dataSaverEnabled()
    ? detailedLocalAppearances() : [];
  const court = useRef<HTMLDivElement>(null),
    resumeButton = useRef<HTMLButtonElement>(null),
    host = useRef<HTMLDivElement>(null),
    renderer = useRef<TableTennisRenderer | null>(null),
    audio = useRef<TableTennisAudio | null>(null);
  const lab = useRef<ReturnLab | null>(null);
  const frame = useRef<MatchState>(createMatch()),
    input = useRef<Input>(neutralInput()),
    room = useRef<RoomSnapshot | null>(null),
    modeRef = useRef('ai'),
    careerId = useRef(''),
    saveStarted = useRef(false),
    syncing = useRef(false),
    epoch = useRef(0);
  const [view, setView] = useState('home'),
    [score, setScore] = useState(frame.current),
    [career, setCareer] = useState<Career>(freshCareer()),
    [arena, setArena] = useState(launch?.arena || 'dancingHall'),
    [character, setCharacter] = useState(launch?.character || 'turi'),
    [format, setFormat] = useState(launch?.format || 'quick');
  const [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [busy, setBusy] = useState(false),
    [paused, setPaused] = useState(false),
    [sound, setSound] = useState(true),
    [auto, setAuto] = useState(false),
    [shot, setShot] = useState<Shot>('drive'),
    [power, setPower] = useState(TAP_POWER),
    [touchActive, setTouchActive] = useState(false),
    [trail, setTrail] = useState<{ x: number; y: number }[]>([]),
    [feedbackUntil, setFeedbackUntil] = useState(0),
    [network, setNetwork] = useState(''),
    [saveStatus, setSaveStatus] = useState<
      'idle' | 'saving' | 'saved' | 'error'
    >('idle'),
    [help, setHelp] = useState(false),
    [graphics, setGraphics] = useState(true);
  const active = useRef(false),
    pauseRef = useRef(false),
    mounted = useRef(true),
    lastEvent = useRef(0),
    seat = room.current?.seat ?? 0;
  const touches = useRef(new TableTouches());
  const captured = useRef(new Map<number, HTMLElement>());
  const drag = useRef<{
    x: number;
    y: number;
    playerX: number;
    playerZ: number;
    turnId: number | null;
  } | null>(null);
  const previousPhase = useRef(frame.current.phase);
  const waitingForSave = saveStatus === 'idle' || saveStatus === 'saving';
  function releaseCapture(id: number) {
    const element = captured.current.get(id);
    captured.current.delete(id);
    if (element?.hasPointerCapture(id)) element.releasePointerCapture(id);
  }
  function cancelGesture() {
    touches.current.clear();
    drag.current = null;
    for (const id of captured.current.keys()) releaseCapture(id);
    input.current.assist = true;
    input.current.moveX = null;
    input.current.moveZ = null;
    setTouchActive(false);
    setTrail([]);
  }
  function resume() {
    cancelGesture();
    pauseRef.current = false;
    setPaused(false);
    court.current?.focus({ preventScroll: true });
  }
  useEffect(() => {
    if (paused) resumeButton.current?.focus({ preventScroll: true });
  }, [paused]);
  function canSwing() {
    const s = frame.current,
      n = room.current?.seat ?? 0;
    return (
      active.current &&
      !pauseRef.current &&
      (!room.current || room.current.joined) &&
      canQueueSwing(s, n)
    );
  }
  function pause() {
    if (frame.current.phase === 'over' || lab.current?.menu) return;
    cancelGesture();
    pauseRef.current = !room.current;
    setPaused(true);
  }
  async function saveCareer() {
    const { practice, bestRally } = frame.current;
    if (
      saveStarted.current ||
      !careerId.current ||
      !practice ||
      frame.current.phase !== 'over'
    )
      return;
    const generation = epoch.current;
    saveStarted.current = true;
    setSaveStatus('saving');
    try {
      const c = await services.finishCareer(
        careerId.current,
        practice.score,
        practice.attemptsUsed,
        bestRally
      );
      if (mounted.current && generation === epoch.current) {
        setCareer(normalizeCareer(c));
        setSaveStatus('saved');
      }
    } catch {
      if (mounted.current && generation === epoch.current)
        setSaveStatus('error');
    }
  }
  async function chooseLocalDetailInsteadOfAutomatic(id:string){
    const scene=renderer.current,previous=autoSource.current,generation=epoch.current;
    // The user can resume while the two sequential loads are in flight.
    // Keep the appearance request alive until this particular AI match ends.
    const current=()=>mounted.current&&generation===epoch.current&&renderer.current===scene&&modeRef.current==='ai'&&!room.current;
    if(!pauseRef.current||!scene||!previous||previous.scene!==scene||!automaticOpponent||autoSwitching||!detailedOptions.some(c=>c.id===id)||!current()||dataSaverEnabled())return;
    setAutoSwitching(true);
    try{
      if(!await scene.rearmRetiredAutomaticOpponent(arena,character,'athlete-female',current)||!autoAiAdmission.current.retire(previous.owner,true))return;
      autoSource.current=null;
      let unavailable=false;
      try{await scene.appearance(arena,[id,'athlete-female'],true,()=>{unavailable=true;},current);}catch{unavailable=true;}
      if(!mounted.current||generation!==epoch.current||renderer.current!==scene)return;
      const installed=current()&&!unavailable&&scene.hasMountedDetailedSeat(0,id);
      setCharacter(installed?id:character);setDetailedAttempted(true);setDetailedOpponent('');setAutomaticOpponent('');
    }finally{if(mounted.current&&generation===epoch.current)setAutoSwitching(false);}
  }
  function retrySave() {
    saveStarted.current = false;
    void saveCareer();
  }
  async function start(mode = 'ai', taskIndex?: number) {
    if (busy) return;
    cancelGesture();
    setFeedbackUntil(0);
    audio.current?.unlock();
    setBusy(true);
    setError('');
    setNotice('');
    setPaused(false);
    pauseRef.current = false;
    const generation = ++epoch.current;
    lab.current = null;
    try {
      let config = {
        ai: true,
        gamesToWin: format === 'quick' ? 1 : format === 'full' ? 3 : 2,
        upgrades: [0, 0, 0],
        firstServer: (inline || Math.random() < 0.5 ? 0 : 1) as Seat,
        seed: Date.now() >>> 0
      };
      let drill: ArcadeDrill | undefined;
      if (mode === 'career') {
        const r = await services.startCareer(taskIndex);
        if (generation !== epoch.current) return;
        careerId.current = r.id;
        r.career = normalizeCareer(r.career);
        setCareer(r.career);
        drill = careerDrill(r.career, r.taskIndex);
        setArena(TOUR[drill.tour].arena);
        config = {
          ...config,
          upgrades: r.career.upgrades
        };
      } else careerId.current = '';
      if (mode === 'online') {
        const r = await services.joinRoom(launch?.tableId || '');
        if (generation !== epoch.current) {
          void services.leaveRoom(r.code);
          return;
        }
        room.current = r;
        frame.current = r.state;
        setNetwork(r.joined ? 'Connected' : 'Waiting for opponent');
      } else {
        room.current = null;
        if (mode === 'returns') lab.current = new ReturnLab();
        frame.current = lab.current?.state ?? createMatch(config, drill);
      }
      saveStarted.current = false;
      setSaveStatus('idle');
      modeRef.current = mode;
      lastEvent.current = frame.current.eventId;
      input.current = {
        ...neutralInput(),
        swing: frame.current.inputs[room.current?.seat ?? 0].swing,
        shot,
        aim: 0,
        power,
        autoHit: !lab.current && !drill && auto
      };
      // Preserve the existing single-source/detail budget and actual
      // original local Turi. Start only after ordinary base actors are ready.
      const scene=renderer.current;
      if(!inline&&launch?.mode==='ai'&&!launch.returns&&mode==='ai'&&character==='turi'&&scene?.canOfferDetailedLocalAppearance()&&!dataSaverEnabled()){
        active.current=false;
        preparingLocalCourt.current=true;
        const current=()=>mounted.current&&generation===epoch.current&&renderer.current===scene&&!room.current;
        const previous=autoSource.current;
        let slotAvailable=!detailedAttempted;
        if(previous?.scene===scene&&await scene.rearmRetiredAutomaticOpponent(arena,character,'athlete-female',current)&&autoAiAdmission.current.retire(previous.owner,true)){
          autoSource.current=null;slotAvailable=true;
        }
        if(!current())return;
        if(slotAvailable){
          // The normal appearance effect may still be loading the first court.
          const deadline=performance.now()+8000;
          while(current()&&!scene.automaticOpponentReady(character,'athlete-female')&&performance.now()<deadline)
            await new Promise(resolve=>setTimeout(resolve,50));
          if(!current())return;
          if(scene.automaticOpponentReady(character,'athlete-female')){
            const matchKey='table-tennis-local-'+generation;
            const eligible=eligibleArenaAiIdentities(detailedOptions,NEUTRAL_DETAIL_PROFILES);
            const assignment=autoAiRoster.current.begin(matchKey,{eligible,excludedIds:[character]});
            const owner={};
            const ticket=autoAiAdmission.current.claim({matchKey,assignment,scene:owner,ready:true,allowed:true});
            if(ticket){
              autoSource.current={scene,owner};
              let unavailable=false;
              try{await scene.appearance(arena,[character,ticket.id],true,()=>{unavailable=true;},current);}catch{unavailable=true;}
              if(!current())return;
              const installed=!unavailable&&scene.hasMountedDetailedOpponent(ticket.id);
              autoAiAdmission.current.settle(owner,ticket,installed);
              setDetailedAttempted(true);setDetailedOpponent(installed?ticket.id:'');
              setAutomaticOpponent(installed?ticket.id:'');setAutomaticRosterApplied(installed);
            }
          }else{setDetailedOpponent('');setAutomaticOpponent('');setAutomaticRosterApplied(false);}
        }
      }else if(!autoSource.current){setAutomaticRosterApplied(false);}
      active.current = true;
      setScore({ ...frame.current });
      if (view === 'match') court.current?.focus({ preventScroll: true });
      setView('match');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      if(generation===epoch.current) preparingLocalCourt.current=false;
      if (mounted.current) setBusy(false);
    }
  }
  function exit() {
    if (
      frame.current.practice &&
      frame.current.phase === 'over' &&
      waitingForSave
    )
      return;
    cancelGesture();
    epoch.current++;
    active.current = false;
    preparingLocalCourt.current=false;
    lab.current = null;
    pauseRef.current = false;
    setPaused(false);
    if (room.current) {
      void services.leaveRoom(room.current.code).catch(() => {});
      room.current = null;
    }
    if (modeRef.current === 'career') setView('career');
    else if (onLobby) onLobby();
    else setView('home');
  }
  function beginReturns(pace: Pace, retry = false) {
    if (!lab.current?.menu) return;
    cancelGesture();
    audio.current?.unlock();
    lab.current.start(pace, retry);
    frame.current = lab.current.state;
    input.current = { ...neutralInput(), autoHit: false };
    setFeedbackUntil(0);
    setScore({ ...frame.current });
    court.current?.focus({ preventScroll: true });
  }
  function hit(target: Input['target'] = null) {
    if (!canSwing()) return;
    audio.current?.unlock();
    input.current.direction = null;
    input.current.target = target;
    input.current.power = TAP_POWER;
    input.current.shot = 'drive';
    setShot('drive');
    setPower(TAP_POWER);
    setFeedbackUntil(frame.current.time + 0.8);
    stampSwing(frame.current, room.current?.seat ?? 0, input.current);
  }
  useEffect(() => {
    mounted.current = true;
    audio.current = new TableTennisAudio();
    let raf = 0,
      last = performance.now(),
      ui = 0,
      nextSync = 0;
    try {
      if (host.current)
        renderer.current = new TableTennisRenderer(host.current, (m) =>
          setNotice(m)
        );
    } catch {
      setGraphics(false);
      setError(
        'This browser could not start 3D graphics. Open the game in a WebGL-capable browser.'
      );
    }
    const tick = (t: number) => {
      if (!mounted.current) return;
      const dt = Math.max(0, Math.min(0.25, (t - last) / 1000));
      last = t;
      if (active.current) {
        if (
          previousPhase.current !== frame.current.phase &&
          (frame.current.phase === 'point' || frame.current.phase === 'over')
        ) {
          cancelGesture();
          // An online match can finish behind the local pause sheet.
          if (frame.current.phase === 'over') setPaused(false);
          input.current.direction = null;
          input.current.target = null;
        }
        previousPhase.current = frame.current.phase;
        if (room.current) {
          if (!syncing.current && t > nextSync) {
            nextSync = t + 50;
            syncing.current = true;
            const current = room.current.code,
              generation = epoch.current;
            services
              .syncRoom(current, input.current)
              .then((r) => {
                if (generation !== epoch.current) return;
                room.current = r;
                frame.current = r.state;
                setNetwork(
                  r.joined
                    ? Date.now() - r.peerSeen > 12000
                      ? 'Opponent reconnecting'
                      : 'Connected'
                    : 'Waiting for opponent'
                );
              })
              .catch(() => {
                if (generation === epoch.current) setNetwork('Reconnecting…');
              })
              .finally(() => {
                syncing.current = false;
              });
          }
        } else if (lab.current && !pauseRef.current) {
          const stage = lab.current.stage;
          lab.current.advance(dt, input.current);
          frame.current = lab.current.state;
          if (stage !== lab.current.stage) {
            if (lab.current.stage === 'result') cancelGesture();
            setScore({ ...frame.current });
          }
        } else if (!pauseRef.current) {
          setInput(frame.current, 0, input.current);
          for (let elapsed = dt; elapsed > 0; elapsed -= 0.1)
            advance(frame.current, Math.min(0.1, elapsed));
        }
        for (const e of frame.current.events)
          if (e.id > lastEvent.current) {
            if (e.type === 'point' || e.type === 'win') {
              if (!lab.current || lab.current.attempts.at(-1)?.score === 3)
                renderer.current?.cheer();
            }
            const eventState = frame.current;
            const cameraSide = (room.current?.seat ?? 0) === 0 ? 1 : -1;
            const end = eventState.endsSwapped ? -1 : 1;
            audio.current?.play(
              e.type,
              Math.min(
                1,
                Math.hypot(
                  eventState.ball.vx,
                  eventState.ball.vy,
                  eventState.ball.vz
                ) / 10
              ),
              eventState.ball.x * cameraSide * end
            );
            lastEvent.current = e.id;
          }
        if (
          frame.current.phase === 'over' &&
          modeRef.current === 'career' &&
          !saveStarted.current
        )
          void saveCareer();
      }
      // Leave the previous frame in place under the pause sheet while GLBs
      // are decoded. The match clock and online sync stay independent.
      if (!preparingLocalCourt.current) renderer.current?.draw(
        frame.current,
        room.current?.seat ?? 0,
        active.current,
        lab.current,
        pauseRef.current
      );
      if (t - ui > 100) {
        ui = t;
        setScore({
          ...frame.current,
          score: {
            ...frame.current.score,
            points: [...frame.current.score.points],
            games: [...frame.current.score.games]
          }
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const hidden = () => {
      if (document.hidden) cancelGesture();
      if (document.hidden && !room.current && active.current && !lab.current?.menu && frame.current.phase !== 'over') {
        pauseRef.current = true;
        setPaused(true);
      }
    };
    document.addEventListener('visibilitychange', hidden);
    return () => {
      mounted.current = false;
      cancelGesture();
      epoch.current++;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', hidden);
      renderer.current?.dispose();
      renderer.current = null;
      audio.current?.dispose();
    };
  }, [services]);
  const actor0 = room.current
    ? room.current.players?.[0]?.character ||
      (seat === 0 ? character : 'athlete-male')
    : character;
  const actor1 = room.current
    ? room.current.players?.[1]?.character ||
      (seat === 1 ? character : 'athlete-female')
    : detailedOpponent || (character === 'athlete-female'
      ? 'athlete-male-gold'
      : 'athlete-female');
  const detailedReady = renderer.current?.canOfferDetailedLocalAppearance() === true;
  const allowDetailedLocal = Boolean(detailedOptions.some(c=>c.id===actor0 || c.id===actor1) && detailedAttempted &&
    !room.current && modeRef.current === 'ai' && seat === 0 && view === 'match');
  useEffect(() => {
    if(automaticOpponent&&view==='match'&&!allowDetailedLocal){setDetailedOpponent('');setAutomaticOpponent('');}
    void renderer.current?.appearance(arena, [actor0, actor1], allowDetailedLocal,
      () => {setCharacter(previous => isDetailedTTId(previous) ? 'turi' : previous);setDetailedOpponent('');setAutomaticOpponent('');});
  }, [arena, actor0, actor1, graphics, allowDetailedLocal]);
  useEffect(() => {
    let alive = true;
    if (launch?.mode === 'career') {
      services
        .career()
        .then((c) => {
          if (alive) {
            setCareer(normalizeCareer(c));
            setView('career');
          }
        })
        .catch((e) => {
          if (alive) setError(e.message);
        });
    } else if (launch) {
      void start(launch.mode === 'ai' && launch.returns ? 'returns' : launch.mode);
    }
    return () => {
      alive = false;
    };
  }, [launch, services]);
  const openCareer = async () => {
    audio.current?.unlock();
    setBusy(true);
    try {
      setCareer(normalizeCareer(await services.career()));
      setView('career');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  function finishTouch(stroke: TouchResult, gesture: typeof drag.current) {
    if (paused) {
      if (
        stroke.fingers === 2 &&
        stroke.kind === 'swipe' &&
        stroke.travelY > 80
      )
        exit();
      else if (stroke.kind === 'tap' || stroke.kind === 'menu') resume();
      return;
    }
    if (frame.current.phase === 'over') {
      if (saveStatus === 'error') {
        retrySave();
        return;
      }
      if (stroke.kind === 'menu' || modeRef.current !== 'ai') exit();
      else if (stroke.kind === 'tap') void start();
      return;
    }
    if (stroke.kind === 'menu') {
      pause();
      return;
    }
    if (!gesture || gesture.turnId !== frame.current.turnId || !canSwing()) return;
    const selected = touchShot(
      stroke,
      frame.current.phase === 'rally' && frame.current.ball.y > 1.12
    );
    audio.current?.play('swish', stroke.power);
    input.current.power = stroke.power;
    input.current.shot = selected;
    input.current.target =
      stroke.kind === 'tap'
        ? (renderer.current?.tapPoint(gesture.x, gesture.y) ?? null)
        : null;
    input.current.direction =
      renderer.current?.shotDirection(stroke.dx, stroke.dy, frame.current) ??
      null;
    stampSwing(frame.current, room.current?.seat ?? 0, input.current);
    setPower(stroke.power);
    setShot(selected);
    setFeedbackUntil(frame.current.time + 0.8);
  }
  const pointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      view !== 'match' || lab.current?.menu ||
      e.button !== 0 ||
      (e.target as HTMLElement).closest('input,select,option,label,a,button')
    )
      return;
    audio.current?.unlock();
    if (!touches.current.fingers.size) {
      const p = frame.current.players[room.current?.seat ?? 0];
      drag.current = {
        x: e.clientX,
        y: e.clientY,
        playerX: p.x,
        playerZ: p.z,
        turnId: !paused && canSwing() ? frame.current.turnId : null
      };
    }
    touches.current.down(
      e.pointerId,
      e.clientX,
      e.clientY,
      e.timeStamp,
      e.currentTarget.clientWidth
    );
    if (e.pointerId === touches.current.primary) {
      const bounds = e.currentTarget.getBoundingClientRect();
      setTrail([{ x: e.clientX - bounds.left, y: e.clientY - bounds.top }]);
    }
    captured.current.set(e.pointerId, e.currentTarget);
    e.currentTarget.setPointerCapture(e.pointerId);
    if (!paused && frame.current.phase !== 'over') {
      setTouchActive(true);
      setPower(TAP_POWER);
    }
  };
  const pointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!touches.current.fingers.has(e.pointerId)) return;
    const samples = e.nativeEvent.getCoalescedEvents?.() || [];
    for (const sample of samples)
      touches.current.move(
        e.pointerId,
        sample.clientX,
        sample.clientY,
        sample.timeStamp
      );
    touches.current.move(e.pointerId, e.clientX, e.clientY, e.timeStamp);
    if (e.pointerId === touches.current.primary) {
      const bounds = e.currentTarget.getBoundingClientRect();
      setTrail((points) => [
        ...points.slice(-18),
        { x: e.clientX - bounds.left, y: e.clientY - bounds.top }
      ]);
    }
    const stroke = touches.current.read();
    if (stroke) setPower(stroke.power);
    const d = drag.current,
      n = room.current?.seat ?? 0;
    if (
      d &&
      active.current &&
      e.pointerId === touches.current.primary &&
      frame.current.phase === 'rally' &&
      frame.current.ball.last === n &&
      d.turnId === null &&
      !paused
    ) {
      const s = frame.current;
      const offset = renderer.current?.moveOffset(
        {
          ...s,
          players: s.players.map((p, i) =>
            i === n ? { ...p, x: d.playerX, z: d.playerZ } : p
          )
        },
        n,
        e.clientX - d.x,
        e.clientY - d.y
      );
      if (offset) {
        input.current.assist = false;
        input.current.moveX = d.playerX + offset.x;
        input.current.moveZ = d.playerZ + offset.z;
      }
    }
  };
  const pointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    const stroke = touches.current.up(
      e.pointerId,
      e.clientX,
      e.clientY,
      e.timeStamp
    );
    releaseCapture(e.pointerId);
    if (!touches.current.fingers.size) {
      cancelGesture();
      if (stroke) finishTouch(stroke, gesture);
    }
  };
  const keyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const target = e.target;
    if (
      view !== 'match' || e.defaultPrevented || e.nativeEvent.isComposing ||
      !(target instanceof Element) ||
      target.closest('input,select,textarea,[contenteditable]:not([contenteditable="false"])')
    ) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (lab.current?.menu) exit();
      else paused ? resume() : pause();
    }
    // The court's shortcut must not replace the native action of a focused
    // menu button, result control or link.
    if (e.code === 'Space' && !e.repeat && !target.closest('button,a,[role="button"]')) {
      e.preventDefault();
      if (paused) resume();
      else if (frame.current.phase === 'over')
        modeRef.current === 'ai' ? void start() : exit();
      else hit();
    }
  };
  const r = score,
    incoming = r.phase !== 'serve' && canQueueSwing(r, seat),
    queued = queuedReturn(r, seat),
    online = modeRef.current === 'online' && view === 'match';
  return (
    <div
      className={`tt-game ${inline ? 'tt-inline' : ''}`}
      data-view={view}
      data-lab={lab.current ? 'returns' : undefined}
      ref={court}
      tabIndex={view === 'match' ? 0 : undefined}
      aria-label="Table tennis touch court"
      aria-describedby={lab.current ? undefined : 'tt-touch-help'}
      onPointerDown={pointerDown}
      onPointerMove={pointerMove}
      onPointerUp={pointerUp}
      onKeyDown={keyDown}
      onPointerCancel={() => cancelGesture()}
      onLostPointerCapture={(e) => {
        if (captured.current.has(e.pointerId)) cancelGesture();
      }}
      onContextMenu={(e) => {
        if (view === 'match') e.preventDefault();
      }}
    >
      {view !== 'match' && (
        <header className="tt-header">
          <button
            className="tt-brand"
            onClick={() => {
              if (view === 'match') {
                pause();
              } else if (onLobby) onLobby();
              else setView('home');
            }}
          >
            TABLE TENNIS <b>ROYAL</b>
          </button>
          <button
            className="tt-icon"
            aria-label={sound ? 'Mute sound' : 'Enable sound'}
            onClick={() => {
              audio.current?.unlock();
              setSound(!sound);
              if (audio.current) audio.current.enabled = !sound;
            }}
          >
            {sound ? 'Sound on' : 'Muted'}
          </button>
        </header>
      )}
      <div className="tt-scene" ref={host} />
      <div className="tt-vignette" />
      {view === 'home' && (
        <>
          <div className="tt-hero">
            <span className="tt-eyebrow">THE NEXT RALLY IS YOURS</span>
            <h1>
              Small table.
              <br />
              <em>Big game.</em>
            </h1>
            <p>Real spin. Human rivals.</p>
          </div>
          <div className="tt-home-actions">
            <button
              className="tt-primary"
              disabled={busy || !graphics}
              onClick={() => start()}
            >
              {busy && launch?.mode==='ai' ? <span role="status">Preparing court…</span> : <>PLAY VS AI <span>↗</span></>}
            </button>
            <div className="tt-two">
              <button
                className="tt-secondary"
                disabled={busy}
                onClick={openCareer}
              >
                Arcade career
              </button>
              <button
                className="tt-secondary"
                onClick={() => {
                  if (onLobby) onLobby();
                  else setView('online');
                }}
              >
                Online · TPG
              </button>
            </div>
            <div className="tt-links">
              <button onClick={() => setView('setup')}>Players & arena</button>
              <button disabled={busy || !graphics} onClick={() => start('returns')}>Return Lab</button>
              <button onClick={() => setHelp(true)}>How to play</button>
              <button onClick={() => setView('credits')}>Credits</button>
            </div>
          </div>
        </>
      )}
      {view === 'match' && (
        <>
          {r.phase !== 'over' && !lab.current?.menu && <button
            className="tt-match-menu"
            aria-label="Pause and settings"
            onClick={pause}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 16 16"
              fill="currentColor" style={{ display: 'block', margin: 'auto' }}>
              <rect x="2" y="1" width="4" height="14" rx="1" />
              <rect x="10" y="1" width="4" height="14" rx="1" />
            </svg>
          </button>}
          {trail.length > 1 && (
            <svg className="tt-swipe-trail" aria-hidden="true">
              <polyline
                points={trail.map((p) => `${p.x},${p.y}`).join(' ')}
                fill="none"
                stroke="currentColor"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={trail[trail.length - 1].x}
                cy={trail[trail.length - 1].y}
                r="8"
                fill="currentColor"
              />
            </svg>
          )}
          {lab.current ? (
            <ReturnPanel lab={lab.current} start={beginReturns} leave={exit} aim={hit}/>
          ) : r.practice ? (
            <div className="tt-broadcast tt-drill-score" aria-live="polite">
              <strong>{r.practice.drill.name}</strong>
              <span>
                {r.practice.score} / {r.practice.drill.goal}{' '}
                {drillUnits[r.practice.drill.kind]}
                {' · Attempts left: '}
                {r.practice.drill.attempts - r.practice.attemptsUsed}
              </span>
              <small>{r.practice.drill.detail}</small>
            </div>
          ) : (
            <BroadcastScoreboard
              state={r}
              seat={seat}
              label={online ? 'TPG MATCH' : 'EXHIBITION'}
              players={
                online
                  ? [
                      room.current?.players?.[0] || { name: 'Player 1' },
                      room.current?.players?.[1] || { name: 'Player 2' }
                    ]
                  : [profile, { name: 'Pro AI' }]
              }
            />
          )}
          {!lab.current && <>
            <div className="tt-call" role="status">
              {queued ? (
                <span className="tt-queued">Return queued · {queued.shot}</span>
              ) : incoming && !r.inputs[seat].autoHit ? (
                'Tap or swipe to return'
              ) : r.phase === 'serve' ? (
                r.score.server === seat
                  ? 'Your serve · tap softly or swipe'
                  : 'Opponent serves'
              ) : (
                r.message
              )}
              {r.phase === 'rally' && <small>{r.rally} shot rally</small>}
            </div>
            <p
              id="tt-touch-help"
              className="tt-touch-help"
              data-visible={r.time < 8 || paused}
            >
              Tap a spot on the far half to place the ball · swipe for power
            </p>
          </>}
          {(touchActive || r.time < feedbackUntil) && !lab.current?.menu &&
            !paused &&
            r.phase !== 'over' && (
              <output className="tt-touch-feedback" aria-live="off">
                {shot} · {Math.round(power * 100)}%
                <span className="tt-power-track">
                  <span style={{ width: `${power * 100}%` }} />
                </span>
              </output>
            )}
          {online && <span className="tt-connection">{network}</span>}
        </>
      )}
      {view === 'setup' && (
        <section className="tt-panel">
          <button className="tt-back" onClick={() => setView('home')}>
            ← Back
          </button>
          <span className="tt-eyebrow">MAKE IT YOUR GAME</span>
          <h2>Players & arena</h2>
          <label>
            Human player
            <select
              value={character}
              onChange={(e) => setCharacter(e.target.value)}
            >
              {characterChoices.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.description}
                </option>
              ))}
            </select>
          </label>
          <label>
            Competition arena
            <select value={arena} onChange={(e) => setArena(e.target.value)}>
              {arenaChoices.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Match length
            <select value={format} onChange={(e) => setFormat(e.target.value)}>
              <option value="quick">One game to 11</option>
              <option value="set">Best of three games</option>
              <option value="full">Best of five games</option>
            </select>
          </label>
          <button className="tt-primary" onClick={() => setView('home')}>
            BACK TO TABLE <span>↗</span>
          </button>
        </section>
      )}
      {view === 'career' && (
        <section className="tt-panel tt-career-panel">
          <button
            className="tt-back"
            onClick={() => (onLobby ? onLobby() : setView('home'))}
          >
            ← Lobby
          </button>
          <ArcadeCareer
            career={career}
            stops={TOUR}
            theme="tt"
            disabled={busy || !graphics}
            onPlay={(index) => start('career', index)}
          />
          <div className="tt-training">
            {['Footwork', 'Power', 'Reach'].map((n, i) => (
              <button
                key={n}
                disabled={busy || career.credits < 2 || career.upgrades[i] >= 3}
                onClick={async () => {
                  setBusy(true);
                  try {
                    setCareer(normalizeCareer(await services.upgrade(i)));
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {n} {career.upgrades[i]}/3 <small>Train · 2 points</small>
              </button>
            ))}
          </div>
          <small>
            {services.online
              ? 'Career saves to your TonPlayGram account.'
              : 'Preview career lasts for this session.'}{' '}
            Skill points are for training; no wallet stake.
          </small>
        </section>
      )}
      {view === 'online' && (
        <section className="tt-panel">
          <button className="tt-back" onClick={() => setView('home')}>
            ← Back
          </button>
          <span className="tt-eyebrow">HEAD TO HEAD</span>
          <h2>Your TPG arena.</h2>
          <p>
            Online opponents and stake matchmaking are available through the
            Table Tennis Royal lobby in TonPlaygram. This preview supports AI
            and career play.
          </p>
          <button className="tt-primary" onClick={() => start()}>
            PLAY VS AI <span>↗</span>
          </button>
        </section>
      )}
      {view === 'credits' && (
        <section className="tt-panel">
          <button className="tt-back" onClick={() => setView('home')}>
            ← Back
          </button>
          <h2>Behind the rally</h2>
          <p>
            Turi: the user-supplied Tirana Streets character, with his original
            face, black outfit and UÇK emblem.
          </p>
          <p>
            Chess veteran: the Ready Player Me human already used by Chess
            Battle Royal, preserved with original attribution.
          </p>
          <p>
            Adrian and Maya:{' '}
            <a
              href="https://quaternius.com/packs/universalbasecharacters.html"
              target="_blank"
              rel="noreferrer"
            >
              Quaternius Universal Base Characters
            </a>
            , CC0. Luca and Nadia are sports-kit variations of these two models.
          </p>
          <p>
            Original indoor competition arenas, table, paddle, procedural
            animation, synthesized audio and shared table tennis simulation.
          </p>
        </section>
      )}
      {help && (
        <div className="tt-modal">
          <div>
            <span className="tt-eyebrow">YOUR FIRST RALLY</span>
            <h2>Serve. Aim. Spin.</h2>
            <p>
              Tap a spot on the far half to place the ball there. Tap elsewhere
              for a soft shot down the middle. Swipe faster for more power. The
              ball follows the direction of your finger on the screen, including
              diagonals.
            </p>
            <p>
              Footwork is assisted while you aim and hit. Drag between your
              shots to reposition. Fast swipes add topspin, a fast swipe on a
              high ball smashes, and a two-finger swipe adds backspin. Queue a
              return from the toss onward. Swipe again to replace it before
              contact. Your paddle still has to reach the ball after it bounces.
            </p>
            <p>
              Tap with two fingers for settings. Tap empty space to resume;
              swipe down with two fingers while in settings to return to the
              lobby. Space plays a soft shot and Escape opens settings.
            </p>
            <p>
              Win by two at 11. Two serves each; alternate every point from
              10–10. A serve clips the net and lands correctly? Replay it. No
              volleys.
            </p>
            <button className="tt-primary" onClick={() => setHelp(false)}>
              GOT IT <span>↗</span>
            </button>
          </div>
        </div>
      )}
      {paused && (
        <div className="tt-modal">
          <div role="dialog" aria-labelledby="tt-pause-title">
            <h2 id="tt-pause-title">
              {online ? 'Leave this match?' : 'Take a breather.'}
            </h2>
            {!online && (
              <div className="tt-pause-appearance">
                <label>
                  Player
                  <select
                    aria-label="Human player"
                    disabled={autoSwitching}
                    value={character}
                    onChange={(e) => {
                      const id = e.target.value;
                      if(isDetailedTTId(id)) {
                        if(automaticOpponent){void chooseLocalDetailInsteadOfAutomatic(id);return;}
                        if(!detailedOptions.some(c=>c.id===id) || detailedAttempted || online || modeRef.current !== 'ai' ||
                          !renderer.current?.canOfferDetailedLocalAppearance()) return;
                        setDetailedAttempted(true);
                        setCharacter(id);
                        return; // never persist this session-only opt-in
                      }
                      setCharacter(id);
                      if (!inline)
                        try {
                          localStorage.setItem(
                            'tableTennisSelectedHumanCharacter',
                            id
                          );
                        } catch {
                          /* Session choice still works. */
                        }
                    }}
                  >
                    {[...characterChoices, ...(modeRef.current === 'ai' ? detailedOptions.filter(c=>!detailedAttempted || c.id===character || !!automaticOpponent) : [])].map((c) => (
                      <option key={c.id} value={c.id} disabled={isDetailedTTId(c.id) && (!detailedReady || autoSwitching)}>
                        {isDetailedTTId(c.id) ? c.name + (detailedReady ? ' · High detail (this match)' : ' · High detail unavailable') : c.name}
                      </option>
                    ))}
                  </select>
                </label>
                {modeRef.current === 'ai' && automaticRosterApplied && <p role="status">{autoSwitching?'Loading player…':automaticOpponent?`AI opponent: ${detailedOptions.find(option=>option.id===automaticOpponent)?.name || 'Randomly selected'} · this match`:'Standard AI opponent · one high-detail actor per court'}</p>}
                {modeRef.current === 'ai' && !automaticRosterApplied && (detailedOpponent || !detailedAttempted) && detailedOptions.length>0 && (
                  <label>
                    AI opponent
                    <select aria-label="AI opponent" value={detailedOpponent || 'default'} onChange={e=>{
                      if(e.target.value==='default'){setDetailedOpponent('');return;}
                      if(!detailedOptions.some(c=>c.id===e.target.value) || detailedAttempted || !detailedReady || !renderer.current?.canOfferDetailedLocalAppearance())return;
                      setDetailedAttempted(true);setDetailedOpponent(e.target.value);
                    }}>
                      <option value="default">Default opponent</option>
                      {detailedOptions.map(c=><option key={c.id} value={c.id} disabled={!detailedReady}>{c.name} · High detail (this match)</option>)}
                    </select>
                  </label>
                )}
                <label>
                  Arena
                  <select
                    aria-label="Arena"
                    disabled={autoSwitching}
                    value={arena}
                    onChange={(e) => {
                      setArena(e.target.value);
                      if (!inline)
                        try {
                          localStorage.setItem(
                            'tableTennisSelectedArena',
                            e.target.value
                          );
                        } catch {
                          /* Session choice still works. */
                        }
                    }}
                  >
                    {arenaChoices.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            )}
            {online && (
              <p>
                Leaving counts as retirement. Your opponent wins the staked
                match.
              </p>
            )}
            <div className="tt-touch-settings">
              <label>
                <input
                  type="checkbox"
                  checked={sound}
                  onChange={(e) => {
                    audio.current?.unlock();
                    setSound(e.target.checked);
                    if (audio.current) audio.current.enabled = e.target.checked;
                  }}
                />{' '}
                Sound
              </label>
              {!r.practice && (
                <label>
                  <input
                    type="checkbox"
                    checked={auto}
                    onChange={(e) => {
                      setAuto(e.target.checked);
                      input.current.autoHit = e.target.checked;
                    }}
                  />{' '}
                  Automatic hitting
                </label>
              )}
            </div>
            <p className="tt-gesture-guide">
              One-finger swipe: drive or topspin.
              <br />
              Fast swipe on a high ball: smash.
              <br />
              Two-finger swipe: backspin.
            </p>
            <button className="tt-primary" ref={resumeButton} onClick={resume}>
              RESUME
            </button>
            <button className="tt-secondary" onClick={exit}>
              {online ? 'Retire from match' : 'Return to lobby'}
            </button>
            <p className="tt-touch-return">
              Tap empty space to resume.
              <br />
              Swipe down with two fingers to{' '}
              {online ? 'retire from this match' : 'return to the lobby'}.
            </p>
          </div>
        </div>
      )}
      {view === 'match' && r.phase === 'over' && !paused && (
        <div className="tt-modal">
          <div>
            <span className="tt-eyebrow">
              {r.practice ? r.practice.drill.name : 'MATCH COMPLETE'}
            </span>
            <h2>
              {r.practice
                ? r.winner === 0
                  ? 'Task cleared.'
                  : 'Try this task again.'
                : r.winner === seat
                  ? 'You win.'
                  : r.winner === null
                    ? 'Match refunded.'
                    : 'Next rally. Next chance.'}
            </h2>
            {r.practice ? (
              <p>
                {r.practice.score} of {r.practice.drill.goal}{' '}
                {drillUnits[r.practice.drill.kind]}
                {' · Attempts used: '}
                {r.practice.attemptsUsed}
              </p>
            ) : (
              <MatchReport state={r} seat={seat}/>
            )}
            {online && (
              <p>
                {room.current?.settlement?.status === 'finished'
                  ? 'TPG settlement complete.'
                  : room.current?.settlement?.status === 'refunded'
                    ? 'Stakes refunded.'
                    : 'TPG settlement pending.'}
              </p>
            )}
            {r.practice ? (
              <>
                {saveStatus === 'error' && (
                  <>
                    <p role="alert">Your result could not be saved.</p>
                    <button className="tt-primary" onClick={retrySave}>
                      Retry save
                    </button>
                  </>
                )}
                <button
                  className="tt-secondary"
                  disabled={waitingForSave}
                  onClick={exit}
                >
                  {waitingForSave ? 'Saving career result…' : 'Back to tasks'}
                </button>
              </>
            ) : (
              <div className="tt-result-actions">
                {!online && <button className="tt-primary" type="button" disabled={busy}
                  onClick={() => void start()}>Play again</button>}
                <button className="tt-secondary" type="button" onClick={exit}>Back to lobby</button>
              </div>
            )}
          </div>
        </div>
      )}
      {online && !room.current?.joined && r.phase !== 'over' && (
        <div className="tt-wait" role="status">
          Match found · waiting for your opponent to load the table
        </div>
      )}
      {(error || notice) && (
        <div className="tt-toast" role={error ? 'alert' : 'status'}>
          <span>{error || notice}</span>
          {view !== 'match' && (
            <button
              aria-label="Dismiss message"
              onClick={() => {
                setError('');
                setNotice('');
              }}
            >
              ×
            </button>
          )}
        </div>
      )}
    </div>
  );
}
