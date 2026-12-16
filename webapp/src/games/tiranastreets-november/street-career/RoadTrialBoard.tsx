import {useMemo,useState} from 'react';
import {ArrowRight,Flag,Timer} from 'lucide-react';
import {ROAD_TRIALS,trialMedal,type RoadTrials,type TrialCommand,type TrialCourse} from './roadTrials.mjs';
import type {SessionLap} from './trialGhost.mjs';
import './road-trials.css';

function clock(ms:number,precise=true) {
  const minutes=Math.floor(ms/60000);
  const seconds=String(Math.floor(ms/1000)%60).padStart(2,'0');
  return minutes+':'+seconds+(precise?'.'+String(ms%1000).padStart(3,'0').slice(0,2):'');
}
function delta(ms:number) {
  return (ms>0?'+':ms<0?'−':'')+(Math.abs(ms)/1000).toFixed(2)+' s';
}

// Simplified north-up outlines of the drive routes, in WORLD metres. The live
// ribbon still uses the street graph and replans at every gate and detour.
const outlines={
  pyramid:{bounds:'-246 128 490 662',path:'M37 271 L127 704 -49 741 -159 212 18 175 Z'},
  toptani:{bounds:'-54 -64 640 500',path:'M47 275 L66 362 134 347 139 374 301 339 Q461 301 519 229 L493 124 Q483 90 427 60 L327 -2 51 38 Q24 48 10 83 Z'}
};
function CourseMap({course,stage,lap,ms}:{course:TrialCourse;stage:number;lap?:SessionLap;ms:number}) {
  const {bounds,path}=outlines[course.id];
  const trace=useMemo(()=>{
    if(!lap)return;
    // Sample the recorded line only when the reference changes. Include
    // detours outside the suggested route in the journal preview.
    const [x,z,w,h]=bounds.split(' ').map(Number);
    let left=x,top=z,right=x+w,bottom=z+h;
    const points=[];
    for(let i=0;i<=200;i++){
      const p=lap.pose(i*lap.timeMs/200)!;
      left=Math.min(left,p.x-40); right=Math.max(right,p.x+40);
      top=Math.min(top,p.z-40); bottom=Math.max(bottom,p.z+40);
      points.push(p.x.toFixed(1)+','+p.z.toFixed(1));
    }
    return {bounds:[left,top,right-left,bottom-top].join(' '),points:points.join(' ')};
  },[lap,bounds]);
  const pose=lap?.pose(ms);
  return <svg className="tsc-trial-outline" viewBox={trace?.bounds??bounds} role="img" aria-label={course.name+' route'}>
    <path d={path} fill="none" stroke="#527784" strokeWidth="19" strokeLinejoin="round"/>
    <path d={path} fill="none" stroke="#ace7d9" strokeWidth="7" strokeLinejoin="round"/>
    {trace&&<polyline points={trace.points} stroke="#45b3ff" strokeWidth="12" strokeLinejoin="round" fill="none"/>}
    {course.gates.map(({x,z},i)=><g key={i} transform={'translate('+x+' '+z+')'}>
      <circle r="56" fill={stage%course.gates.length===i?'#ffcc83':'#b5efde'} stroke="#0b2834" strokeWidth="5"/>
      <text y="26" fill="#103341" fontSize="72" fontWeight="800" textAnchor="middle">{i||'S'}</text>
    </g>)}
    {pose&&<path transform={'translate('+pose.x+' '+pose.z+') rotate('+(-pose.heading*180/Math.PI)+')'}
      d="M0 -36 L26 28 L0 16 L-26 28 Z" fill="#198cff" stroke="#eafaff" strokeWidth="8" strokeLinejoin="round"/>}
  </svg>;
}

function CoursePreview({trials,course,choose}:{trials:RoadTrials;course:TrialCourse;choose:(choice:TrialCommand)=>void}) {
  const lap=trials.sessionLap(course.id);
  const [ms,seek]=useState(()=>lap?Math.round(lap.timeMs/3):0);
  const speed=lap?.pose(ms)?.speed;
  return <>
    <div className="tsc-trial-plan">
      <CourseMap course={course} stage={trials.active?.stage??0} lap={lap} ms={ms}/>
      <div>
        <strong>{course.metres.toLocaleString('en-US')} m · {course.gates.length} gates</strong>
        <span>Gold {clock(course.gold*1000,false)}</span>
        <span>Silver {clock(course.silver*1000,false)}</span>
        <span>Bronze for finishing</span>
      </div>
    </div>
    {lap&&<section className="tsc-trial-ghost" aria-label="Session ghost">
      <div>
        <strong>Session best <time>{clock(lap.timeMs)}</time></strong>
        <button type="button" aria-pressed={trials.showGhost} aria-label="Show session ghost"
          onClick={()=>choose('ghost')}>Ghost {trials.showGhost?'on':'off'}</button>
      </div>
      <p>The blue car replays this lap and fades as you pass. Drag to review your line.</p>
      <div><time>{clock(ms)}</time><output>{Math.round(Math.abs(speed??0)*3.6)} km/h</output></div>
      <input type="range" min={0} max={lap.timeMs} step={1} value={ms}
        aria-label="Review session lap" aria-valuetext={clock(ms)} onChange={e=>seek(e.currentTarget.valueAsNumber)}/>
    </section>}
  </>;
}

export function RoadTrialBoard({trials,onSelect}:{trials:RoadTrials;onSelect:(command:TrialCommand)=>boolean}) {
  const {active,result,records}=trials;
  const [selected,select]=useState(active?.course??result?.course??ROAD_TRIALS[0]);
  const [error,setError]=useState(false);
  const course=active?.course??selected;
  const {id,gates}=course;
  const last=result?.course.id===id?result:null;
  const record=records[id],best=record?.splits.at(-1);
  const splits=active?.splits??last?.splits;
  const reference=last?last.previous:record?.splits;
  const choose=(command:TrialCommand)=>setError(!onSelect(command));
  return <details className="tsc-trials" open={!!active||!!result}>
    <summary><Timer size={18} aria-hidden/> Road time trials
      <span>{active?course.name:Object.keys(records).length+' / '+ROAD_TRIALS.length+' complete'}</span>
    </summary>
    {!active&&<div className="tsc-trial-choices" role="group" aria-label="Time trial course">
      {ROAD_TRIALS.map(item=><button type="button" key={item.id} aria-pressed={item.id===id}
        onClick={()=>select(item)}>{item.name}</button>)}
    </div>}
    <CoursePreview key={id} course={course} trials={trials} choose={choose}/>
    {best&&record&&<p className="tsc-trial-best">Best {clock(best)} · {trialMedal(course,best)} · {record.runs} {record.runs===1?'lap':'laps'}</p>}
    {last&&<b>{last.improved?'Personal best':'Last lap'} · {trialMedal(course,last.splits.at(-1)!)}</b>}
    <ol aria-label="Gate times">
      {[...gates,gates[0]].map((gate,i)=>{
        const split=splits?.[i-1],previous=reference?.[i-1];
        return <li key={i} aria-current={active?.stage===i?'step':undefined}>
          <span>{i===0?'Start':i===gates.length?'Finish':i} · {gate.name}</span>
          {split!==undefined&&previous!==undefined&&
            <small data-behind={split>previous}>{delta(split-previous)}</small>}
          {split!==undefined?<time>{clock(split)}</time>:previous!==undefined&&<small>Best {clock(previous)}</small>}
        </li>;
      })}
    </ol>
    <p>Drive through the start at Rinia Park, pass each gate in order and return to the start. Stay in one vehicle. Exiting resets the clock and gates.</p>
    <p>Menus pause the clock. A story job ends the attempt. Finish a lap to race its ghost. Reloading the city keeps best times and clears ghosts.</p>
    <div className="tsc-trial-choices">
      <button type="button" onClick={()=>choose(active?'track':id)}>
        {active?'Follow route':record?'Race again':'Route to start'} <ArrowRight size={15} aria-hidden/>
      </button>
      {active&&<button type="button" onClick={()=>choose('cancel')}>End trial</button>}
    </div>
    {error&&<p role="alert">Return to free roam to manage time trials.</p>}
    <small>Map data © OpenStreetMap contributors · ODbL</small>
  </details>;
}

export function RoadTrialStatus({trials,driving,elapsed,onReview}:{
  trials:RoadTrials;driving:boolean;elapsed:number;onReview:()=>void;
}) {
  const {active,result}=trials;
  if(!active){
    if(!result||elapsed>=result.until)return null;
    const ms=result.splits.at(-1)!;
    return <section className="tsc-dispatch-result" aria-label="Time trial complete">
      <div role="status"><strong><Flag size={15} aria-hidden/>{trialMedal(result.course,ms)} · {clock(ms)}</strong>
        <span>{result.improved?'Personal best':delta(ms-result.previous!.at(-1)!)+' vs best'}</span>
      </div>
      <button type="button" onClick={onReview}>Splits <ArrowRight size={14} aria-hidden/></button>
    </section>;
  }
  const {course,time,splits,stage}=active;
  const ms=Math.floor(time*1000);
  const split=splits.at(-1),best=trials.records[course.id]?.splits[splits.length-1];
  const target=time<=course.gold?course.gold:course.silver;
  return <section className="tsc-trial-status" aria-label="Road time trial">
    <Flag size={13} aria-hidden/>
    {!stage?<><strong>{course.name}</strong><span>{driving?'Drive through start':'Find a vehicle'}</span></>:
      <>
        <strong>{stage===course.gates.length?'Finish':'Gate '+stage+'/'+course.gates.length}</strong>
        <time>{clock(ms)}</time>
        {split!==undefined&&ms-split<6000
          ? <span data-behind={best!==undefined&&split>best}>{best!==undefined?delta(split-best)+' vs best':'Split '+clock(split)}</span>
          : <span>{time<=course.silver?trialMedal(course,ms)+' '+clock(target*1000,false):'For bronze'}</span>}
      </>}
  </section>;
}
