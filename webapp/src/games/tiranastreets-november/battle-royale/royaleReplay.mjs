// A short, local-only pose buffer. No video, storage or network is involved.
const WINDOW=2, SAMPLE=1/15, CAP=32, LEAD_IN=.4, TAIL=.46;
const point=({x,y,z})=>({x,y,z});
const complete=p=>p&&[p.x,p.y,p.z].every(Number.isFinite);
const copy=(time,opponent,target,impact=false)=>{
  const eye={x:opponent.x,y:opponent.y+1.48,z:opponent.z};
  const aim=impact||opponent.anim==='aim'||!Number.isFinite(opponent.heading);
  const look=aim?{x:target.x,y:target.y+.98,z:target.z}:
    {x:eye.x+Math.sin(opponent.heading)*6,y:eye.y,z:eye.z+Math.cos(opponent.heading)*6};
  return {time,eye,look,target:point(target)};
};
const mix=(a,b,k)=>({x:a.x+(b.x-a.x)*k,y:a.y+(b.y-a.y)*k,z:a.z+(b.z-a.z)*k});
export class RoyaleReplay {
  frames=[];
  clip=null;
  archive=null;
  replayed=false;
  elapsed=0;
  capture(time,target,opponents) {
    if(this.clip||!complete(target)||!Number.isFinite(time))return;
    const last=this.frames.at(-1);
    if(last&&time-last.time<SAMPLE-1e-8)return;
    const bots=new Map();
    for(const o of opponents)if(o.health>0&&complete(o))bots.set(o.id,{...point(o),heading:o.heading,anim:o.anim});
    this.frames.push({time,target:point(target),bots});
    while(this.frames.length>CAP||this.frames[0].time<time-WINDOW)this.frames.shift();
  }
  start(time,target,opponent) {
    if(this.archive||this.clip||!complete(target)||!complete(opponent)||!Number.isFinite(time))return false;
    const firstFrame=this.frames.filter(f=>time-f.time>1e-6&&time-f.time<=WINDOW&&f.bots.has(opponent.id));
    const clip=firstFrame.map(f=>copy(f.time,f.bots.get(opponent.id),f.target));
    clip.push(copy(time,opponent,target,true));
    this.frames.length=0;
    this.clip={samples:clip,opponentId:opponent.id,shotAt:Math.max(LEAD_IN,time-clip[0].time),endTime:time};
    this.archive=this.clip;
    this.elapsed=0;
    return true;
  }
  canReplay() {return !this.clip&&!!this.archive&&!this.replayed;}
  replayOnce() {
    if(!this.canReplay())return false;
    this.replayed=true;
    this.clip=this.archive;
    this.elapsed=0;
    return true;
  }
  frame() {
    if(!this.clip)return undefined;
    const {samples,shotAt,endTime,opponentId}=this.clip;
    const cursor=Math.min(endTime,endTime-shotAt+Math.min(this.elapsed,shotAt));
    const next=samples.findIndex(f=>f.time>=cursor);
    const b=samples[next===-1?samples.length-1:next],a=samples[Math.max(0,next-1)];
    const k=next<=0||b.time<=a.time?0:(cursor-a.time)/(b.time-a.time);
    const target=mix(a.target,b.target,k);
    const impact=this.elapsed>=shotAt;
    return {eye:mix(a.eye,b.eye,k),look:mix(a.look,b.look,k),target,opponentId,impact,
      impactAge:impact ? this.elapsed-shotAt : undefined};
  }
  step(dt) {
    if(!this.clip||!Number.isFinite(dt)||dt<0)return;
    this.elapsed+=Math.min(dt,.15);
    if(this.elapsed>=this.clip.shotAt+TAIL)this.stop();
  }
  stop() {
    this.clip=null;
    this.frames.length=0;
    this.elapsed=0;
  }
}
