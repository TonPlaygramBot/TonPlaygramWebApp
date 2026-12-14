import { districts } from './cityWalk.mjs';

const wrap = angle => Math.atan2(Math.sin(angle), Math.cos(angle));
const clamp = value => Math.max(-1, Math.min(1, value));

// The session is rebuilt on a join. The tour stays alive and the player
// remains on the same pavement, even when the next street points elsewhere.
export function createCityGait() {
  const pose = {stride:0, rebase:0, lean:0};
  let tour, previous, x=0, z=0, facing=0, time=-1;
  function reset() {
    tour=previous=undefined;
    pose.lean=pose.rebase=pose.stride=0;
  }
  function sample(s, calm) {
    const t=s.tour, u=s.session, p=s.player;
    if (!t || !u || t.ride?.active>=0) { reset(); return pose; }
    const frame=districts[t.district];
    const c=Math.cos(frame.yaw), sn=Math.sin(frame.yaw);
    const worldX=frame.x+c*p.x+sn*p.z, worldZ=frame.z-sn*p.x+c*p.z;
    const heading=u.playerYaw+frame.yaw, dt=s.elapsed-time;
    const connected=t===tour && dt>=0 && dt<.25;
    pose.rebase=connected ? previous.yaw-frame.yaw : 0;
    if (!connected) {
      pose.stride=Math.min(1,Math.hypot(p.vx,p.vz)/7.6);
      pose.lean=0;
    } else if (dt>0) {
      // The stick can still ask for a run when a kerb has cancelled the
      // entire step. Use actual travel, measured on simulation ticks.
      const distance=Math.hypot(worldX-x,worldZ-z);
      if (distance>dt*13+.16) {
        pose.stride=pose.lean=0;
      } else {
        const speed=Math.min(1,distance/dt/7.6);
        pose.stride+=(speed-pose.stride)*(1-Math.exp(-26*dt));
        const turn=clamp(wrap(facing-heading)/(dt*4));
        pose.lean+=(turn*speed-pose.lean)*(1-Math.exp(-11*dt));
      }
    }
    if (calm) pose.lean=0;
    x=worldX; z=worldZ; facing=heading; time=s.elapsed;
    previous=frame; tour=t;
    return pose;
  }
  return {sample,reset};
}

// Keep the outgoing composition in coordinates relative to the current
// player and view. A drag or change of street axes still rotates every
// sample immediately. Only the difference in framing decays over time.
const lens = () => ({side:0, back:0, height:0, pan:0, pitch:0, fov:0});
const handover=.32;
export function createCityFraming() {
  const last=lens(), correction=lens();
  let tour, mode, walking, since=-Infinity, time=-1;
  function reset() {
    tour=undefined;
    since=-Infinity;
  }
  function apply(s,camera,focus,locked,calm) {
    const t=s.tour, view=s.session?.camera;
    if (!t || !view || t.ride?.active>=0 || t.report?.lens || calm ||
        view.kind==='overview' || view.kind==='spectator') return reset();
    const eye=camera.position, p=s.player;
    const sn=Math.sin(view.yaw), c=Math.cos(view.yaw);
    const x=eye.x-p.x, z=eye.z-p.z;
    const dx=focus.x-eye.x, dz=focus.z-eye.z, dy=focus.y-eye.y;
    const side=c*x+sn*z, back=c*z-sn*x;
    const pan=wrap(Math.atan2(dx,-dz)-view.yaw);
    const pitch=Math.atan2(dy,Math.hypot(dx,dz));
    if (tour!==t || mode!==view.kind || s.elapsed<time) reset();
    else if (walking!==t.walking) {
      correction.side=last.side-side;
      correction.back=last.back-back;
      correction.height=last.height-eye.y;
      correction.pan=wrap(last.pan-pan);
      correction.pitch=last.pitch-pitch;
      correction.fov=last.fov-camera.fov;
      since=s.elapsed;
    }
    time=s.elapsed; tour=t; mode=view.kind; walking=t.walking;
    const phase=Math.min(1,(time-since)/handover);
    const w=(1-phase)**2*(1+2*phase);
    last.side=side+w*correction.side;
    last.back=back+w*correction.back;
    last.height=eye.y+w*correction.height;
    last.fov=camera.fov+w*correction.fov;
    last.pan=pan+w*correction.pan;
    last.pitch=pitch+w*correction.pitch;
    if (w<=0) return;
    eye.x=p.x+c*last.side-sn*last.back;
    eye.y=last.height;
    eye.z=p.z+sn*last.side+c*last.back;
    camera.fov=last.fov;
    if (locked) {
      // The selected point of interest must stay centred on re-entry.
      last.pan=wrap(Math.atan2(focus.x-eye.x,eye.z-focus.z)-view.yaw);
      last.pitch=Math.atan2(focus.y-eye.y,Math.hypot(focus.x-eye.x,focus.z-eye.z));
    } else {
      const length=Math.hypot(dx,dy,dz), reach=length*Math.cos(last.pitch);
      focus.x=eye.x+Math.sin(view.yaw+last.pan)*reach;
      focus.y=eye.y+length*Math.sin(last.pitch);
      focus.z=eye.z-Math.cos(view.yaw+last.pan)*reach;
    }
  }
  return {reset,apply};
}
