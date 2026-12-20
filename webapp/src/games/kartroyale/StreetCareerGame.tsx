import {LOCAL_RACING_DIFFICULTY} from './localRacingPolicy';
import React, { useEffect, useRef, useState } from 'react';
import { KartRenderer, type Frame, type Result } from './renderer';
import { KartAudio } from './audio';
import { KartControls } from './KartControls';
import { KARTS } from './simulation.mjs';
import { CAREER_COURSES, makeCareerCourse } from './careerCourses.mjs';
import { finishCareerTiming, timingPreference, type TimingReport } from './careerTiming.mjs';
import { TimingOption, TimingDebrief, CareerSplit } from './CareerSplitPanel';
import { PracticeReport, SectorHud, type Attempt } from './SectorChallenge';
import type { RecordedLap } from './ghostLap.mjs';
import { DrivingLineControl, drivingLineKey, readDrivingLine } from './DrivingLineControl';
import { CareerInRace, CareerLeague, nextEvent, RecoverButton, stages } from './CareerLeague';
import { createHeldRaceInput, readSteeringProfile, steeringProfileKey } from './heldRaceInput.mjs';
import { SteeringSetup } from './SteeringSetup';
import {
  loadStreetCareer,
  normalizeStreetCareer,
  saveStreetCareer,
  finishStreetStage,
  stageUnlocked,
  CAREER_PAINTS,
  RIBBON_PAINTS,
  ribbonProgress,
  type StreetStage
} from './streetCareer.mjs';
import { formatTime } from './career';
import { Award, Package, Pause } from 'lucide-react';
import './kart-controls.css';
import './streetCareer.css';
import './portraitRaceLayout.css';
import './careerLeague.css';
const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};
type RaceSummary = {
  id:string;
  title:string;
  detail:string;
  next?:StreetStage;
  report:TimingReport|null;
  paint?:typeof RIBBON_PAINTS[number];
};

function RibbonMeter({stage,frame}:{stage:StreetStage;frame:Frame}) {
  const {rank,condition,skill,met}=ribbonProgress(stage,frame.position,frame.health,frame.telemetry);
  return <small className="sc-ribbon-meter" data-met={met} aria-label="Ribbon goals">
    <Award size={13} aria-hidden="true"/>
    <b data-met={rank}>{stage.target===1?'Win':'Top '+stage.target}</b>
    <b data-met={skill}>Skill</b>
    <b data-met={condition}>90% kart</b>
  </small>;
}

export function StreetCareerGame({ onExit }: { onExit: () => void }) {
  const host = useRef<HTMLDivElement>(null),
    engine = useRef<KartRenderer | null>(null),
    audio = useRef<KartAudio | null>(null),
    held = useRef(createHeldRaceInput());
  const [profile, setProfile] = useState(() =>
      loadStreetCareer(storage(), CAREER_COURSES, KARTS)
    ),
    profileRef = useRef(profile);
  const [ready, setReady] = useState(false),
    [error, setError] = useState(''),
    [saved, setSaved] = useState(true),
    [hud, setHud] = useState<Frame | null>(null);
  const [racing, setRacing] = useState(false),
    [paused, setPaused] = useState(false),
    [suppliesOpen, setSuppliesOpen] = useState(false),
    [summary, setSummary] = useState<RaceSummary|null>(null),
    [practice,setPractice] = useState<Attempt|null>(null),
    [ghost,setGhost] = useState(()=>{
      try { return storage()?.getItem(timingPreference)==='on'; } catch { return false; }
    }),
    [selected,select] = useState(()=>stages.find(stage=>stage.id===profile.resume) ?? nextEvent(profile,'series')),
    [steering,setSteering] = useState(readSteeringProfile),
    [line, setLine] = useState(readDrivingLine),
    [muted, setMuted] = useState(false),
    [camera, setCamera] = useState<'driver' | 'chase'>('driver');
  const active = useRef<string | null>(null),
    done = useRef(true),
    pausedRef = useRef(false);
  profileRef.current = profile;
  const clear = () => {
    held.current.clear();
    engine.current?.clearInput();
  };
  const pause = (value: boolean) => {
    pausedRef.current = value;
    setPaused(value);
    clear();
    engine.current?.pause(value);
    if (value) {
      setSuppliesOpen(false);
      audio.current?.silence();
    }
  };
  const persist = (next: typeof profile) => {
    profileRef.current = next;
    setProfile(next);
    const saved=saveStreetCareer(storage(), next);
    setSaved(saved);
    return saved;
  };
  useEffect(() => {
    let alive = true;
    const sound = new KartAudio();
    audio.current = sound;
    let game: KartRenderer;
    try {
      game = new KartRenderer(
        host.current!,
        (frame) => {
          if (alive) {
            setHud(frame);
            sound.update(frame, !done.current && !pausedRef.current);
          }
        },
        (result: Result) => {
          if (!alive || done.current || !active.current || result.trackId!==active.current) return;
          done.current = true;
          clear();
          sound.silence();
          const out = finishStreetStage(
            profileRef.current,
            CAREER_COURSES,
            KARTS,
            active.current,
            result
          );
          const stage = stages.find(s=>s.id===active.current)!;
          const me = result.racers.find(r=>r.id===result.playerId);
          const place = me?.finished ? 'P'+(result.racers.indexOf(me)+1)+' · '+formatTime(me.finishTime) : 'DNF';
          const challenge = !profileRef.current.challenges[stage.id] && out.profile.challenges[stage.id];
          const ribbon = !profileRef.current.ribbons[stage.id] && out.profile.ribbons[stage.id];
          const paint = ribbon ? RIBBON_PAINTS.find(p=>p.count===Object.keys(out.profile.ribbons).length) : undefined;
          const previous = profileRef.current.best[stage.id], best = out.profile.best[stage.id];
          const improvement = previous && best < previous ? ' · Best by '+formatTime(previous-best) : '';
          const next = out.completed ? stages.find(s=>s.id===out.profile.resume && s.id!==stage.id) : undefined;
          const stored=persist(out.profile);
          const report=result.lapGhost
            ? finishCareerTiming(stored?storage():undefined,makeCareerCourse(stage.id),out.profile.loadout.kart,result)
            : null;
          setSummary({
            id:stage.id,report,next,paint,
            title:`${out.completed ? 'Stage completed' : 'Stage not cleared'} · +${out.bonus} career XP`,
            detail:`${stage.name} · ${place}${improvement}${challenge?' · Skill earned':''}${ribbon?' · Ribbon earned':''}`
          });
          select(next ?? stage);
          setRacing(false);
          setPaused(false);
          pausedRef.current = false;
        },
        (message) => {
          if (alive) setError(message);
        }
      );
      engine.current = game;
      game.setCameraMode('driver');
      void game
        .load(profileRef.current.loadout.kart)
        .then(() => {
          if (alive) {
            game.setKart(profileRef.current.loadout.kart);
            game.setColor(profileRef.current.loadout.paint);
            setReady(true);
          }
        })
        .catch((e) => {
          if (alive) setError(String(e));
        });
    } catch (e) {
      setError(String(e));
    }
    const blur = () => {
      if (!done.current) pause(true);
      else clear();
    };
    const hide = () => {
      if (document.hidden) blur();
    };
    const keys: Record<string, [string, number | boolean]> = {
      w: ['throttle', true],
      arrowup: ['throttle', true],
      s: ['brake', true],
      arrowdown: ['brake', true],
      a: ['steer', -1],
      arrowleft: ['steer', -1],
      d: ['steer', 1],
      arrowright: ['steer', 1],
      ' ': ['drift', true],
      shift: ['boost', true],
      e: ['useItem', true]
    };
    const down = (e: KeyboardEvent) => {
      if (done.current || e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        pause(!pausedRef.current);
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('input,select,textarea,[contenteditable="true"]') ||
          (e.key === ' ' && target?.closest?.('button'))) return;
      const value = keys[e.key.toLowerCase()];
      if (!value || pausedRef.current) return;
      e.preventDefault();
      held.current.hold(`key:${e.key.toLowerCase()}`, ...value);
      Object.assign(game.input, held.current.read());
    };
    const up = (e: KeyboardEvent) => {
      held.current.release(`key:${e.key.toLowerCase()}`);
      if (game) Object.assign(game.input, held.current.read());
    };
    window.addEventListener('blur', blur);
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      alive = false;
      done.current = true;
      window.removeEventListener('blur', blur);
      document.removeEventListener('visibilitychange', hide);
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      clear();
      game?.destroy();
      sound.destroy();
      engine.current = null;
    };
  }, []);
  const customize = (key: string, value: string) => {
    const next = normalizeStreetCareer(
      {
        ...profileRef.current,
        loadout: { ...profileRef.current.loadout, [key]: value }
      },
      CAREER_COURSES,
      KARTS
    );
    persist(next);
    engine.current?.setKart(next.loadout.kart);
    engine.current?.setColor(next.loadout.paint);
  };
  function start(id: string) {
    const stage = stages.find((s) => s.id === id);
    if (
      !ready ||
      !stage ||
      !stageUnlocked(profileRef.current, stages, id) ||
      !done.current
    )
      return;
    clear();
    setError('');
    setSummary(null);
    setHud(null);
    setSuppliesOpen(false);
    pausedRef.current = false;
    setPaused(false);
    try {
      engine.current!.setKart(profileRef.current.loadout.kart);
      engine.current!.setColor(profileRef.current.loadout.paint);
      active.current = id;
      done.current = false;
      audio.current?.unlock();
      engine.current!.startStreetCareer(
        id,
        LOCAL_RACING_DIFFICULTY,
        profileRef.current.loadout
      );
      engine.current!.setDrivingLine?.(line);
      if(ghost)engine.current!.enableCareerGhost();
      select(stage);
      setRacing(true);
    } catch (e) {
      done.current = true;
      setError(String(e));
    }
  }
  const board = () => {
    done.current = true;
    active.current = null;
    clear();
    audio.current?.silence();
    engine.current?.showGarage();
    setRacing(false);
    setPaused(false);
    pausedRef.current = false;
  };
  const practise = (entry:RecordedLap,sector:number) => {
    const game=engine.current;
    if(!game || !summary?.report?.entries.includes(entry))return false;
    const started=game.startSectorPractice(entry,sector,report=>{
      if(engine.current!==game)return;
      clear();
      audio.current?.silence();
      done.current=true;
      setPractice(prev=>prev&&{...prev,report,best:report.outcome==='finished'
        ?Math.min(prev.best??Infinity,report.elapsed):prev.best});
    });
    if(!started)return false;
    clear();
    audio.current?.unlock();
    active.current=null;
    done.current=false;
    pausedRef.current=false;
    setPaused(false);
    setSuppliesOpen(false);
    setHud(null);
    setPractice(prev=>{
      const same=prev?.entry===entry && prev.sector===sector;
      return {entry,sector,attempts:same?prev.attempts+1:1,best:same?prev.best:undefined};
    });
    setRacing(true);
    return true;
  };
  const backFromPractice=()=>{
    done.current=true;
    pausedRef.current=false;
    engine.current?.endSectorPractice();
    clear();
    audio.current?.silence();
    setPaused(false);
    setHud(null);
    setPractice(null);
    setRacing(false);
  };
  const hold = (id: string, key: string, value: number | boolean) => {
    if (done.current || pausedRef.current) return;
    held.current.hold(id, key, value);
    if (engine.current)
      Object.assign(engine.current.input, held.current.read());
  };
  const release = (id: string) => {
    held.current.release(id);
    if (engine.current)
      Object.assign(engine.current.input, held.current.read());
  };
  const exit = () => {
    board();
    onExit();
  };
  const supplyCount = (hud?.careerSupplies?.rocket ?? 0) + (hud?.careerSupplies?.shield ?? 0);
  const ribbons = Object.keys(profile.ribbons).length;
  const skills = Object.keys(profile.challenges).length;
  const nextPaint = RIBBON_PAINTS.find(p=>ribbons<p.count);
  return (
    <main className="street-career" data-practice={!!practice} aria-label="Tirana Racing Streets career">
      <div className="sc-canvas" ref={host} />
      {!racing && (
        <header>
          <div>
            <small>TIRANA RACING STREETS</small>
            <h1>Career</h1>
          </div>
          <button onClick={exit}>GARAGE</button>
        </header>
      )}
      {error && (
        <p className="sc-alert" role="alert">
          {error}
        </p>
      )}
      {practice?.report ? (
        <PracticeReport attempt={practice} start={practise} back={backFromPractice}/>
      ) : !racing ? (
        <section className="sc-board">
          <div className="sc-progress-line">
            <span>{Object.keys(profile.completed).length}/{stages.length} races cleared</span>
            <span>{skills} {skills===1?'skill':'skills'}</span>
            <b>{profile.xp} XP</b>
          </div>
          {!saved && (
            <p role="alert">
              Device save unavailable. Progress remains only in this session.
            </p>
          )}
          {summary && <section className="sc-summary" aria-label="Race result">
            <div role="status"><strong>{summary.title}</strong><span>{summary.detail}</span></div>
            {summary.paint && <button className="sc-paint-award"
              disabled={profile.loadout.paint===summary.paint.paint}
              onClick={()=>customize('paint',summary.paint!.paint)}>
              <i style={{background:summary.paint.paint}}/>
              {summary.paint.name} paint · {profile.loadout.paint===summary.paint.paint?'Equipped':'Equip'}
            </button>}
            <div className="sc-result-actions">
              <button onClick={()=>start(summary.id)} disabled={!ready}>Retry</button>
              {summary.next && <button className="sc-next-stage" onClick={()=>start(summary.next!.id)} disabled={!ready}>
                Next · {summary.next.name}
              </button>}
            </div>
          </section>}
          {summary?.report&&<TimingDebrief report={summary.report}
            circuit={stages.find(s=>s.id===summary.id)!.name} practice={practise}/>}
          <CareerLeague selected={selected} select={select} ready={ready} profile={profile} start={start}/>
          <div className="sc-ribbon-card">
            <Award size={20} aria-hidden="true"/>
            <div>
              <strong>{profile.ribbons[selected.id] ? 'Ribbon earned' : 'Earn a ribbon'} · {ribbons}/{stages.length}</strong>
              <p>Meet the rank and skill goals with 90% kart condition or better in the same race.</p>
            </div>
            {nextPaint ? <span><i style={{background:nextPaint.paint}}/>{nextPaint.name} paint · {ribbons}/{nextPaint.count}</span>
              : <span>All paints unlocked</span>}
          </div>
          <TimingOption enabled={ghost} kart={profile.loadout.kart} id={selected.id} toggle={()=>{
            setGhost(!ghost);
            try { storage()?.setItem(timingPreference,ghost?'off':'on'); } catch { /* Session only */ }
          }}/>
          <details>
          <summary>Driver & kart · {profile.loadout.driver==='turi'?'Turi':'Helmet'} · {KARTS.find(k=>k.id===profile.loadout.kart)?.name}</summary>
          <fieldset>
            <legend>Driver & kart</legend>
            <label>
              Driver
              <select
                value={profile.loadout.driver}
                onChange={(e) => customize('driver', e.target.value)}
              >
                <option value="turi">Turi · original character</option>
                <option value="helmet">Helmet racing driver</option>
              </select>
            </label>
            <label>
              Kart
              <select
                value={profile.loadout.kart}
                onChange={(e) => customize('kart', e.target.value)}
              >
                {KARTS.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Paint
              <select
                value={profile.loadout.paint}
                onChange={(e) => customize('paint', e.target.value)}
              >
                {CAREER_PAINTS.map((p, i) => (
                  <option value={p} key={p}>
                    {['Lime', 'Blue', 'Rose', 'Violet'][i]}
                  </option>
                ))}
                {RIBBON_PAINTS.map(p=>(
                  <option key={p.paint} value={p.paint} disabled={ribbons<p.count}>
                    {p.name} · {p.count===1?'1 ribbon':p.count+' ribbons'}
                  </option>
                ))}
              </select>
            </label>
          </fieldset>
          <fieldset>
            <legend>Starting supplies · refilled each stage</legend>
            <label>
              Ammunition
              <select
                value={profile.loadout.ammo}
                onChange={(e) => customize('ammo', e.target.value)}
              >
                <option value="single">1 rocket</option>
                <option disabled={profile.xp < 300} value="double">
                  2 rockets · 300 XP
                </option>
              </select>
            </label>
            <label>
              Shield
              <select
                value={profile.loadout.shield}
                onChange={(e) => customize('shield', e.target.value)}
              >
                <option value="single">1 shield charge</option>
                <option disabled={profile.xp < 600} value="double">
                  2 shield charges · 600 XP
                </option>
              </select>
            </label>
          </fieldset>
          </details>
          {!ready && !error && <p role="status">Loading the city and karts…</p>}
          <p className="sc-note">
            {selected.series==='return'?'Clear the matching Street series stage to race in reverse.':
              selected.series==='cup'?'Six new street circuits. Finish at the required rank to open the next round.':
                'Clear a stage to open its return leg and the next street race.'}
            {' '}Finish, podium, win and 90% condition each earn 25 XP once. Complete the skill and finish for another 50 XP once.
          </p>
          <p className="sc-note">Progress saves only on this device. Local XP and bonuses cannot be withdrawn.</p>
          <div className="sc-stages">
            {stages.filter(s=>s.series===selected.series).map((s) => (
              <article key={s.id}>
                  <small>{s.series==='return'?'RETURN':s.series==='cup'?'ROUND':'STAGE'} {s.number} {profile.completed[s.id]&&'· CLEARED'} {profile.ribbons[s.id]&&'· RIBBON'}</small>
                <h2>{s.name}</h2>
                <p>
                  {s.target===1?'Win':'Top '+s.target} · {s.reward} XP bonus
                </p>
                <p>
                  {profile.tasks[s.id]?.length || 0}/4 tasks
                  {profile.best[s.id]
                    ? ` · Best ${formatTime(profile.best[s.id])}`
                    : ''}
                </p>
                <p>{profile.challenges[s.id]?'✓':'☆'} {s.challenge.label}</p>
                <button
                  disabled={!ready || !stageUnlocked(profile, stages, s.id)}
                  onClick={() => start(s.id)}
                >
                  {profile.completed[s.id]
                    ? 'REPLAY'
                    : stageUnlocked(profile, stages, s.id)
                      ? 'RACE'
                      : 'LOCKED'}
                </button>
              </article>
            ))}
          </div>
        </section>
      ) : (
        <>
          <section className="sc-hud" aria-label="Career race status">
            <div className="sc-race-progress">
              <strong>{hud?.countdown
                ? `START ${hud.countdown}`
                : practice ? `S${practice.sector} · RUN ${practice.attempts}`
                : `LAP ${hud?.lap || 1}/3 · P${hud?.position || 1}`}</strong>
              {practice
                ? <span>{formatTime(hud?.practice?.elapsed||0)} · Target {formatTime(practice.entry.ghost.sectors[practice.sector-1])}</span>
                : <span>{formatTime(hud?.time || 0)} · <abbr title="Kart condition">{Math.floor(hud?.health ?? 100)}%</abbr></span>}
              {!practice && hud && !hud.countdown && !profile.ribbons[selected.id] &&
                <RibbonMeter stage={selected} frame={hud}/>}
            </div>
            {!paused && (
              <div className="sc-race-actions">
                {!practice&&<button
                  className="sc-icon-button"
                  type="button"
                  aria-label="Race supplies"
                  title="Race supplies"
                  aria-expanded={suppliesOpen}
                  aria-controls="sc-race-supplies"
                  onClick={() => setSuppliesOpen(!suppliesOpen)}
                >
                  <Package size={17} aria-hidden="true" /> <span>{supplyCount}</span>
                </button>}
                <button className="sc-icon-button" type="button" aria-label="Pause race" title="Pause race" onClick={() => pause(true)}>
                  <Pause size={18} aria-hidden="true" />
                </button>
              </div>
            )}
            {practice&&!paused&&!hud?.countdown&&hud?.practice&&<SectorHud live={hud.practice}/>}
            {!practice&&!paused&&!suppliesOpen&&<>
              <CareerInRace stage={selected} frame={hud}/>
              <CareerSplit frame={hud}/>
              <RecoverButton frame={hud} recover={()=>engine.current?.queueRecovery()}/>
            </>}
            <div id="sc-race-supplies" className="sc-supplies" hidden={!suppliesOpen || paused}>
              <small>Load an empty pickup slot. With a rocket, tap SHOOT once or press E.</small>
              {(['rocket', 'shield'] as const).map((kind) => (
                <button
                  key={kind}
                  disabled={paused || !!hud?.countdown || !!hud?.raceItem || !hud?.careerSupplies?.[kind]}
                  onClick={() => {
                    engine.current?.equipStreetSupply(kind);
                    setSuppliesOpen(false);
                  }}
                >
                  LOAD {kind.toUpperCase()} · {hud?.careerSupplies?.[kind] ?? 0}
                </button>
              ))}
            </div>
          </section>
          <KartControls
            steeringProfile={steering}
            showPickups={!practice}
            hold={hold}
            release={release}
            disabled={paused}
            boost={hud?.boost || 0}
            boostEvent={hud?.boostEvent}
            raceItem={hud?.raceItem}
            itemShield={hud?.itemShield} tireDamage={hud?.tireDamage}
            raceItemCues={hud?.raceItemCues}
            reversing={hud?.reversing}
            drifting={hud?.drifting}
            driftCharge={hud?.driftCharge}
            turbo={hud?.turbo}
          />
          {paused && (
            <section className="sc-pause" aria-label="Career paused">
              <h2>Paused · {practice?'Sector '+practice.sector:selected.name}</h2>
              <button onClick={() => pause(false)}>CONTINUE</button>
              <div className="sc-pause-options">
                <button onClick={() => {
                  const next = camera === 'driver' ? 'chase' : 'driver';
                  setCamera(next);
                  engine.current?.setCameraMode(next);
                }}>
                  {camera === 'driver' ? 'CHASE CAMERA' : 'DRIVER CAMERA'}
                </button>
                <button onClick={() => {
                  setMuted(!muted);
                  audio.current?.setMuted(!muted);
                }}>
                  {muted ? 'UNMUTE' : 'MUTE'}
                </button>
              </div>
              <SteeringSetup mode={steering} select={mode=>{
                setSteering(mode);
                try { storage()?.setItem(steeringProfileKey,mode); } catch { /* Keep the session preference. */ }
              }}/>
              {practice?<button onClick={()=>practise(practice.entry,practice.sector)}>RESTART SECTOR</button>:<>
              <DrivingLineControl mode={line} select={mode=>{
                setLine(mode);
                engine.current?.setDrivingLine?.(mode);
                try { storage()?.setItem(drivingLineKey,mode); } catch { /* Session preference */ }
              }}/>
              <button onClick={()=>{ done.current=true; start(selected.id); }}>RESTART RACE</button>
              </>}
              <button onClick={practice?backFromPractice:board}>{practice?'BACK TO RESULTS':'RETURN TO CAREER'}</button>
              <button onClick={exit}>EXIT TO GARAGE</button>
              <p>{practice?'Sector practice keeps your race results and XP unchanged.':'Leaving an unfinished race earns no stage rewards.'}</p>
            </section>
          )}
        </>
      )}
    </main>
  );
}
