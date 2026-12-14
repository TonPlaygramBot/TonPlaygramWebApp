import { DISPATCH_STOPS } from './dispatchStops.mjs';
import { drive, walk } from './dispatchDistances.mjs';

// The shift starts and ends at the same desk. Its type fixes the pricing
// graph, not the player's vehicle. Return to the desk with signed receipts.
const stops = new Map(DISPATCH_STOPS.map(s=>[s.id,s]));
const index = new Map(DISPATCH_STOPS.map((s,i)=>[s.id,i]));
const metres = (mode,from,to)=>(mode==='walk'?walk:drive)[index.get(from)][index.get(to)];
function distance(mode,order,start=0) {
  let total=0;
  for(let i=start+1;i<order.length;i++) total+=metres(mode,order[i-1],order[i]);
  return total;
}

// At most five pending addresses. Evaluate only at module setup and when the
// journal asks for a new order, never in the animation or simulation loop.
function shortest(mode,from,pending,depot) {
  if(!pending.length)return {ids:[depot],metres:metres(mode,from,depot)};
  let best;
  for (const next of pending) {
    const tail=shortest(mode,next,pending.filter(id=>id!==next),depot);
    const length=metres(mode,from,next)+tail.metres;
    if(!best||length<best.metres)best={ids:[next,...tail.ids],metres:length};
  }
  return best;
}

const speedFor=mode=>mode==='walk'?4.1:8.3;
const handlingFor=mode=>mode==='walk'?7:16;

// Both options use the same directed distance table. Smoothest travel is
// never guaranteed. This forecast only compares contracts at the depot.
function forecast(mode,order,urgent) {
  const expressIndex=order.indexOf(urgent);
  const toRush=distance(mode,order.slice(0,expressIndex+1));
  const metres=distance(mode,order);
  const estimate=(length,handled)=>Math.ceil(length/speedFor(mode))+handlingFor(mode)*handled;
  return Object.freeze({order,metres,
    rushArrival:estimate(toRush,expressIndex-1),
    finish:estimate(metres,order.length-2)});
}

function define(id,label,parcel,mode,depot,drops,urgent) {
  const plan=shortest(mode,depot,drops,depot);
  const speed=speedFor(mode);
  const limit=Math.ceil(plan.metres/speed)+drops.length*handlingFor(mode)+15;
  const rushLimit=Math.ceil(metres(mode,depot,urgent)/speed)+ (mode==='walk'?22:36);
  const order=Object.freeze([depot,...plan.ids]);
  const after=shortest(mode,urgent,drops.filter(id=>id!==urgent),depot);
  const express=forecast(mode,Object.freeze([depot,urgent,...after.ids]),urgent);
  const shortestTrip=forecast(mode,order,urgent);
  return Object.freeze({id,label,parcel,mode,depot,urgent,order,rushLimit,limit,express,shortestTrip,
    metres:plan.metres,base:Math.round(110+plan.metres/15),rush:30+10*drops.length});
}

export const DISTRICT_CIRCUITS=Object.freeze([
  define('avenue','Boulevard','Concert passes','walk','square',['center','rinia','pyramid'],'pyramid'),
  define('market','Pazari i Ri','Market hampers','drive','pazari',['tabaket','east','mother','lana'],'east'),
  define('crosscity','Across Tirana','Exhibition prints','drive','blloku',['delvina','kavaja','zogu','square','pyramid'],'zogu'),
  define('eastside','Njësia 2','Café supplies','drive','todi',['petro','ali','xhani'],'xhani'),
  define('northwest','Don Bosko','Pastry boxes','drive','agon',['bosko','vokshi','durres','kavajaW'],'vokshi'),
  define('south','Komuna','Flower baskets','drive','komuna',['medar','kristo','sami','myslym'],'kristo')
]);
const catalog=new Map(DISTRICT_CIRCUITS.map(c=>[c.id,c]));
export const circuitStop=id=>stops.get(id);

export function normalizeCircuitRecords(raw) {
  const records={};
  for(const {id} of DISTRICT_CIRCUITS) {
    const item=raw?.[id];
    if(!item||!Number.isSafeInteger(item.runs)||item.runs<1||
       ![1,2,3].includes(item.medal)||!Number.isSafeInteger(item.bestMs)||
       item.bestMs<1||item.bestMs>86400000)continue;
    records[id]={runs:Math.min(999999,item.runs),medal:item.medal,bestMs:item.bestMs};
  }
  return records;
}

export function normalizeCircuitJob(job) {
  const circuit=catalog.get(job.circuit);
  if(!circuit||!Number.isInteger(job.stage)||job.stage<0||job.stage>=circuit.order.length||
    !Array.isArray(job.stops)||job.stops.length!==circuit.order.length||
    job.stops[0]!==circuit.depot||job.stops.at(-1)!==circuit.depot||
    !Number.isFinite(job.time)||job.time<0||job.time>86400||
    !Number.isFinite(job.condition)||job.condition<0||job.condition>100||
    !Array.isArray(job.splits)||job.splits.length!==Math.max(0,job.stage-1))return null;
  const drops=new Set(job.stops.slice(1,-1));
  if(!circuit.order.slice(1,-1).every(id=>drops.has(id)))return null;
  let previous=0;
  for(const t of job.splits){
    if(!Number.isFinite(t)||t<previous||t>job.time)return null;
    previous=t;
  }
  return {kind:'circuit',circuit:circuit.id,stops:[...job.stops],stage:job.stage,
    splits:[...job.splits],time:job.stage?job.time:0,condition:job.stage?job.condition:100};
}

export function beginCircuit(id,expressFirst=false) {
  const circuit=catalog.get(id);
  return circuit?{kind:'circuit',circuit:id,stops:[...(expressFirst?circuit.express.order:circuit.order)],stage:0,splits:[],time:0,condition:100}:null;
}

export function circuitBill(data,circuit) {
  const base=circuit.base+15*(data.completed>=6?2:data.completed>=2?1:0);
  const loyalty=Math.min(data.streak,5)*6;
  const onTime=70,intact=55,rush=circuit.rush;
  return {label:circuit.parcel,seconds:circuit.limit,base,intact,onTime,rush,loyalty,
    total:base+onTime+intact+rush+loyalty};
}

function reroute(job,next) {
  if(job.stage<1||job.stage>=job.stops.length-2)return;
  const pending=job.stops.slice(job.stage,-1);
  if(!pending.includes(next)||job.stops[job.stage]===next)return;
  const {mode,depot}=catalog.get(job.circuit);
  const tail=shortest(mode,next,pending.filter(id=>id!==next),depot);
  return [...job.stops.slice(0,job.stage),next,...tail.ids];
}

export function chooseCircuitStop(job,next) {
  const order=reroute(job,next);
  if(!order)return false;
  job.stops=order;
  return true;
}

// Compare whole tails from the last confirmed handoff, not straight-line
// distances from the player's changing position.
export function circuitChoices(job) {
  const {mode}=catalog.get(job.circuit);
  const from=Math.max(0,job.stage-1);
  const current=distance(mode,job.stops,from);
  return job.stops.map((id,i)=>{
    const alternative=i>job.stage&&i<job.stops.length-1?reroute(job,id):undefined;
    return {stop:stops.get(id),split:job.splits[i-1],leg:i?metres(mode,job.stops[i-1],id):null,
      delta:alternative?distance(mode,alternative,from)-current:null};
  });
}

export function circuitTask(data,job,point) {
  const circuit=catalog.get(job.circuit);
  const bill=circuitBill(data,circuit);
  const target=stops.get(job.stops[job.stage]);
  const back=job.stage===job.stops.length-1;
  const name=(back?'Return receipts · ':job.stage?'Deliver · ':'Collect · ')+target.name;
  const split=job.splits[job.stops.indexOf(circuit.urgent)-1];
  const rush=split===undefined&&job.time<circuit.rushLimit?'open':split<circuit.rushLimit?'earned':'missed';
  const drops=job.stops.length-2;
  return {name,location:target.name,detail:circuit.label+' · '+(back?'Return to the desk':bill.label)+' · On foot',
    point:{...point,name},followStopId:point.id,bill,stage:job.stage,
    condition:Math.floor(job.condition),remaining:Math.max(0,Math.ceil(bill.seconds-job.time)),
    next:stops.get(job.stops[job.stage+1])?.name??'',
    nextWalk:distance('walk',job.stops,job.stage),nextDrive:distance('drive',job.stops,job.stage),
    circuit:{id:circuit.id,label:circuit.label,mode:circuit.mode,drops,back,
      urgent:stops.get(circuit.urgent).name,rush,rushRemaining:Math.max(0,Math.ceil(circuit.rushLimit-job.time))}};
}

export function recordCircuit(data,job,task,onTime,clean) {
  const {id,label,rush}=task.circuit;
  const previous=data.records[id];
  const score=Number(onTime)+Number(clean)+Number(rush==='earned');
  const medal=Math.max(1,score);
  const elapsedMs=Math.max(1,Math.round(job.time*1000));
  const personalBest=!previous||elapsedMs<previous.bestMs;
  data.records[id]={runs:Math.min(999999,(previous?.runs??0)+1),
    bestMs:personalBest?elapsedMs:previous.bestMs,medal:Math.max(medal,previous?.medal??0)};
  return {id,label,rush,medal,personalBest,elapsedMs,
    stamps:job.splits.map((time,i)=>({name:stops.get(job.stops[i+1]).name,time}))};
}
