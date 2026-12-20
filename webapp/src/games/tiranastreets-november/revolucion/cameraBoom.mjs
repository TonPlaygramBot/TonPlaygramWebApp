import { cameraBlocked } from './arcadePhysics.mjs';
import { clearDistrictView } from './cityWalk.mjs';

// Keep a sphere around the head, including while negotiating a corner.
// Only the reach eases on leaving a wall. Rotating or releasing the stick
// must never add trailing yaw, and zoom must never move the eye into Turi.
export const minimumBoom = 2.45;
// A circular lift has infinite slope at the equator. Join the upper
// hemisphere to a level boom with a tangent parabola outside the sphere
// so a tiny pinch or one step by a wall cannot jerk the eye upwards.
const joinHeight=.85;
const joinDepth=Math.sqrt(minimumBoom**2-joinHeight**2);
const blendWidth=2*joinHeight**2/joinDepth;
const levelDepth=joinDepth+blendWidth;

export function createCameraBoom() {
  const pivot={x:0,y:1.605,z:0}, probe={x:0,y:0,z:0};
  let compressed=false, length=Infinity, previous, lastView='', lastTime=-1;
  function reset() {
    previous=undefined;
    lastView='';
    length=Infinity;
    compressed=false;
    lastTime=-1;
  }

  function place(march, eye, focus, dt, shoulder, calm) {
    const session=march.session, view=session?.camera;
    const mode=view?.kind ?? (march.view?.enabled ? 'first' : 'follow');
    if (mode!=='follow' && mode!=='orbit') { reset(); return; }
    if (march!==previous || mode!==lastView || march.elapsed<lastTime) reset();
    previous=march;
    lastView=mode;
    lastTime=march.elapsed;

    pivot.x=march.player.x;
    pivot.z=march.player.z;
    const dx=eye.x-pivot.x, dy=eye.y-pivot.y, dz=eye.z-pivot.z;
    const horizontal=Math.hypot(dx,dz);
    const size=Math.max(.001,Math.hypot(horizontal,dy));
    const pad=.22;
    const walking=march.tour?.walking;
    const district=march.tour?.district;

    // Prefer the requested ray. If it must shorten, lift the camera up
    // its vertical arc instead of collapsing it through the head. The
    // full segment must fit, even when the wall is only a thin plane.
    function fits(scale) {
      probe.x=pivot.x+dx*scale;
      probe.z=pivot.z+dz*scale;
      const height=dy*scale;
      const depth=horizontal*scale;
      const lift=depth<=joinDepth ? Math.sqrt(minimumBoom**2-depth**2) :
        joinHeight*Math.max(0,(levelDepth-depth)/blendWidth)**2;
      // Even when looking upward, cross the horizontal plane *before*
      // moving into the exclusion radius. No sign flip in the elevation.
      const room=Math.min(1,Math.max(0,(depth-levelDepth)/.42));
      probe.y=pivot.y+(height<0 && depth>=levelDepth ? height*room : Math.max(height,lift));
      return (walking || !cameraBlocked(march,pivot,probe,pad)) &&
        clearDistrictView(district,pivot,probe,pad,walking && !!march.tour.ride);
    }

    const wanted=Math.max(size,minimumBoom);
    let scale=1;
    if (!fits(1)) {
      let lo=0,hi=1;
      for (let step=0;step<8;step++) {
        const mid=(lo+hi)*.5;
        if (fits(mid)) lo=mid;
        else hi=mid;
      }
      scale=lo;
    }
    const available=wanted*scale;
    // Spring only after a real obstruction. Applying this to a longer
    // framing preset would add a second lag and could rotate the sightline
    // during a drag, even with a fully clear street.
    const requested=calm || !compressed || length>=available-.0001 ? available :
      Math.min(available, length+(available-length)*(1-Math.exp(-9*Math.max(0,dt))));
    // Skip a second probe in the common, unobstructed case. If a moving
    // object crossed the return arc this frame, use the clear end instead.
    if ((requested!==wanted || scale!==1) && !fits(requested/wanted)) {
      fits(scale);
      length=available;
    } else length=requested;
    compressed=scale<1 || length<available;
    eye.x=probe.x;
    eye.y=probe.y;
    eye.z=probe.z;
    if (!shoulder) {
      // Keep Turi framed as the camera rises. Preserve the player's yaw
      // even if the only remaining free space is directly overhead.
      const lead=Math.min(1,length/wanted);
      const ahead=Math.max(.08,Math.hypot(focus.x-pivot.x,focus.z-pivot.z)*lead);
      if (lead<.999) {
        const angle=Math.atan2(-dx,dz);
        focus.x=pivot.x+ahead*Math.sin(angle);
        focus.z=pivot.z-ahead*Math.cos(angle);
      }
    }
  }
  return {place,reset};
}
