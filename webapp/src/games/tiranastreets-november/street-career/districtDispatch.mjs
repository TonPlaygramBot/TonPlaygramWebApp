// Local courier work in free roam. Stops are authored handoff points on the
// game's walk graph. No coordinates, quotes or prize values come from storage.
const distance = (a,b) => Math.hypot(a.x-b.x,a.z-b.z);
const stop = (id,name,x,z) => Object.freeze({id,name,x,z});
export const DISPATCH_STOPS = Object.freeze([
  stop('square','Skënderbej',-65.87,96.19),
  stop('rinia','Parku Rinia',-127.81,284.55),
  stop('pyramid','Piramida',98,516.09),
  stop('blloku','Blloku',-214.51,827.03),
  stop('mother','Nënë Tereza',240.93,969.39),
  stop('lana','Lana',85.38,678.17),
  stop('delvina','Delvina',-945.21,965.65),
  stop('pazari','Pazari i Ri',419.12,-282.26),
  stop('tabaket','Ura e Tabakëve',615.72,127.39),
  stop('east','Lana Lindore',812.99,715.82),
  stop('kavaja','Rruga e Kavajës',-670.22,128.47),
  stop('zogu','Zogu I',-98.25,-622.86),
  stop('center','Qendër',7.36,177.09)
]);
const byId = new Map(DISPATCH_STOPS.map(s=>[s.id,s]));
const count = n => Number.isSafeInteger(n) && n>=0 ? Math.min(999999,n) : 0;
const products = ['Bakery orders', 'Studio prints', 'Fresh flowers', 'Bookshop orders'];
const levels = ['Runner','Courier','Dispatcher'];
const rank = n => n>=6 ? 2 : n>=2 ? 1 : 0;

export function normalizeDispatch(raw) {
  const completed=count(raw?.completed);
  const result={
    completed,
    streak:Math.min(completed,count(raw?.streak)),
    clean:Math.min(completed,count(raw?.clean)),
    earnings:Number.isSafeInteger(raw?.earnings) ? Math.max(0,Math.min(10_000_000,raw.earnings)) : 0,
    last:Math.min(999,count(raw?.last)),
    sequence:Math.max(completed,count(raw?.sequence)),
    active:null
  };
  const job=raw?.active;
  if (!job || !Array.isArray(job.stops) || job.stops.length!==3 ||
      !job.stops.every(id=>byId.has(id)) || new Set(job.stops).size!==3 ||
      !['local','priority'].includes(job.kind) || ![0,1,2].includes(job.stage) ||
      !Number.isFinite(job.time) || job.time<0 ||
      !Number.isFinite(job.condition) || job.condition<0 || job.condition>100) return result;
  result.active={kind:job.kind,stops:[...job.stops],stage:job.stage,
    time:job.stage ? Math.min(86400,job.time) : 0,
    condition:job.stage ? job.condition : 100, reversed:job.reversed===true};
  return result;
}

function quote(stats,kind,stops) {
  const [a,b,c]=stops.map(id=>byId.get(id));
  const length=Math.round(distance(a,b)+distance(b,c));
  const priority=kind==='priority';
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

// Pick a nearby collection desk, then rotate local demand. Priority work goes
// farther afield. The same profile and position always produce the same offers.
export function dispatchOffers(stats,player) {
  if (stats.active) return [];
  const [pickup,...area]=[...DISPATCH_STOPS].sort((a,b)=>distance(player,a)-distance(player,b));
  area.sort((a,b)=>distance(pickup,a)-distance(pickup,b));
  const offer=(kind,a,b)=>{
    const stops=[pickup.id,a.id,b.id];
    return {kind,pickup,a,b,stops,...quote(stats,kind,stops)};
  };
  const first=stats.sequence%3;
  const far=area.length-1-stats.sequence%3;
  return [offer('local',area[first],area[(first+1)%3]),
          offer('priority',area[3],area[far])];
}

export class DistrictDispatch {
  constructor(raw) { this.restore(raw); }
  restore(raw) {
    this.data=normalizeDispatch(raw);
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
    const offer=dispatchOffers(this.data,player).find(o=>o.kind===kind);
    if (!offer) return false;
    this.data.active={kind,stops:offer.stops,stage:0,time:0,condition:100,reversed:false};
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
  swap() {
    if (this.active?.stage!==1) return false;
    this.active.reversed=!this.active.reversed;
    return true;
  }
  get target() {
    const job=this.active;
    if(!job)return null;
    const index=job.stage===0||!job.reversed?job.stage:3-job.stage;
    return byId.get(job.stops[index]);
  }
  get targetId(){
    const point=this.target;
    return point ? 'dispatch:'+this.data.sequence+':'+this.active.stage+':'+point.id : '';
  }
  task(){
    const job=this.active;
    if (!job) return;
    // Reordering the drops never changes the agreed fee or deadline.
    const bill=quote(this.data,job.kind,job.stops);
    const name=(job.stage ? 'Deliver · ' : 'Collect · ')+this.target.name;
    const remaining=Math.max(0,Math.ceil(bill.seconds-job.time));
    return {name,location:this.target.name,detail:bill.label+' · Stop '+(job.stage+1)+'/3 · Approach on foot',
      point:{...this.target,id:this.targetId,name},followStopId:this.targetId,
      bill,remaining,condition:Math.floor(job.condition),stage:job.stage,
      next:byId.get(job.stops[job.reversed?1:2]).name};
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
  visit(id,player) {
    const job=this.active;
    if(!job || id!==this.targetId || player.carId || player.aircraftId ||
       player.health<=0 || player.arrest || !(distance(this.target,player)<4)) return '';
    if(job.stage===0) {
      this.health=player.health;
      job.stage=1;
      return 'Collected both orders · First stop '+this.target.name;
    }
    if(job.stage===1) {
      job.stage=2;
      return 'One delivered · Next stop '+this.target.name;
    }
    const bill=quote(this.data,job.kind,job.stops);
    const onTime=job.time<bill.seconds;
    const clean=job.condition===100;
    const reward=bill.base+(onTime?bill.onTime:0)+(clean?bill.intact:0)+(onTime&&clean?bill.loyalty:0);
    const paid=Math.max(0,Math.min(reward,10_000_000-player.cash));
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
