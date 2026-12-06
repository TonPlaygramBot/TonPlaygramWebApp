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
