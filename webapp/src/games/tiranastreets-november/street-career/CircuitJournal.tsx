import { useState } from 'react';
import { ArrowRight, Car, Check, Clock3, Flag, Footprints, Medal, Timer, Zap } from 'lucide-react';
import { formatRouteDistance as metres } from '../map/navigationGuidance.mjs';
import { circuitMaps } from './circuitMaps';
import { circuitBill, circuitChoices, circuitStop, DISTRICT_CIRCUITS, type Circuit } from './districtCircuits.mjs';
import type { CircuitJob, DispatchCommand, DispatchReceipt, DispatchStats, DispatchTask } from './districtDispatch.mjs';

type Select=(command:DispatchCommand)=>void;
export const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(Math.floor(seconds)%60).padStart(2,'0');
const best=(milliseconds:number)=>clock(milliseconds/1000)+'.'+String(Math.floor(milliseconds/10)%100).padStart(2,'0');
export const medal=(grade:number)=>['','Bronze','Silver','Gold'][grade];

type Plan='shortestTrip'|'express';

function RouteMap({circuit,plan}:{circuit:Circuit;plan:Plan}) {
  const {route,roads,dots}=circuitMaps[circuit.id][plan];
  return <svg className="tsc-circuit-map" role="img" aria-label={'Route from '+circuitStop(circuit.depot).name}
    viewBox="0 0 160 160">
    <rect width={160} height={160} fill="#11323c"/>
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d={roads} stroke="#52707b" strokeWidth={1.3}/>
      <polyline points={route} stroke="#0e1d26" strokeWidth={8}/>
      <polyline points={route} stroke="#b5ebcd" strokeWidth={4}/>
    </g>
    {dots.map(([x,y],i)=><g key={i} transform={'translate('+x+' '+y+')'}>
      <circle r={i?10:11} fill={!i?'#eefcdf':circuit[plan].order[i]===circuit.urgent?'#ffcb83':'#60d8b6'} stroke="#0d232a" strokeWidth={2}/>
      {!i?<path d="M-4 5v-11l9 3-9 3" fill="none" stroke="#132f37" strokeWidth={2.5} strokeLinejoin="round"/>:
        <text y={4} textAnchor="middle" fontSize={12} fontWeight={800} fill="#0a2630">{i}</text>}
    </g>)}
  </svg>;
}

export function CircuitOffers({data,select}:{data:DispatchStats;select:Select}) {
  const [index,setIndex]=useState(Math.max(0,DISTRICT_CIRCUITS.findIndex(c=>!data.records[c.id])));
  const [plan,setPlan]=useState<Plan>('shortestTrip');
  const circuit=DISTRICT_CIRCUITS[index];
  const selected=circuit[plan];
  const record=data.records[circuit.id];
  const bill=circuitBill(data,circuit);
  const Icon=circuit.mode==='walk'?Footprints:Car;
  return <div className="tsc-circuits">
    <div className="tsc-circuit-select" role="group" aria-label="Choose a district circuit">
      {DISTRICT_CIRCUITS.map((c,i)=><button key={c.id} type="button" aria-pressed={i===index}
        onClick={()=>{setIndex(i);setPlan('shortestTrip');}}>{c.label}
        <span>{data.records[c.id]?medal(data.records[c.id]!.medal):c.order.length-2+' drops'}</span>
      </button>)}
    </div>
    <div className="tsc-circuit-select tsc-circuit-mode" role="group" aria-label="Delivery order">
      {(['shortestTrip','express'] as const).map(key=><button key={key} type="button"
        aria-pressed={plan===key} onClick={()=>setPlan(key)}>
        {key==='express'?'Express first':'Shortest trip'}
        <span>{circuit[key].metres.toLocaleString('en-US')} m · Est. {clock(circuit[key].finish)}</span>
      </button>)}
    </div>
    <div className="tsc-circuit-preview">
      <RouteMap circuit={circuit} plan={plan}/>
      <div>
        <small>ROUND TRIP</small>
        <strong>{circuit.parcel}</strong>
        <span><Flag size={14}/>{circuitStop(circuit.depot).name}</span>
        <span><Icon size={14}/>{metres(selected.metres)} · {circuit.mode==='walk'?'Walk':'Drive'}</span>
        <span><Clock3 size={14}/>{clock(circuit.limit)} target</span>
        {selected.finish>=circuit.limit&&<span className="tsc-circuit-late">Return at risk</span>}
      </div>
    </div>
    <div className="tsc-circuit-credit">© OpenStreetMap contributors</div>
    <div className="tsc-circuit-line">{selected.order.map((id,i)=><span key={i}>{i?' → ':''}{circuitStop(id).name}</span>)}</div>
    <div className="tsc-circuit-rush" aria-live="polite"><Zap size={14}/>
      <div>{circuitStop(circuit.urgent).name} in {clock(circuit.rushLimit)}
        <div className="tsc-circuit-forecast">Est. arrival {clock(selected.rushArrival)} · {
          selected.rushArrival>=circuit.rushLimit?'At risk':clock(circuit.rushLimit-selected.rushArrival)+' spare'
        }</div>
      </div>
      <b>+${circuit.rush}</b>
    </div>
    {record&&<div className="tsc-circuit-record"><Medal size={15}/>{medal(record.medal)} · {record.runs} completed · Best {best(record.bestMs)}</div>}
    <button type="button" className="tsc-circuit-start" onClick={()=>select(plan==='express'?`express:${circuit.id}`:`circuit:${circuit.id}`)}>
      {record?'Replay':'Start'} circuit <b>Up to ${bill.total}</b><ArrowRight size={17}/>
    </button>
    <p>Collect on foot to start the clock. Return the signed receipts to get paid. Estimates include stops. Both plans pay the same fees.</p>
    <details>
      <summary>Gold medal and fees</summary>
      <p>Finish for ${bill.base}. Earn ${bill.intact} for undamaged parcels and ${bill.onTime} for returning on time.
        {bill.loyalty>0?' Keeping both bonuses adds $'+bill.loyalty+' for your streak.':''}</p>
      <p>Deliver the express order before its own deadline for ${bill.rush}. A gold medal needs all three bonuses. Two earn silver. Finish any circuit for bronze.</p>
    </details>
  </div>;
}

export function CircuitItinerary({job,task,select}:{job:CircuitJob;task:DispatchTask;select:Select}) {
  const route=task.circuit!;
  const choices=circuitChoices(job);
  const canChoose=choices.some(c=>c.delta!==null);
  return <div className="tsc-circuit-itinerary">
    <div className="tsc-circuit-rush" data-rush={route.rush}><Zap size={14}/>{route.urgent} · {
      route.rush==='open'?clock(route.rushRemaining)+' left':route.rush==='earned'?'Secured':'Expired'
    }<b>+${task.bill.rush}</b></div>
    <ol aria-label="Circuit itinerary">{choices.map(({stop,delta,split,leg},i)=>{
      const done=i<job.stage,active=i===job.stage;
      const end=i===job.stops.length-1;
      return <li key={i} data-done={done} aria-current={active?'step':undefined}>
        <i>{done?<Check size={13}/>:!i||end?<Flag size={12}/>:i}</i>
        <span>{end?'Return to ':''}{stop.name}
          {!done&&leg!==null&&<small>{metres(leg)} from {choices[i-1].stop.name}</small>}
        </span>
        {active?<b>Next</b>:delta!==null?<button type="button" onClick={()=>select(`next:${stop.id}`)}
          aria-label={'Go to '+stop.name+' next'}>
          Go next <b>{delta===0?'Same':(delta>0?'+':'−')+metres(Math.abs(delta))}</b>
        </button>:split!==undefined?<time>{clock(split)}</time>:null}
      </li>;
    })}</ol>
    {canChoose&&<p>Choose a stop to resume. The rest will follow the shortest {route.mode==='walk'?'walking':'driving'} route.
      Distances compare the full trip from your last handoff.</p>}
  </div>;
}

export function CircuitReceipt({receipt}:{receipt:NonNullable<DispatchReceipt['circuit']>}) {
  return <div className="tsc-circuit-receipt">
    <strong><Medal size={15}/> {medal(receipt.medal)} · {receipt.label}</strong>
    <div>{receipt.personalBest?'New best':'Finished'} · {best(receipt.elapsedMs)}</div>
    <ol>{receipt.stamps.map(({name,time})=><li key={name}><Check size={13}/>{name}<time>{clock(time)}</time></li>)}</ol>
  </div>;
}

export function CircuitProgress({task}:{task:DispatchTask}) {
  const route=task.circuit!;
  return <div className="tsc-circuit-progress">
    <span aria-label={Math.max(0,task.stage-1)+' of '+route.drops+' signed'}>
      {Array.from({length:route.drops},(_,i)=><i key={i} data-signed={i<task.stage-1}/>)}
    </span>
    {route.rush==='open'?<b><Timer size={12}/>{route.urgent} · {clock(route.rushRemaining)}</b>:
      <b data-rush={route.rush}>{route.rush==='earned'?'Express +$'+task.bill.rush:'Express expired'}</b>}
  </div>;
}
