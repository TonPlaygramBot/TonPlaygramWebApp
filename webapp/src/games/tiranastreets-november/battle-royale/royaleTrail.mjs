// Local round data only. No actors, names, network, or persistent progression.
export const STRIDE_METERS=40;
export const SECOND_WIND=35;
const SAMPLE_SECONDS=.6;
const outside=(p,zone)=>Math.hypot(p.x-zone.x,p.z-zone.z)>zone.radius;
const vehicle=p=>!!(p.carId||p.aircraftId);

export class RoyaleTrail{
 #frames=[];
 #last;
 #distance=0;
 #meters=0;
 #outsideSeconds=0;
 #usedAt=null;
 #view;

 constructor(sim,zone){
  const p=sim.player;
  this.#last={x:p.x,z:p.z,time:0,outside:outside(p,zone),vehicle:vehicle(p),grounded:!!sim.body?.grounded,relays:0};
  this.#record(p,zone,'Touchdown',false);
 }

 #record(p,zone,event,breakBefore){
  const {time,x,z,outside,vehicle}=this.#last;
  this.#frames.push(Object.freeze({
   time,x,z,outside,vehicle,breakBefore,event,health:Math.max(0,Math.ceil(p.health)),
   ringX:zone.x,ringZ:zone.z,radius:zone.radius,distance:Math.round(this.#distance),
  }));
 }

 // Driven by the match clock. A fixed .12s minimum update and a 135s
 // round cap bound the trail, even with continuous zone edge crossings.
 step(sim,zone,time,relays,finished=false){
  const {player:p,body={}}=sim,prev=this.#last;
  const dt=time-prev.time;
  if(Object.isFrozen(this.#frames)||dt<0||(!finished&&dt===0))return;
  this.#view=undefined;
  const away=outside(p,zone),riding=vehicle(p),changed=riding!==prev.vehicle;
  const distance=Math.hypot(p.x-prev.x,p.z-prev.z);
  // A seat change or corrected position isn't a line travelled.
  const discontinuity=changed||distance>(riding?70:13)*dt+.15;
  if(!discontinuity)this.#distance+=distance;
  this.#outsideSeconds+=dt*(Number(prev.outside)+Number(away))/2;
  let event=away!==prev.outside?(away?'Outside zone':'Back in zone'):
   changed?(riding?'Driving':'On foot'):relays>prev.relays?'Relay '+relays:'';
  if(!finished&&!riding&&!discontinuity&&distance>.01&&body.grounded&&prev.grounded&&p.health>0){
   if(!away&&!prev.outside&&this.#meters<STRIDE_METERS){
    this.#meters=Math.min(STRIDE_METERS,this.#meters+distance);
    if(this.#meters===STRIDE_METERS)event='Second wind ready';
   }
   // Spend once on a real sprint, including a return from outside the ring.
   if(this.#meters===STRIDE_METERS&&this.#usedAt===null&&body.locomotion==='sprint'&&body.stamina<=20){
    body.stamina+=SECOND_WIND;
    this.#usedAt=time;
    event='Second wind +'+SECOND_WIND;
   }
  }
  this.#last={x:p.x,z:p.z,time,outside:away,vehicle:riding,grounded:body.grounded,relays};
  if(finished||event||discontinuity||time-this.#frames.at(-1).time>=SAMPLE_SECONDS){
   this.#record(p,zone,finished?'Finish':event,discontinuity);
  }
  if(finished)Object.freeze(this.#frames);
 }

 get view(){
  return this.#view??=Object.freeze({
   meters:Math.floor(this.#meters),distance:Math.round(this.#distance),outsideSeconds:Math.round(this.#outsideSeconds),
   reserve:this.#usedAt!==null?(this.#last.time-this.#usedAt<2?'boosted':'spent'):this.#meters===STRIDE_METERS?'ready':'charging',
   frames:Object.isFrozen(this.#frames)?this.#frames:null,
  });
 }
}
