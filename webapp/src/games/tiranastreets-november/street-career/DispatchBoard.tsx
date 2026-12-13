import {useState} from 'react';
import {ArrowRight, BadgeCheck, Package, Repeat2} from 'lucide-react';
import type {Point} from '../shared/engine.mjs';
import {
  dispatchOffers, type DispatchCommand, type DispatchTask, type DistrictDispatch
} from './districtDispatch.mjs';
import './dispatch.css';

const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');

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
        <div><b>{task.bill.label}</b><span>Up to ${task.bill.total}</span></div>
        <strong>{task.name}</strong>
        <span>Stop {task.stage+1} of 3 · {task.stage===0 ? 'Collect both orders on foot' :
          task.condition+'% intact · '+(task.remaining ? clock(task.remaining)+' for bonus' : 'Late')}</span>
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
          <b>Start · {clock(offer.seconds)} <ArrowRight size={14}/></b>
        </button>)}</div>
    </>}
    <details>
      <summary>Fees and bonuses</summary>
      <p>Walk to the marker and face it to collect both orders. The timer starts at collection. Deliver on foot in either order. Story jobs put the route on hold.</p>
      <p>Finish both stops for the base fee. Local pays $45 for intact parcels and $20 for time. Priority pays $20 and $65. Impacts can damage the cargo.</p>
      <p>Each perfect run adds $6 to the next perfect run, up to $30. At two and six routes your base fee rises by $15. All earnings are local street cash.</p>
    </details>
    {error&&<p role="alert">Return to free roam to manage deliveries.</p>}
  </section>;
}

export function DispatchStatus({task,riding}:{task:DispatchTask;riding:boolean}){
  return <section className="tsc-shift-status" aria-label="Current delivery">
    <span><Package size={14}/> {task.stage===0?'Collect':task.stage+'/2'} · {task.location}</span>
    <b>{riding?'Exit first':task.stage===0?'On foot':task.condition+'%'}</b>
    {task.stage>0&&<time data-urgent={task.remaining<=15}>{task.remaining ? clock(task.remaining) : 'Late'}</time>}
  </section>;
}
