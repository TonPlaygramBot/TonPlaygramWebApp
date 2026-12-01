import {NIGHT_BOULEVARD_ID} from './nightBoulevard.mjs';
import {courseClearance,waterClearance} from './raceCourse.mjs';
const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
export function planNightShowdown(track) {
  if(track.id!==NIGHT_BOULEVARD_ID)return null;
  const pts=track.points,n=pts.length,first=Math.floor(n*.61),last=Math.floor(n*.85);
  const order=Array.from({length:last-first},(_,i)=>first+i).sort((a,b)=>Math.abs(a-n*.76)-Math.abs(b-n*.76)||a-b);
  for(const i of order){
    const p=pts[i],f={x:Math.sin(p.yaw),z:Math.cos(p.yaw)},s={x:-f.z,z:f.x};
    if(!pts.slice(i-3,i+4).every(q=>(q.width??track.width)>=5.85&&angle(q.yaw,p.yaw)<.045))continue;
    const x=p.x+s.x*1.20,z=p.z+s.z*1.20;
    if (![x,z,f.x,f.z].every(Number.isFinite)) continue;
    // Transverse pad occupies [0.35, 2.05] m from lane center, leaving
    // at least 0.875 m to the retained edge even at the minimum width.
    let clear=true;
    for (const a of [-5,-3,0,2])for(const lateral of [-.85,0,.85]){
      const qx=x+f.x*a+s.x*lateral,qz=z+f.z*a+s.z*lateral;
      if(Math.min(courseClearance(track,qx,qz),waterClearance(qx,qz))<.8)clear=false;
    }
    if(clear)return Object.freeze({index:i,count:n,x,z,yaw:p.yaw,fx:f.x,fz:f.z,sx:s.x,sz:s.z,distance:p.distance});
  }
  return null;
}

export function createNightShowdown(plan) {
  let status='waiting', previous=null;
  return {
    get status(){return status;},
    step(racer) {
      if(!plan||!racer||racer.finished||racer.retired||status==='claimed'||status==='missed')return 0;
      if(racer.lap!==3){previous=null;return 0;}
      const {x,z,index,speed}=racer;
      if (![x,z,index,speed].every(Number.isFinite)){previous=null;return 0;}
      if(index>=plan.index-14&&index<=plan.index+2)status='ahead';
      const now={x,z,index};
      const prior=previous;previous=now;
      if(prior&&Math.abs(index-plan.index)<=2&&Math.abs(prior.index-plan.index)<=2&&speed>2&&
          Math.hypot(x-prior.x,z-prior.z)<=3){
        const dot=p=>(p.x-plan.x)*plan.fx+(p.z-plan.z)*plan.fz;
        const a=dot(prior),b=dot(now);
        if(a<0&&b>=0){
          const t=-a/(b-a),dx=prior.x+(x-prior.x)*t-plan.x,dz=prior.z+(z-prior.z)*t-plan.z;
          if(Math.abs(dx*plan.sx+dz*plan.sz)<=.85){
            status='claimed';return 24;
          }
        }
      }
      if(index>plan.index+2&&index<plan.count-15)status='missed';
      return 0;
    }
  };
}
