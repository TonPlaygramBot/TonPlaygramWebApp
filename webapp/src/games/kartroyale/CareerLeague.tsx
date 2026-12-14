import {memo,useMemo} from 'react';
import {ChevronLeft,ChevronRight,Timer,Flag,LockKeyhole,Star} from 'lucide-react';
import {makeCareerCourse,CAREER_COURSES} from './careerCourses.mjs';
import {careerStages,stageUnlocked,challengeProgress,type Series,type StreetCareer,type StreetStage} from './streetCareer.mjs';
import {circuitNotes,recoveryWait} from './raceNavigation.mjs';
import {RouteReadout} from './RouteReadout';
import {formatTime} from './raceClock';
import {boostPads} from './arcadeRules.mjs';
import type {Frame} from './renderer';
import type {RivalInterval} from './raceTelemetry.mjs';
import type {Track} from './simulation.mjs';

export const stages=careerStages(CAREER_COURSES);
const groups:Series[]=['series','return','cup'];
const labels={series:'Street series',return:'Return legs',cup:'City Cup'};
const lanes=['#aef469','#55ddff','#ffb65a','#ec8fff'];
const tracksFor=(series:Series)=>stages.filter(stage=>stage.series===series);
export function nextEvent(profile:StreetCareer,series:Series){
  const choices=tracksFor(series);
  return choices.find(s=>stageUnlocked(profile,stages,s.id)&&!profile.completed[s.id])??
    choices.find(s=>!profile.completed[s.id])??choices[0];
}
function gatePaths(track:Track){
  const [x0,z0,x1,z1]=track.bounds;
  const scale=Math.min(270/(x1-x0),90/(z1-z0));
  const toPoint=({x,z}:Track['points'][number])=>[
    (150+(x-(x0+x1)*.5)*scale).toFixed(2),(62+(z-(z0+z1)*.5)*scale).toFixed(2)
  ];
  const positions=track.points.map(toPoint),n=positions.length;
  return lanes.map((color,i)=>{
    const at=Math.ceil(i*n/4),line=positions.slice(at,Math.ceil((i+1)*n/4)+1);
    if(i===3)line.push(positions[0]);
    return {color,x:positions[at][0],z:positions[at][1],points:line.join(' ')};
  });
}

const Preview=memo(function Preview({id}:{id:string}){
  const data=useMemo(()=>{
    const track=makeCareerCourse(id);
    return {paths:gatePaths(track),length:track.length,turns:circuitNotes(track).turns.length,
      strips:boostPads(track).length,yaw:track.points[0].yaw};
  },[id]);
  return <>
    <svg viewBox="0 0 300 124" role="img" aria-label="Circuit preview and four timed sectors">
      {data.paths.map(p=><polyline key={p.color} fill="none" stroke="#06111d" strokeLinejoin="round" strokeWidth="7" points={p.points}/>)}
      {data.paths.map(p=><polyline key={p.color} fill="none" stroke={p.color} strokeLinejoin="round" strokeWidth="3.2" points={p.points}/>)}
      {data.paths.map((p,i)=><circle key={p.color} cx={p.x} cy={p.z} r={i?3:7} fill={i?p.color:'#082535'} stroke="#fff" strokeWidth="1.5"/>)}
      <path transform={`translate(${data.paths[0].x} ${data.paths[0].z}) rotate(${-data.yaw*180/Math.PI})`}
        d="M-4 -4L0 6L4 -4L0 -2Z" fill="white"/>
    </svg>
    <div className="sc-facts"><span>{(data.length/1000).toFixed(2)} km / lap</span><span>{data.turns} bends</span><span>{data.strips} boosts</span></div>
  </>;
});

type Props={
  selected:StreetStage;profile:StreetCareer;ready:boolean;
  select:(stage:StreetStage)=>void;start:(id:string)=>void;
};
export function CareerLeague({selected:s,profile,ready,select,start}:Props){
  const group=tracksFor(s.series),i=group.indexOf(s);
  const unlocked=stageUnlocked(profile,stages,s.id),cleared=profile.completed[s.id];
  const req=stages.find(stage=>stage.id===s.requires);
  const badge=profile.challenges[s.id];
  return <>
    <nav className="sc-series" aria-label="Career series">
      {groups.map(group=>{
        const courses=tracksFor(group);
        return <button key={group} aria-pressed={s.series===group} onClick={()=>select(nextEvent(profile,group))}>
          {labels[group]}<span>{courses.filter(item=>profile.completed[item.id]).length}/{courses.length}</span>
        </button>;
      })}
    </nav>
    <section aria-label="Selected race" className="sc-selected">
      <div className="sc-switch">
        <button aria-label="Previous circuit" onClick={()=>select(group[(i+group.length-1)%group.length])}><ChevronLeft size={19}/></button>
        <div><small>{s.series==='return'?'REVERSE':s.series==='cup'?'ROUND':'STAGE'} {s.number} · {s.target===1?'WIN':'TOP '+s.target} · {cleared?'CLEARED':s.reward+' XP'}</small>
          <h2>{s.name}</h2></div>
        <button aria-label="Next circuit" onClick={()=>select(group[(i+1)%group.length])}><ChevronRight size={19}/></button>
      </div>
      <Preview id={s.id}/>
      <div className="sc-objective"><Star size={16} fill={badge?'currentColor':'none'}/>{s.challenge.label}<b>{badge?'Earned':'+50 XP'}</b></div>
      {profile.best[s.id]&&<div className="sc-best"><Timer size={15}/> Personal best <b>{formatTime(profile.best[s.id])}</b></div>}
      <button className="sc-cta" disabled={!ready||!unlocked} onClick={()=>start(s.id)}>
        {unlocked?<><Flag size={16}/>{cleared?'Race again':'Start race'} · 3 laps</>:<><LockKeyhole size={16}/>Clear {req?.series==='cup'?'round':'stage'} {req?.number} to unlock</>}
      </button>
    </section>
  </>;
}

export function CareerInRace({stage,frame}: {stage:StreetStage;frame:Frame|null}){
  let opponent:RivalInterval|undefined;
  for(const rival of frame?.rivals??[]){
    if(!rival.player&&!rival.finished&&(!opponent||rival.meters<opponent.meters))opponent=rival;
  }
  const {met,amount}=challengeProgress(stage,frame?.telemetry);
  const {goal,unit,label}=stage.challenge;
  const value=met?'✓':goal>1?Math.floor(amount)+' / '+goal:unit==='s'?amount.toFixed(1)+' s':'';
  return <div className="sc-drive">
    <div className="sc-drive-line">
      <span>{Math.round(Math.abs(frame?.speed||0)*3.6)} km/h</span>
      {opponent&&<span>{opponent.name} · {opponent.meters} m {opponent.ahead?'ahead':'back'}</span>}
    </div>
    <RouteReadout frame={frame}/>
    <div className="sc-skill" data-met={met}><Star size={12}/>{label} {value}</div>
  </div>;
}
export function RecoverButton({frame,recover}:{frame:Frame|null;recover:()=>void}){
  const me=frame?.racers?.find(r=>r.id===frame?.playerId);
  const wait=me&&frame?recoveryWait(me,frame.time):0;
  return <button className="sc-recover" aria-label="Recover kart" disabled={!me||!!frame?.countdown||wait>0||me.retired||me.disconnected||me.finished||!!me.waterRecovery} onClick={recover}>
    {wait>0?Math.ceil(wait)+'s':'Recover'}
  </button>;
}
