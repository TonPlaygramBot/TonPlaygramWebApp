import {raceDraftReceipt} from './arcadeRules.mjs';

// A local exhibition objective, separate from the race standings and records.
// Distances are from the host's existing closed circuit and fixed-step clock.
const APPROACH = 22, LEAD = 2, HOLD = .45, CHASE_WINDOW = 2.10;
const running = r => r && !r.finished && !r.retired && !r.disconnected;
const moving = r => running(r) && r.speed >= 5 && !r.airborne && !r.reversing
  && !r.waterRecovery && !r.rollTime && !r.wallContact && !(r.collision>0);

const receipt = r => ({impactId:r.impactId,recoveryAt:r.recoveryAt,progress:r.progress});

export function createRivalRun(length) {
  const captured = new Set(), previous = new Map();
  let mark, rejectedSource, cueTime = 0, lastPass;
  const resetMark = () => { mark = undefined; };
  const changed = (r,p) => p && (r.impactId!==p.impactId || r.recoveryAt!==p.recoveryAt ||
    Math.abs(r.progress-p.progress)*length>7);
  const gap = (a, b) => (b.progress-a.progress)*length;
  const nearby = (a,b) => Math.hypot(a.x-b.x,a.z-b.z) <= APPROACH+4 &&
    Math.cos(a.yaw-b.yaw)>.69 && Math.abs((a.groundY??0)-(b.groundY??0))<=2.5;
  return {
    step(player, racers, rawDt) {
      const dt=Number.isFinite(rawDt)?Math.max(0,Math.min(.05,rawDt)):0;
      if(!dt || !(length>0))return 0;
      cueTime=Math.max(0,cueTime-dt);
      const playerPrevious=previous.get(player?.id);
      let reward=0;
      if(!moving(player)||changed(player,playerPrevious))resetMark();
      else{
        const wake=raceDraftReceipt(player);
        if(wake?.sourceId!==rejectedSource)rejectedSource=undefined;
        if(mark){
          const target=racers.find(r=>r.id===mark.id);
          // Once the driver leaves this wake (or earns its turbo), the
          // window starts and cannot be renewed by re-entering the wake.
          if(mark.drafting && (wake?.sourceId!==mark.id || !wake.charging))mark.drafting=false;
          if(!mark.drafting)mark.remaining-=dt;
          const old=previous.get(mark.id);
          // Never reward a pass on a rival which teleported, crashed, or left.
          if(!moving(target)||changed(target,old)||!nearby(player,target)||
            mark.remaining<=0||Math.abs(gap(player,target))>APPROACH) {
            // A rejected mark needs a fresh wake, not its old charge.
            rejectedSource=mark.id;
            resetMark();
          }
          else {
            const lead=gap(target,player);
            if(lead>=LEAD){
              mark.held+=dt;
              if(mark.held+1e-8>=HOLD){
                captured.add(target.id);
                lastPass=target.name;
                cueTime=1.8;
                reward=12;
                resetMark();
              }
            }else mark.held=0;
          }
        }
        if(!mark&&!reward&&wake?.charge>=.28&&wake.sourceId!==rejectedSource&&!captured.has(wake.sourceId)){
          const target=racers.find(r=>r.id===wake.sourceId);
          if(moving(target)&&!changed(target,previous.get(target.id))&&nearby(player,target)&&
            gap(player,target)>0&&gap(player,target)<=APPROACH){
            mark={id:target.id,name:target.name,remaining:CHASE_WINDOW,held:0,drafting:wake.charging};
          }
        }
      }
      for(const r of racers)previous.set(r.id,receipt(r));
      return reward;
    },
    status(){
      return {passes:captured.size,target:mark?.name,secured:mark?.held??0,
        phase:mark?.held>0?'hold':mark?.drafting?'draft':mark?'pass':undefined,
        cue:cueTime>1e-8 ? lastPass : undefined};
    },
    report(finished,position){
      const passes=captured.size;
      const medal=!finished?null:passes>=3&&position>=1&&position<=3?'gold':passes>=2?'silver':passes>=1?'bronze':null;
      return {passes,medal};
    }
  };
}
