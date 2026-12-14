import {
  beginCircuit, chooseCircuitStop, circuitTask, normalizeCircuitJob, normalizeCircuitRecords, recordCircuit
} from './districtCircuits.mjs';
import { DISPATCH_STOPS } from './dispatchStops.mjs';
import { walk, drive } from './dispatchDistances.mjs';
export { DISPATCH_STOPS };

// Local courier work in free roam. Stops are authored handoff points on the
// game's walk graph. No coordinates, quotes or prize values come from storage.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const byId = new Map(DISPATCH_STOPS.map(s=>[s.id,s]));
const indices = new Map(DISPATCH_STOPS.map((s,i)=>[s.id,i]));
const leg = (table,from,to)=>table[indices.get(from)][indices.get(to)];
const trip = (table,from,a,b)=>leg(table,from,a)+leg(table,a,b);

// Both orders start at the collection desk. Keep directed road distances:
// driving the same delivery in reverse can involve a different street.
export function dispatchPlan(job) {
  const [pickup,a,b]=job.stops;
  const first=job.reversed?b:a, last=job.reversed?a:b;
  const option=table=>({
    first:leg(table,pickup,first),last:leg(table,first,last),
    total:trip(table,pickup,first,last),alternate:trip(table,pickup,last,first)
  });
  return {
    pickup:byId.get(pickup).name,first:byId.get(first).name,last:byId.get(last).name,
    walk:option(walk),drive:option(drive)
  };
}

const count = n => Number.isSafeInteger(n) && n>=0 ? Math.min(999999,n) : 0;
const products = ['Bakery orders', 'Studio prints', 'Fresh flowers', 'Bookshop orders'];
const levels = ['Runner','Courier','Dispatcher'];
const rank = n => n>=6 ? 2 : n>=2 ? 1 : 0;

export function normalizeDispatch(raw) {
  const completed=count(raw?.completed);
  const result={
    completed,
    records:normalizeCircuitRecords(raw?.records),
    streak:Math.min(completed,count(raw?.streak)),
    clean:Math.min(completed,count(raw?.clean)),
    earnings:Number.isSafeInteger(raw?.earnings) ? Math.max(0,Math.min(10_000_000,raw.earnings)) : 0,
    last:Math.min(999,count(raw?.last)),
    sequence:Math.max(completed,count(raw?.sequence)),
    active:null
  };
  const job=raw?.active;
  if(job?.kind==='circuit'){
    result.active=normalizeCircuitJob(job);
    return result;
  }
  if (!job || !Array.isArray(job.stops) || job.stops.length!==3 ||
      !job.stops.every(id=>byId.has(id)) || new Set(job.stops).size!==3 ||
      !['local','priority'].includes(job.kind) || ![0,1,2].includes(job.stage) ||
      !Number.isFinite(job.time) || job.time<0 ||
      !Number.isFinite(job.condition) || job.condition<0 || job.condition>100) return result;
  result.active={kind:job.kind,stops:[...job.stops],stage:job.stage,
    time:job.stage ? Math.min(86400,job.time) : 0,
    condition:job.stage ? job.condition : 100, reversed:job.reversed===true,
    network:job.network===true};
  return result;
}

function quote(stats,kind,stops,network) {
  const [pickup,a,b]=stops;
  const priority=kind==='priority';
  // Active v1 contracts from before the distance tables keep their agreed
  // fee and clock. Never trust a dollar amount or time limit from a save.
  const length=network ? trip(priority?drive:walk,pickup,a,b) :
    Math.round(distance(byId.get(pickup),byId.get(a))+distance(byId.get(a),byId.get(b)));
  const base=Math.round(45+Math.min(150,length/12)) + 15*rank(stats.completed);
  const onTime=priority ? 65 : 20;
  const intact=priority ? 20 : 45;
  const loyalty=Math.min(stats.streak,5)*6;
  return {
    label:products[(stats.sequence+(priority ? 1 : 0))%products.length],
    seconds:Math.ceil(35+length/(priority ? 9 : 5)),
    base, intact, onTime, loyalty, total:base+intact+onTime+loyalty
  };
}

function payment(job,bill,rush) {
  const onTime=job.time<bill.seconds;
  const clean=job.condition===100;
  return bill.base+(onTime?bill.onTime:0)+(clean?bill.intact:0)+(onTime&&clean?bill.loyalty:0)
    +(rush==='earned'||rush==='open'?bill.rush:0);
}

// Keep pickup near the player. Local work is quoted on paths and priority
// on roads. Compare both complete orders, not just the nearest first stop.
export function dispatchOffers(stats,player) {
  if (stats.active) return [];
  const [pickup,...area]=[...DISPATCH_STOPS].sort((a,b)=>distance(player,a)-distance(player,b));
  const offer=(kind,table,i,j)=>{
    area.sort((a,b)=>leg(table,pickup.id,a.id)-leg(table,pickup.id,b.id)||indices.get(a.id)-indices.get(b.id));
    let a=area[i],b=area[j];
    if (trip(table,pickup.id,b.id,a.id)<trip(table,pickup.id,a.id,b.id)) [a,b]=[b,a];
    const stops=[pickup.id,a.id,b.id];
    return {kind,pickup,a,b,stops,metres:trip(table,pickup.id,a.id,b.id),...quote(stats,kind,stops,true)};
  };
  const first=stats.sequence%3;
  return [offer('local',walk,first,(first+1)%3),
          offer('priority',drive,3,area.length-1-first)];
}

export class DistrictDispatch {
  constructor(raw) { this.restore(raw); }
  restore(raw) {
    this.data=normalizeDispatch(raw);
    this.receipt=null;
    this.clearReadings();
  }
  clearReadings() {
    this.carId=null;
    this.carHealth=undefined;
    this.health=undefined;
  }
  get level(){ return levels[rank(this.data.completed)]; }
  get active(){return this.data.active;}
  start(kind,player) {
    if(this.active || typeof kind!=='string')return false;
    if(kind.startsWith('circuit:')||kind.startsWith('express:')){
      const job=beginCircuit(kind.slice(8),kind.startsWith('express:'));
      if(!job)return false;
      this.receipt=null;
      this.data.active=job;
      this.clearReadings();
      return true;
    }
    const offer=dispatchOffers(this.data,player).find(o=>o.kind===kind);
    if (!offer) return false;
    this.receipt=null;
    this.data.active={kind,stops:offer.stops,stage:0,time:0,condition:100,reversed:false,network:true};
    this.clearReadings();
    return true;
  }
  cancel() {
    if (!this.active) return false;
    if (this.active.stage) this.data.streak=0;
    this.data.active=null;
    this.data.sequence=count(this.data.sequence+1);
    this.clearReadings();
    return true;
  }
  chooseNext(id){
    return this.active?.kind==='circuit'&&chooseCircuitStop(this.active,id);
  }
  swap() {
    if (this.active?.stage!==1||this.active.kind==='circuit') return false;
    this.active.reversed=!this.active.reversed;
    return true;
  }
  get target() {
    const job=this.active;
    if(!job)return null;
    const index=job.kind==='circuit'||job.stage===0||!job.reversed?job.stage:3-job.stage;
    return byId.get(job.stops[index]);
  }
  get targetId(){
    const point=this.target;
    return point ? 'dispatch:'+this.data.sequence+':'+this.active.stage+':'+point.id : '';
  }
  task(){
    const job=this.active;
    if (!job) return;
    if(job.kind==='circuit'){
      const task=circuitTask(this.data,job,{...this.target,id:this.targetId});
      return {...task,available:payment(job,task.bill,task.circuit.rush)};
    }
    // Reordering the drops never changes the agreed fee or deadline.
    const bill=quote(this.data,job.kind,job.stops,job.network);
    const name=(job.stage ? 'Deliver · ' : 'Collect · ')+this.target.name;
    const remaining=Math.max(0,Math.ceil(bill.seconds-job.time));
    const first=job.stops[job.reversed?2:1],last=job.stops[job.reversed?1:2];
    return {name,location:this.target.name,detail:bill.label+' · Stop '+(job.stage+1)+'/3 · Approach on foot',
      point:{...this.target,id:this.targetId,name},followStopId:this.targetId,
      bill,remaining,condition:Math.floor(job.condition),stage:job.stage,
      next:byId.get(last).name,available:payment(job,bill),
      nextWalk:job.stage===1?leg(walk,first,last):0,
      nextDrive:job.stage===1?leg(drive,first,last):0};
  }
  tick(dt,player,car) {
    const job=this.active;
    if(!job?.stage || !(dt>0)) return;
    job.time=Math.min(86400,job.time+dt);
    // Measure loss, not absolute health. Boarding a dented car does not
    // damage the package. A single crash affects it once, not once per frame.
    const loss=this.carId===car?.id ? Math.max(0,(this.carHealth??0)-(car?.health??0)) : 0;
    const fall=Math.max(0,(this.health??0)-player.health);
    this.carId=car?.id;
    this.carHealth=car?.health;
    this.health=player.health;
    job.condition=Math.max(0,job.condition-Math.max(loss,fall));
  }
  visit(id,player,elapsed=0) {
    const job=this.active;
    if(!job || id!==this.targetId || player.carId || player.aircraftId ||
       player.health<=0 || player.arrest || !(distance(this.target,player)<4)) return '';
    if(job.stage===0) {
      this.health=player.health;
      job.stage=1;
      return (job.kind==='circuit'?job.stops.length-2+' orders collected':'Collected both orders')+
        ' · First stop '+this.target.name;
    }
    if(job.kind==='circuit'&&job.stage<job.stops.length-1) {
      const task=this.task();
      job.splits.push(job.time);
      job.stage++;
      const message=task.location===task.circuit.urgent&&task.circuit.rush==='open'
        ? 'Express +$'+task.bill.rush+' secured' : 'Signed · '+job.splits.length+'/'+task.circuit.drops;
      return message+(job.stage===job.stops.length-1?' · Return receipts to ':' · Next stop ')+this.target.name;
    }
    if(job.stage===1) {
      job.stage=2;
      return 'One delivered · Next stop '+this.target.name;
    }
    const task=this.task();
    const {bill}=task;
    const onTime=job.time<bill.seconds;
    const clean=job.condition===100;
    const reward=task.available;
    const paid=Math.max(0,Math.min(reward,10_000_000-player.cash));
    // Session-only receipt, entirely derived from the settled contract.
    // Keep the actual cash credit separate when the wallet ceiling applies.
    const plan=job.kind==='circuit'
      ? {pickup:this.target.name,first:job.stops.slice(1,-1).map(id=>byId.get(id).name).join(' → '),last:this.target.name}
      : dispatchPlan(job);
    this.receipt={paid,earned:reward,bill,onTime,intact:clean,
      from:plan.pickup,via:plan.first,to:plan.last,seconds:Math.floor(job.time),
      condition:Math.floor(job.condition),until:elapsed+9};
    if(job.kind==='circuit')this.receipt.circuit=recordCircuit(this.data,job,task,onTime,clean);
    player.cash+=paid;
    this.data.last=paid;
    this.data.completed=count(this.data.completed+1);
    this.data.sequence=count(this.data.sequence+1);
    this.data.clean=count(this.data.clean+Number(clean));
    this.data.earnings=Math.min(10_000_000,this.data.earnings+paid);
    this.data.streak=onTime&&clean ? count(this.data.streak+1) : 0;
    this.data.active=null;
    this.clearReadings();
    return 'Delivered · +$'+paid+' · '+(clean?'Intact':'Damaged')+' · '+(onTime?'On time':'Late');
  }
}
