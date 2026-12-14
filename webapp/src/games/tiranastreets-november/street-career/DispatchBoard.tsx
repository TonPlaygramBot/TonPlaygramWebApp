import {useState} from 'react';
import {ArrowRight, BadgeCheck, Car, Footprints, Package, Repeat2} from 'lucide-react';
import type {Point} from '../shared/engine.mjs';
import {
  dispatchOffers, dispatchPlan, type StandardJob, type DispatchCommand, type DispatchTask, type DispatchReceipt, type DistrictDispatch
} from './districtDispatch.mjs';
import {formatRouteDistance as metres, navigationGuidance} from '../map/navigationGuidance.mjs';
import './dispatch.css';
import { DISTRICT_CIRCUITS } from './districtCircuits.mjs';

import {CircuitItinerary,CircuitOffers,CircuitProgress,CircuitReceipt,clock,medal} from './CircuitJournal';

function DispatchRoute({job}:{job:StandardJob}) {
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
  const [circuits,setCircuits]=useState(Boolean(board.receipt?.circuit||board.active?.kind==='circuit'));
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
        <span>Stop {task.stage+1} of {task.circuit?task.circuit.drops+2:3} · {task.stage===0
          ? task.circuit?'Collect all orders on foot':'Collect both orders on foot'
          : task.condition+'% intact · '+(task.remaining ? clock(task.remaining)+' for bonus' : 'Late')}</span>
        {board.active&&(board.active.kind==='circuit'
          ? <CircuitItinerary job={board.active} task={task} select={select}/>
          : <DispatchRoute job={board.active}/>)}
        {task.stage>0&&<Bonuses bill={task.bill} onTime={!!task.remaining} intact={task.condition===100}/>}
        <div className="tsc-shift-actions">
          <button type="button" onClick={()=>select('track')}>Follow route <ArrowRight size={15}/></button>
          {!task.circuit&&task.stage===1&&<button type="button" onClick={()=>select('swap')}><Repeat2 size={15}/> {task.next} first</button>}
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
      {board.receipt&&<details className="tsc-dispatch-last" open>
        <summary>Delivery receipt · {board.receipt.bill.label}</summary>
        {board.receipt.circuit?<CircuitReceipt receipt={board.receipt.circuit}/>:
          <div>{board.receipt.from} → {board.receipt.via} → {board.receipt.to}</div>}
        <div>{clock(board.receipt.seconds)} of {clock(board.receipt.bill.seconds)} · {board.receipt.condition}% intact</div>
        <Bonuses {...board.receipt}/>
        {board.receipt.earned>board.receipt.paid&&<div>Cash limit reached · ${board.receipt.earned} earned</div>}
      </details>}
      <div className="tsc-courier-jobs" role="group" aria-label="Courier jobs">
        <button type="button" aria-pressed={!circuits} onClick={()=>setCircuits(false)}>Nearby</button>
        <button type="button" aria-pressed={circuits} onClick={()=>setCircuits(true)}>City circuits <b>{Object.keys(data.records).length}/{DISTRICT_CIRCUITS.length}</b></button>
      </div>
      {circuits?<CircuitOffers data={data} select={select}/>:<div className="tsc-shift-offers">{dispatchOffers(data,player).map(offer=>
        <button type="button" key={offer.kind} onClick={()=>select(offer.kind)}>
          <span>{offer.kind==='local'?'Local':'Priority'} · up to ${offer.total}</span>
          <strong>{offer.label}</strong>
          <span>{offer.pickup.name} → {offer.a.name} → {offer.b.name}</span>
          <span>{metres(offer.metres)} · {offer.kind==='local'?'Walking route':'Driving route'}</span>
          <b>Start · {clock(offer.seconds)} <ArrowRight size={14}/></b>
        </button>)}</div>}
    </>}
    {!(task?task.circuit:circuits)&&<details>
      <summary>Fees and bonuses</summary>
      <p>Walk to the marker and face it to collect both orders. The timer starts at collection. Deliver on foot in either order. Story jobs put the route on hold.</p>
      <p>Local uses mapped paths for pricing. Priority uses road distances including one-way streets. Switch transport or reverse the drops after collection without changing the quote.</p>
      <p>Finish both stops for the base fee. Local pays $45 for intact parcels and $20 for time. Priority pays $20 and $65. Impacts can damage the cargo.</p>
      <p>Each perfect run adds $6 to the next perfect run, up to $30. At two and six routes your base fee rises by $15. All earnings are local street cash.</p>
    </details>}
    {error&&<p role="alert">Return to free roam to manage deliveries.</p>}
  </section>;
}

function Bonuses({bill,onTime,intact,circuit}:Pick<DispatchReceipt,'bill'|'onTime'|'intact'|'circuit'>){
  return <div className="tsc-dispatch-bonuses" aria-label="Delivery fee">
    <span>Base ${bill.base}</span>
    {circuit&&<span data-lost={circuit.rush==='missed'}>Express +${bill.rush}</span>}
    <span data-lost={!onTime}>Time +${bill.onTime}</span>
    <span data-lost={!intact}>Intact +${bill.intact}</span>
    {bill.loyalty>0&&<span data-lost={!onTime||!intact}>Streak +${bill.loyalty}</span>}
  </div>;
}

export function DispatchResult({receipt,onNext}:{receipt:DispatchReceipt;onNext:()=>void}){
  return <section className="tsc-dispatch-result" aria-label="Delivery complete">
    <div role="status">
      <strong><BadgeCheck size={16} aria-hidden/> {receipt.circuit?medal(receipt.circuit.medal)+' · '+receipt.circuit.label:receipt.to} · +${receipt.paid}</strong>
      <span>{clock(receipt.seconds)} · {receipt.onTime?'On time':'Late'} · {receipt.condition}% intact</span>
    </div>
    <button type="button" onClick={onNext}>Next job <ArrowRight size={14} aria-hidden/></button>
  </section>;
}

export function DispatchStatus({task,riding,player,route,ready,hint,exitBlocked}:{
  task:DispatchTask; riding:boolean; player?:Point&{carId?:string|null;aircraftId?:string|null;speed?:number};
  route?:Point[]; ready?:boolean; hint?:string; exitBlocked?:boolean;
}){
  const gap=player?Math.hypot(player.x-task.point.x,player.z-task.point.z):Infinity;
  const driver=!!player?.carId;
  const flying=!!player?.aircraftId;
  let prompt=task.stage===0?'On foot':task.condition+'%';
  if(riding){
    if(!player)prompt='Exit first';
    else if(flying)prompt='Land first';
    else if(!driver)prompt='Dock first';
    else if(gap<=12)prompt=Math.abs(player.speed??0)>2.5?'Stop nearby':exitBlocked?'Check exit':'Exit first';
    else if(!task.stage)prompt='Drive';
  } else if(ready)prompt=task.circuit?.back?'Check in':task.stage?'Hand over':'Pick up';
  else if(hint)prompt=hint;
  else if(gap<4)prompt='Face marker';
  else if(gap<10)prompt='Move closer';

  // Forecast all remaining stops, not just the pin used by the turn arrow.
  // Never infer a route across a building from a straight-line fallback.
  const path=task.stage && task.remaining && route && player && (!riding||driver)
    ? navigationGuidance(route,player,task.point,driver?'drive':'walk') : null;
  const finish=path && !path.offRoute && path.etaSeconds!==null ?
    Math.ceil((path.remaining+(driver?task.nextDrive:task.nextWalk))/(driver?9:5)) : null;
  const tight=task.remaining<=15 || (finish!==null && finish>=task.remaining);
  const progress=task.circuit?.back?'Return':!task.stage?'Collect':task.stage+'/'+(task.circuit?.drops??2);
  return <section className="tsc-shift-status" aria-label="Current delivery">
    <span><Package size={14}/> {progress} · {task.location}</span>
    <b>{prompt}</b>
    {task.stage>0&&<time data-urgent={tight}>{task.remaining ? clock(task.remaining) : 'Late'}</time>}
    {task.circuit&&<CircuitProgress task={task}/>}
    {task.stage>0&&<small>
      <span>Up to ${task.available}</span>
      {finish!==null&&<span>Est. to finish {clock(finish)}</span>}
    </small>}
  </section>;
}
