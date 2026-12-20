import type { RefObject } from 'react';
import { hasBonus } from './gear.mjs';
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
    <div className="rv-saline"><i/><i/><i/></div>
    <div className="rv-distress"/>
    <div className="rv-pepper"/>
    <div className="rv-contact-rim"><i/></div>
  </div>;
}

// A render samples the final fixed tick, including when it crossed several
// impacts. No DOM clocks, transient timers or React updates for the effect.
export function drawResponse(node:HTMLDivElement|null,s:ReturnType<typeof begin>) {
  if (!node) return;
  const r=s.feedback, camera=s.session?.camera;
  const off=camera?.kind==='spectator' || camera?.kind==='overview' || (s.tour?.ride?.active ?? -1)>=0;
  // The helper reaches for .2 s, then rinses until 1.1 s. The patient
  // clock also stops the spray on interruption or when treatment ends.
  const p=s.session?.field?.player;
  const rinse=p && !p.rescue && p.eyeSting>0 && p.help>.2 && p.help<1.1 ? (p.help-.2)/.9 : 0;
  const sting=hasBonus(s.equipped,'mask') ? 0 : r.sting;
  if (off || !(rinse || r.wet || r.mist || r.veil || sting || r.pepper || r.pulse)) {
    if (!node.hidden) node.hidden=true;
    return;
  }
  node.hidden=false;
  const style=node.style;
  node.dataset.rinse=String(rinse>0);
  if (rinse) {
    style.setProperty('--rinse',rinse.toFixed(3));
    style.setProperty('--beads',Math.min(1,rinse*8,(1-rinse)*5).toFixed(3));
  }
  style.setProperty('--splashes',r.wet.toFixed(3));
  // The breathing response can continue after vision has cleared.
  const rim=s.session?.mode==='free' ? Math.min(r.mist,r.veil) : r.mist;
  style.setProperty('--mist',rim.toFixed(3));
  style.setProperty('--veil',r.veil.toFixed(3));
  node.dataset.veil=String(r.veil>0);
  node.dataset.focus=String(!!camera?.arcade && (camera.focusLoad ?? 0)>.25);
  style.setProperty('--sting',sting.toFixed(3));
  node.dataset.pepper=String(r.pepper>0);
  if (r.pepper) style.setProperty('--pepper',r.pepper.toFixed(3));
  style.setProperty('--contact',r.pulse.toFixed(3));
  if (r.pulse) {
    style.setProperty('--bearing',(r.bearing-(camera?.yaw ?? s.view.yaw))+'rad');
    node.dataset.blocked=String(r.blocked);
  }
}
