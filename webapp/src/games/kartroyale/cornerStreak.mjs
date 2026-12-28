import {circuitNotes} from './raceNavigation.mjs';
import {sampleCircuitDistance} from './circuitMetrics.mjs';

// Regular solo circuits. Use the same signed turns as the direction arrows.
// Sample in simulation metres so turning off the racing line or changing
// display refresh rate cannot change when the kart qualifies.
const APPROACH=11, EXIT=10, RESERVE_TIME=3;
export function createCornerStreak(track,exitBoost=false) {
  const bends=circuitNotes(track).turns.filter(turn=>
    turn.at>APPROACH && turn.at+EXIT<track.length);
  let previous, lastYaw, lastImpact, lastRecovery, active;
  let next=0, lap=0, count=0, best=0, total=0;
  let bonus=0, reserve=0, expires=0;
  let exits=0, ready=0, released=0;
  function breakStreak(){
    count=0;
    active=undefined;
    reserve=expires=ready=released=0;
  }
  return {
    step(r,dt){
      if(!(dt>0)||!Number.isFinite(dt)||!bends.length)return;
      if(!r||r.finished||r.retired||r.disconnected||r.ai||!Number.isFinite(r.progress)){
        breakStreak();
        return;
      }
      const at=r.progress*track.length;
      const delta=at-previous;
      const heading=r.velocityYaw??r.yaw;
      const rotation=heading-lastYaw;
      const reset=previous===undefined||r.impactId!==lastImpact||r.recoveryAt!==lastRecovery||
        delta<-.25||delta>7||r.reversing||r.waterRecovery||r.rollTime||r.wallContact||r.collision>0;
      previous=at;lastYaw=heading;lastImpact=r.impactId;lastRecovery=r.recoveryAt;
      if(r.lap>lap){
        lap=r.lap;
        next=0;
      }
      if(reset||r.lap!==lap){
        breakStreak();
        return;
      }
      if(!lap)return;
      // Advance only on forward entry. A reverse or recovery cannot farm
      // a previously visited corner, even if the first attempt failed.
      const station=at-(lap-1)*track.length;
      while(next<bends.length&&station>=bends[next].at-APPROACH){
        const turn=bends[next++];
        if(active||station-delta>=turn.at-APPROACH)breakStreak();
        if(station-delta<turn.at-APPROACH)active={turn,rotation:0,apex:false};
      }
      if(active){
        const {turn}=active;
        const line=sampleCircuitDistance(track,station);
        const x=r.x-line.x,z=r.z-line.z;
        const width=track.points[line.index].width??track.width;
        if(r.speed<3||r.airborne||Math.hypot(x,z)>width/2){
          breakStreak();
          return;
        }
        // Braking must occur on approach. Only a clean turn can bank
        // the recovered energy, so a skid or a straight-line tap pays nothing.
        if(exitBoost&&!active.apex&&r.braking&&r.acceleration<-8){
          active.braking=(active.braking||0)+dt;
        }
        active.rotation+=Math.atan2(Math.sin(rotation),Math.cos(rotation));
        // The centre or inside lane counts. Leave room for touchscreen
        // steering and for the racing line to blend two adjacent turns.
        if(station>=turn.at&&!active.apex){
          const inside=(x*Math.cos(line.yaw)-z*Math.sin(line.yaw))*Math.sign(turn.change);
          if(inside<-.7){breakStreak();return;}
          active.apex=true;
        }
        if(station>=turn.at+EXIT){
          if(r.speed<6||Math.cos(heading-line.yaw)<.72||active.rotation/turn.change<.32){
            breakStreak();
            return;
          }
          if(active.braking>=.1)ready=1.2;
          active=undefined;
          best=Math.max(best,++count);
          total++;
          bonus=Math.min(12,3+count*3);
          expires=RESERVE_TIME;
          reserve=bonus;
          r.boostEvent++;
        }
      }
      // Keep the exit under pedal control. A driver may finish braking
      // before applying power. Never spend the charge mid-jump or stack
      // it on an existing turbo, and cancel the window on a new contact.
      if(ready>0){
        if(r.airborne||r.drifting||r.speed<5||r.turbo>0||r.boosting)ready=0;
        else if(r.input?.throttle&&!r.braking&&Math.abs(r.steering)<.46){
          r.turbo=.72;
          exits++;
          ready=0;
          released=1.25;
        }else ready=Math.max(0,ready-dt);
      }
      released=Math.max(0,released-dt);
      // Refill the standard corner bonus regardless of exit technique.
      // A full tank can use the bonus by pressing BOOST in the next 3 s.
      if(expires>0){
        const refill=Math.min(reserve,Math.max(0,100-r.boost));
        r.boost+=refill;
        reserve-=refill;
        expires=Math.max(0,expires-dt);
      }
    },
    cue(){
      if(released>0)return {count,bonus,exit:'boost'};
      if(ready>0)return {count,bonus,exit:'ready'};
      if(active?.braking>=.1)return {count,bonus:0,exit:'charging'};
      if(expires>1.4)return {count,bonus};
      if(active)return {count,bonus:0};
    },
    report(){return exitBoost?{best,total,exits}:{best,total};}
  };
}
