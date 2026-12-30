// One opening per live Career visit. Everyone remains a member of the
// district roster, including during the transition to DistrictFlow.
import {requestDispersalBaton} from '../../revolucion/arcade.mjs';
import {setupPyramidFleet,stepPyramidFleet} from '../../revolucion/pyramidFleet.mjs';

function place(a,x,z) {
  a.x=a.goal.x=x;
  a.z=a.goal.z=z;
  a.pyramidMove={x,z,speed:1.45};
}

export function setupPyramidOpening(s) {
  const u=s.session;
  if (!u.config.pyramidStart || u.pyramidOpening) return;
  u.pyramidOpening={phase:'line',age:0,started:false};
  setupPyramidFleet(s);
  let back=0;
  for (const a of u.crowd.agents) {
    if (a.mounted || a.hidden || a.inTransit) continue;
    if (a.side<0) {
      // Five central columns, four on the flanks. Same footprint with
      // one rank on battery and two on the normal profile.
      const col=[0,-1,1,-2,2,-3,3,-4,4][a.id%9], row=Math.floor(a.id/9);
      place(a,col*1.24+(row ? .24 : 0),-15.55-row*1.42);
      a.postX=a.x;
      a.postDepth=row*1.42;
    } else if (a.frontRow>=0 && a.frontRow<10) {
      a.pyramidHood=true;
      a.plainClothes=false;
      place(a,(a.frontRow-4.5)*1.12,-8.05+.10*Math.sin(a.phase));
    } else {
      const row=Math.floor(back/9);
      place(a,(back%9-4)*1.20+.22*Math.sin(a.phase),-6.42+row*1.54+.14*Math.cos(a.phase));
      back++;
    }
  }
}

function free(a) {
  return !a.hidden && !a.mounted && !a.inTransit && a.visible!==false &&
    !a.paired && !a.held && !a.injury && !a.rescue && !a.fallingBack && !a.retiring &&
    !a.extinguishing && !a.relocating && !a.duel?.fall && !a.duel?.stun && !a.duel?.withdraw;
}

function pursue(s,a,move) {
  let nearest,score=Infinity;
  // Prefer the same column to keep both wings moving instead of sending
  // every officer to one person in the middle.
  for (const b of s.session.crowd.agents) {
    if (b.side<=0 || b.helper || b.z>1.6 || b.duel?.batonContact?.collapsed || b.z<a.z-1.4 || !free(b)) continue;
    const dx=a.x-b.x,dz=a.z-b.z,d=dx*dx*1.6+dz*dz;
    if (d<score) {score=d;nearest=b;}
  }
  if (!nearest) {move.x=a.x;move.z=a.z;move.speed=0;return;}
  const gap=Math.hypot(nearest.x-a.x,nearest.z-a.z);
  const follow=Math.max(0,1-.85/Math.max(.01,gap));
  move.x=a.x+(nearest.x-a.x)*follow;
  move.z=a.z+(nearest.z-a.z)*follow;
  move.speed=5.85+.32*Math.sin(a.phase);
  if (gap<=1.38) requestDispersalBaton(s,a,nearest);
}

export function stepPyramidOpening(s,dt,near,riot,action=false) {
  const u=s.session,opening=u.pyramidOpening,line=u.crowd.line;
  if (!opening || !(dt>0)) return;
  if (opening.phase!=='districts') {
    if (near && Math.hypot(s.player.x,s.player.z+9)<25) opening.started=true;
    if (opening.started) opening.age+=dt;
    if (!riot || s.outcome || line.recallPatrols || line.departed || line.officersHurt>5 ||
        (opening.phase==='disperse' && opening.age>=15)) {
      opening.phase='districts';
      for (const a of u.crowd.agents) {
        a.pyramidMove=undefined;
        a.pyramidRunning=false;
      }
    } else if (opening.phase==='line' && opening.started && (action || opening.age>=6)) {
      opening.phase='disperse';
      opening.age=0;
    }
  }
  stepPyramidFleet(s,dt);
  if (opening.phase!=='disperse') return;
  for (const a of u.crowd.agents) {
    const move=a.pyramidMove;
    if (!move || !free(a)) continue;
    if (a.side<0) {
      if (opening.age>=.22*Math.floor(a.id/9)) pursue(s,a,move);
    } else {
      // Back rows clear an exit first. Stagger the front, then fork
      // towards the district routes without crossing the parked convoy.
      if (opening.age < (a.pyramidHood?1.32:.4)+.32*Math.sin(a.phase)) continue;
      move.x=Math.sign(move.x || 1)*(2.1+3.1*(.5+.5*Math.cos(a.phase)));
      move.z=3.45;
      move.speed=4.28+.65*Math.sin(a.phase);
    }
  }
}
