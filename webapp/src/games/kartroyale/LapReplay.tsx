import React,{useEffect,useMemo,useRef,useState} from 'react';
import {Activity,ArrowRight,Pause,Play,RotateCcw,X} from 'lucide-react';
import {formatTime} from './raceClock';
import type {RecordedLap} from './ghostLap.mjs';
import {defaultPair,replayScene} from './replayCurves';
import './lapReplay.css';

type Props={mode?:'VS AI'|'CAREER';entries:readonly RecordedLap[];initialComparison?:RecordedLap;circuit:string;onPractice?:(entry:RecordedLap,sector:number)=>boolean};
const label=(lap:number)=>lap?'Lap '+lap:'Prior best';
const colours=['#baff68','#64dffc'];
const rates=[.5,1,2,4];
const delta=(seconds:number)=>{
  const centiseconds=Math.round(Math.abs(seconds)*100);
  return (centiseconds===0?'':seconds<0?'−':'+')+(centiseconds/100).toFixed(2);
};

export function LapReplay(props:Props) {
  const [open,setOpen]=useState(false);
  return <>
    <button type="button" className="rr-open-replay" aria-haspopup="dialog" onClick={()=>setOpen(true)}>
      <Activity size={18}/> Review lap replay <ArrowRight size={18}/>
    </button>
    {open&&<ReviewDialog {...props} close={()=>setOpen(false)}/>}
  </>;
}

export function ReviewDialog({entries,initialComparison,circuit,close,onPractice,mode='VS AI'}:Props & {close:()=>void}) {
  const modal=useRef<HTMLDialogElement>(null);
  const [a,b]=defaultPair(entries);
  const [first,setFirst]=useState(a);
  // Career compares with the incoming record or the next fastest lap.
  // Preserve the chronological picker order and the existing VS AI default.
  const [second,setSecond]=useState<RecordedLap|undefined>(initialComparison ?? b);
  const [practiceError,setPracticeError]=useState(false);
  const [sector,setSector]=useState(0);
  const [elapsed,setElapsed]=useState(0);
  const [rate,setRate]=useState(1);
  const [playing,setPlaying]=useState(false);
  const scene=useMemo(()=>replayScene(second?[first,second]:[first],sector),[first,second,sector]);
  const {duration,series}=scene;
  const ended=elapsed>=duration;
  const focus=first.ghost.sectors.map((s,i)=>s-(second?.ghost.sectors[i]??0));
  const loss=Math.max(...focus);
  const drill=sector||(second&&loss>=.005?1+focus.indexOf(loss):1);
  const gap=second?series[0].duration-series[1].duration:0;
  const frames=series.map(s=>s.frame(elapsed));
  const seek=(time:number)=>{
    setPlaying(false);
    // Chromium rounds fractional range maxima. A scrub to the end must
    // reach the final recorded pose and present the replay action.
    setElapsed(duration-time<1e-6 ? duration : time);
  };
  function changeLap(index:number,lap:number) {
    setPracticeError(false);
    const selected=entries.find(e=>e.lap===lap)!;
    if(index===0) {
      if(second===selected)setSecond(first);
      setFirst(selected);
    } else {
      if(first===selected&&second)setFirst(second);
      setSecond(selected);
    }
    seek(0);
  }

  useEffect(()=>{
    const el=modal.current!;
    el.showModal();
    const pause=()=>setPlaying(false);
    window.addEventListener('blur',pause);
    document.addEventListener('visibilitychange',pause);
    return ()=>{
      el.close();
      window.removeEventListener('blur',pause);
      document.removeEventListener('visibilitychange',pause);
    };
  },[]);
  useEffect(()=>{
    if(!playing||ended)return;
    let previous=performance.now(),id=0;
    const tick=(now:number)=>{
      if(now-previous>=1000/30) {
        const step=(now-previous)*rate/1000;
        previous=now;
        setElapsed(value=>Math.min(duration,value+step));
      }
      id=requestAnimationFrame(tick);
    };
    id=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(id);
  },[playing,rate,duration,ended]);

  return <dialog ref={modal} className="rr-trace" aria-label="Lap replay" onCancel={close}>
    <div className="rr-trace-head">
      <div><small>{mode} &nbsp; / &nbsp; LAP REPLAY</small><strong>{circuit}</strong></div>
      <button type="button" aria-label="Close lap replay" onClick={close}><X size={20}/></button>
    </div>
    <div className="rr-trace-drivers">
      {series.map((s,i)=><div key={i} style={{color:colours[i]}}>
        {entries.length>1?<select aria-label={i?'Comparison lap':'Selected lap'} value={s.lap}
          onChange={e=>changeLap(i,Number(e.target.value))}>
          {entries.map(e=><option key={e.lap} value={e.lap}>{label(e.lap)}</option>)}
        </select>:<strong>{label(s.lap)}</strong>}
        <div><b>{formatTime(s.duration)}</b><span>{frames[i].done?'FINISH':Math.round(frames[i].speed)+' km/h'}</span></div>
      </div>)}
    </div>
    <div className="rr-trace-map">
      <svg viewBox="0 0 304 184" role="img" aria-label="Kart positions on the recorded racing lines">
        {series.map((s,i)=><polyline key={i} fill="none" stroke="#203847" strokeWidth="10" points={s.line}
          strokeLinejoin="round" strokeLinecap="round"/>)}
        {series.map((s,i)=><polyline key={i} fill="none" stroke={colours[i]} opacity={i ? .95 : .68}
          strokeWidth={i?2:3} strokeDasharray={i?'4 5':undefined} strokeLinejoin="round" points={s.line}/>)}
        {sector===0&&[1,2,3].map(gate=>{
          const p=series[0].frame(first.ghost.sectors.slice(0,gate).reduce((a,b)=>a+b,0));
          return <circle key={gate} cx={p.x} cy={p.y} r="3" fill="#111f2f" stroke="#fff" strokeWidth="1.2"/>;
        })}
        <rect x={series[0].frame(duration).x-4} y={series[0].frame(duration).y-4} width="8" height="8" fill="#fff" stroke="#111f2f" />
        {frames.map((p,i)=><g key={i} transform={`translate(${p.x} ${p.y}) rotate(${180-p.yaw*180/Math.PI})`}>
          {i?<circle r="11" fill="none" stroke={colours[i]} strokeWidth="3"/>:
            <path d="M0 -10 L7 7 L0 4 L-7 7Z" stroke="#0a1921" strokeWidth="2" strokeLinejoin="round" fill={colours[i]}/>}
        </g>)}
      </svg>
    </div>
    <div className="rr-trace-axis">
      <span>Ground speed · est.</span>
      {second&&<b>{label(first.lap)} {delta(gap)} s</b>}
    </div>
    <div className="rr-trace-speed">
      <svg viewBox="0 0 304 52" preserveAspectRatio="none" aria-hidden="true">
        {series.map((s,i)=><polyline key={i} points={s.speeds} fill="none" stroke={colours[i]}
          strokeWidth="1.7" strokeDasharray={i?'4 3':undefined} strokeLinejoin="round"/>)}
        <path d={`M${304*elapsed/duration},0v52`} stroke="white" strokeWidth="2"/>
      </svg>
      <input type="range" min={0} max={duration} step="any" value={elapsed}
        aria-label="Replay position" aria-valuetext={formatTime(elapsed)}
        onPointerDown={()=>setPlaying(false)} onChange={e=>seek(Number(e.target.value))}/>
    </div>
    <div className="rr-trace-player">
      <button type="button" aria-label={ended?'Replay from start':playing?'Pause replay':'Play replay'}
        onClick={()=>{if(ended)setElapsed(0);setPlaying(ended||!playing);}}>
        {ended?<RotateCcw size={19}/>:playing?<Pause size={19}/>:<Play size={19}/>}
      </button>
      <time>{formatTime(elapsed)} <span>/ {formatTime(duration)}</span></time>
      <button type="button" aria-label="Playback speed" onClick={()=>setRate(rates[(rates.indexOf(rate)+1)%rates.length])}>{rate}×</button>
    </div>
    <div className="rr-trace-splits" role="group" aria-label="Choose lap or sector">
      {['Full','S1','S2','S3','S4'].map((name,i)=><button type="button" key={i}
        aria-pressed={i===sector} onClick={()=>{setPracticeError(false);setSector(i);seek(0);}}>
        {name}
        {second&&<span>{delta(i?focus[i-1]:first.ghost.time-second.ghost.time)}</span>}
      </button>)}
    </div>
    {onPractice&&<button type="button" className="rr-practice-start" onClick={()=>{
      if(onPractice(first,drill))close();
      else setPracticeError(true);
    }}>Drive S{drill} · {label(first.lap)} <span>{formatTime(first.ghost.sectors[drill-1])}<ArrowRight size={17}/></span></button>}
    {practiceError&&<p role="alert">This recording does not match the circuit. Try another lap or sector.</p>}
    <footer>
      {second?`Compare ${label(first.lap).toLowerCase()} with ${label(second.lap).toLowerCase()}. Negative splits are faster. `:''}
      Tap a sector to restart from its gate. Drag the speed graph to scrub.
    </footer>
  </dialog>;
}
