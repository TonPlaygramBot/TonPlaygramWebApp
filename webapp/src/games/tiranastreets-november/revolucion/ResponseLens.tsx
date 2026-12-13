import type { RefObject } from 'react';
import type { begin } from './campaign.mjs';
import './responseLens.css';

// Small glints stay around the periphery, away from the reticle and HUD.
const drops = [
  [5,27,10],[8,29,4],[14,19,5],[91,20,9],[94,24,4],[88,36,7],
  [95,47,5],[7,58,8],[11,60,4],[21,77,7],[89,68,9],[92,65,4]
];

export function ResponseLens({ lens }: { lens:RefObject<HTMLDivElement> }) {
  return <div className="rv-response" ref={lens} hidden aria-hidden="true">
    <div className="rv-droplets">
      {drops.map(([x,y,d])=><i key={x} style={{left:x+'%',top:y+'%',width:d,height:d*1.2}}/>)}
    </div>
    <div className="rv-veil"/>
    <div className="rv-mist-rim"/>
    <div className="rv-distress"/>
    <div className="rv-contact-rim"><i/></div>
  </div>;
}

// A render samples the final fixed tick, including when it crossed several
// impacts. No DOM clocks, transient timers or React updates for the effect.
export function drawResponse(node:HTMLDivElement|null,s:ReturnType<typeof begin>) {
  if (!node) return;
  const r=s.feedback, camera=s.session?.camera;
  const off=camera?.kind==='spectator' || camera?.kind==='overview' || (s.tour?.ride?.active ?? -1)>=0;
  if (off || !(r.wet || r.mist || r.veil || r.sting || r.pulse)) {
    if (!node.hidden) node.hidden=true;
    return;
  }
  node.hidden=false;
  const style=node.style;
  style.setProperty('--splashes',r.wet.toFixed(3));
  style.setProperty('--mist',r.mist.toFixed(3));
  style.setProperty('--veil',r.veil.toFixed(3));
  node.dataset.veil=String(r.veil>0);
  node.dataset.focus=String(!!camera?.arcade && (camera.focusLoad ?? 0)>.25);
  style.setProperty('--sting',r.sting.toFixed(3));
  style.setProperty('--contact',r.pulse.toFixed(3));
  if (r.pulse) {
    style.setProperty('--bearing',(r.bearing-(camera?.yaw ?? s.view.yaw))+'rad');
    node.dataset.blocked=String(r.blocked);
  }
}
