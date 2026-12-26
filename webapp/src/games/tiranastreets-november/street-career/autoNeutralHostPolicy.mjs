export const VERIFIED_AUTO_IDENTITY='adult-older-formal-dark-suit';
const complete=s=>!!s&&Number.isFinite(s.fps)&&s.fps>0&&Number.isInteger(s.samples)&&s.samples/s.fps>=1.75;
const healthy=s=>complete(s)&&s.samples>=100&&s.fps>=58&&s.p95<=20&&s.longestMs<=45;
export class AutoNeutralHostPolicy{
 #admitted=false;#ready=false;#retired=false;#hits=0;#bad=0;#first=null;#last=null;
 suspend(){this.#ready=false;this.#hits=0;this.#bad=0;this.#first=null;this.#last=null;}
 update(i,r,now){
  if(i.setting!=='auto'){this.suspend();return 'off';}
  if(this.#retired)return 'retired';
  if(!i.active||!i.visible){this.suspend();return 'suspended';}
  if(!i.solo){this.suspend();if(this.#admitted)this.#retired=true;return this.#retired?'retired':'suspended';}
  if(i.effective!=='balanced'||i.targetFps<60||!(i.memory>=8)||!(i.cores>=6)||i.saveData||i.pair||!i.contextReady||!(i.resolution>=.99)||(i.preference!==null&&i.preference!==VERIFIED_AUTO_IDENTITY)){
   this.suspend();if(this.#admitted)this.#retired=true;return this.#retired?'retired':'waiting';
  }
  if(!r||!Number.isFinite(r.at)||r.at>now||now-r.at>750||!complete(r.sample))return this.#ready?'admitted':this.#admitted?'suspended':'waiting';
  if(r.at===this.#last)return this.#ready?'admitted':this.#admitted?'suspended':'waiting';
  if(this.#last!==null&&(r.at-this.#last<450||r.at-this.#last>750))this.suspend();
  this.#last=r.at;
  if(!healthy(r.sample)){
   this.#hits=0;this.#first=null;
   if(this.#admitted&&++this.#bad>=2)this.#retired=true;
   return this.#retired?'retired':this.#ready?'admitted':this.#admitted?'suspended':'waiting';
  }
  this.#bad=0;
  if(!this.#ready){this.#first??=r.at;if(++this.#hits>=9&&r.at-this.#first>=4000)this.#admitted=this.#ready=true;}
  return this.#ready?'admitted':this.#admitted?'suspended':'waiting';
 }
}
