import {useState} from 'react';
import {ArrowRight, BadgeCheck, Car, Footprints, Package, Repeat2} from 'lucide-react';
import type {Point} from '../shared/engine.mjs';
import {
  dispatchOffers, dispatchPlan, type DispatchCommand, type DispatchTask, type DistrictDispatch
} from './districtDispatch.mjs';
import {formatRouteDistance as metres, navigationGuidance} from '../map/navigationGuidance.mjs';
import './dispatch.css';

const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');

function DispatchRoute({job}:{job:NonNullable<DistrictDispatch['active']>}) {
  const plan=dispatchPlan(job);
  const [mode,setMode]=useState<'walk'|'drive'>(job.kind==='local'?'walk':'drive');
  const leg=plan[mode],final=job.stage===2;
  return <div className="tsc-dispatch-plan">
    <div role="group" aria-label="Compare route distances">
      {(['walk','drive'] as const).map(method=>{
        const Icon=method==='walk'?Footprints:Car;
        return <button key={method} type="button" aria-pressed={mode===method} onClick={()=>setMode(method)}>
          <Icon size={14} aria-hidden/>{method==='walk'?'Walk':'Drive'}
          <b>{metres(final?plan[method].last:plan[method].total)}</b>
        </button>;
      })}
    </div>
    <ol aria-label="Delivery legs">
      {!final&&<li>{plan.pickup} → {plan.first}<span>{metres(leg.first)}</span></li>}
      <li>{plan.first} → {plan.last}<span>{metres(leg.last)}</span></li>
    </ol>
    {job.stage===1&&<span>From pickup, {plan.last} first {leg.alternate===leg.total?'is the same distance':
      (leg.alternate<leg.total?'saves ':'adds ')+metres(Math.abs(leg.alternate-leg.total))}.</span>}
  </div>;
}

export function DispatchBoard({board,player,onSelect}:{
  board:DistrictDispatch;
  player:Point;
  onSelect:(choice:DispatchCommand)=>boolean;
}) {
  const {data}=board;
  const task=board.task();
  const [confirm,setConfirm]=useState(false);
  const [error,setError]=useState(false);
  const select=(choice:DispatchCommand)=>{
    setConfirm(false);
    setError(!onSelect(choice));
  };
  return <section className="tsc-courier" aria-label="City courier">
    <div className="tsc-courier-heading"><Package size={18}/>
      <h3>City courier</h3><span>{board.level}</span>
    </div>
    <p>{data.completed} routes · {data.clean} intact · {data.streak} perfect in a row</p>
    {task ? <>
      <div className="tsc-shift-ticket">
        <div><b>{task.bill.label}</b><span>Up to ${task.available}</span></div>
        <strong>{task.name}</strong>
        <span>Stop {task.stage+1} of 3 · {task.stage===0 ? 'Collect both orders on foot' :
          task.condition+'% intact · '+(task.remaining ? clock(task.remaining)+' for bonus' : 'Late')}</span>
        {board.active&&<DispatchRoute job={board.active}/>}
        {task.stage>0&&<div className="tsc-dispatch-bonuses" aria-label="Delivery fee">
          <span>Base ${task.bill.base}</span>
          <span data-lost={!task.remaining}>Time +${task.bill.onTime}</span>
          <span data-lost={task.condition<100}>Intact +${task.bill.intact}</span>
          {task.bill.loyalty>0&&<span data-lost={!task.remaining||task.condition<100}>Streak +${task.bill.loyalty}</span>}
        </div>}
        <div className="tsc-shift-actions">
          <button type="button" onClick={()=>select('track')}>Follow route <ArrowRight size={15}/></button>
          {task.stage===1&&<button type="button" onClick={()=>select('swap')}><Repeat2 size={15}/> {task.next} first</button>}
        </div>
      </div>
      {confirm ? <>
        <p>Cancel this route? Unpaid stops are lost.{task.stage>0?' This also ends your streak.':''}</p>
        <div className="tsc-shift-actions">
          <button type="button" onClick={()=>setConfirm(false)}>Keep route</button>
          <button type="button" onClick={()=>select('cancel')}>Confirm cancel</button>
        </div>
      </> : <button type="button" className="tsc-stop-shift" onClick={()=>setConfirm(true)}>Cancel route</button>}
    </> : <>
      {data.completed>0&&<p className="tsc-courier-paid"><BadgeCheck size={15}/> Last +${data.last} · ${data.earnings} earned</p>}
      <div className="tsc-shift-offers">{dispatchOffers(data,player).map(offer=>
        <button type="button" key={offer.kind} onClick={()=>select(offer.kind)}>
          <span>{offer.kind==='local'?'Local':'Priority'} · up to ${offer.total}</span>
          <strong>{offer.label}</strong>
          <span>{offer.pickup.name} → {offer.a.name} → {offer.b.name}</span>
          <span>{metres(offer.metres)} · {offer.kind==='local'?'Walking route':'Driving route'}</span>
          <b>Start · {clock(offer.seconds)} <ArrowRight size={14}/></b>
        </button>)}</div>
    </>}
    <details>
      <summary>Fees and bonuses</summary>
      <p>Walk to the marker and face it to collect both orders. The timer starts at collection. Deliver on foot in either order. Story jobs put the route on hold.</p>
      <p>Local uses mapped paths for pricing. Priority uses road distances including one-way streets. Switch transport or reverse the drops after collection without changing the quote.</p>
      <p>Finish both stops for the base fee. Local pays $45 for intact parcels and $20 for time. Priority pays $20 and $65. Impacts can damage the cargo.</p>
      <p>Each perfect run adds $6 to the next perfect run, up to $30. At two and six routes your base fee rises by $15. All earnings are local street cash.</p>
    </details>
    {error&&<p role="alert">Return to free roam to manage deliveries.</p>}
  </section>;
}

export function DispatchStatus({task,riding,player,route,ready}:{
  task:DispatchTask; riding:boolean; player?:Point&{carId?:string|null;aircraftId?:string|null;speed?:number};
  route?:Point[]; ready?:boolean;
}){
  const gap=player?Math.hypot(player.x-task.point.x,player.z-task.point.z):Infinity;
  const driver=!!player?.carId;
  const flying=!!player?.aircraftId;
  let prompt=task.stage===0?'On foot':task.condition+'%';
  if(riding){
    if(!player)prompt='Exit first';
    else if(flying)prompt='Land first';
    else if(!driver)prompt='Dock first';
    else if(gap<=12)prompt=Math.abs(player.speed??0)>2?'Stop nearby':'Exit first';
    else if(!task.stage)prompt='Drive';
  } else if(ready)prompt=task.stage?'Hand over':'Pick up';
  else if(gap<4)prompt='Face marker';
  else if(gap<10)prompt='Move closer';

  // Forecast all remaining stops, not just the pin used by the turn arrow.
  // Never infer a route across a building from a straight-line fallback.
  const path=task.stage && task.remaining && route && player && (!riding||driver)
    ? navigationGuidance(route,player,task.point,driver?'drive':'walk') : null;
  const finish=path && !path.offRoute && path.etaSeconds!==null ?
    Math.ceil((path.remaining+(driver?task.nextDrive:task.nextWalk))/(driver?9:5)) : null;
  const tight=task.remaining<=15 || (finish!==null && finish>=task.remaining);
  return <section className="tsc-shift-status" aria-label="Current delivery">
    <span><Package size={14}/> {task.stage===0?'Collect':task.stage+'/2'} · {task.location}</span>
    <b>{prompt}</b>
    {task.stage>0&&<time data-urgent={tight}>{task.remaining ? clock(task.remaining) : 'Late'}</time>}
    {task.stage>0&&<small>
      <span>Up to ${task.available}</span>
      {finish!==null&&<span>Est. to finish {clock(finish)}</span>}
    </small>}
  </section>;
}
