export const ROYALE_LANDING_SECONDS=.31;
const unit=x=>Number.isFinite(x)?Math.max(0,Math.min(1,x)):0;
const smooth=x=>unit(x)**2*(3-2*unit(x));
export class RoyaleLandingCue{
 reset(){this.epoch=undefined;this.observedGround=false;this.air=0;this.glide=false;this.started=undefined;}
 constructor(){this.reset();}
 sample({enabled,time,dt,grounded,gliding,landUntil}){
  if(!enabled||!Number.isFinite(time)){this.reset();return undefined;}
  if(this.epoch!==undefined&&time<this.epoch)this.reset();
  this.epoch=time;
  if(!grounded||gliding){
   this.started=undefined;
   this.glide||=!!gliding;
   this.air+=Number.isFinite(dt)?Math.max(0,Math.min(.1,dt)):0;
   return undefined;
  }
  const confirmed=this.glide||(this.observedGround&&this.air>=.075&&Number.isFinite(landUntil)&&landUntil>time);
  if(confirmed)this.started=time;
  this.observedGround=true;this.air=0;this.glide=false;
  if(this.started===undefined)return undefined;
  const p=(time-this.started)/ROYALE_LANDING_SECONDS;
  if(p>=1){this.started=undefined;return undefined;}
  return {phase:unit(p),weight:smooth(p/.13)*(1-smooth((p-.45)/.55))};
 }
}

/** Presentation observes a real takeoff and latches pre-jump horizontal travel.
 * A stationary jump, walking off a ledge or parachuting cannot use this layer. */
export class RoyaleAthleticCue {
 constructor(){this.reset();}
 reset(){this.lastGround=false;this.speed=0;this.start=undefined;this.epoch=undefined;}
 sample({enabled,time,grounded,gliding,vy,travelSpeed}){
  if(!enabled||gliding||!Number.isFinite(time)){this.reset();return undefined;}
  if(this.epoch!==undefined&&time<this.epoch)this.reset();
  this.epoch=time;
  if(grounded){this.lastGround=true;this.speed=Number.isFinite(travelSpeed)?Math.max(0,travelSpeed):0;this.start=undefined;return undefined;}
  if(this.lastGround&&vy>.2&&this.speed>.85)this.start=time;
  this.lastGround=false;
  if(this.start===undefined)return undefined;
  const elapsed=Math.max(0,time-this.start),blend=.44+.56*unit(this.speed/8);
  // Crossfade the end of the takeoff and the start of the air cycle.
  const air=unit((elapsed-.14)/.14);
  return {takeoff:unit(elapsed/.21),air:((Math.max(0,elapsed-.14))/.55)%1,
   takeoffWeight:(1-air)*blend*smooth(elapsed/.06),airWeight:air*blend};
 }
}
