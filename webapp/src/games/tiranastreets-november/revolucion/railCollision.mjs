import { toptaniIndex, toptaniRails } from './toptani.mjs';

export function hasRails(s) {
  return s?.session?.mode==='free' && (s.tour?.district ?? s.session.config?.district)===toptaniIndex;
}

// The gathering uses district coordinates. Travel can be in any district's
// frame, so cache a second set of the same oriented panels in city metres.
export function railFrames({x=0,z=0,yaw=0}={}) {
  const c=Math.cos(yaw), s=Math.sin(yaw);
  return toptaniRails.map(r=>({
    x:x+c*r.x+s*r.z, z:z-s*r.x+c*r.z, w:r.length/2,
    c:Math.cos(yaw+r.yaw), s:Math.sin(yaw+r.yaw)
  }));
}
export const localRails=railFrames();

const depth=.1, height=1.1, epsilon=1e-9;
// Sweep the three slabs over the same interval. A low throw and a contact
// probe meet metal, while a throw that has already cleared the top passes.
export function railHit(rails,x,y,z,dx,dy,dz,r,walking=false) {
  if (Math.min(y,y+dy)>height+r || Math.max(y,y+dy)<-r) return;
  const rise=dy>0 ? -r : height+r;
  const y0=dy ? (rise-y)/dy : 0, y1=dy ? (height-rise-y)/dy : 1;
  let hit;
  for (const rail of rails) {
    const ox=x-rail.x, oz=z-rail.z;
    const reach=rail.w+depth+2*r;
    if (Math.abs(ox)>reach+Math.abs(dx) || Math.abs(oz)>reach+Math.abs(dz)) continue;
    const {c,s}=rail, w=rail.w+r, d=depth+r;
    const u=ox*c-oz*s, v=ox*s+oz*c;
    const du=dx*c-dz*s, dv=dx*s+dz*c;
    // Sliding along a face must also clear the next bank's end cap.
    // Keep exact grazing hits for throws and visibility rays.
    const rim=walking ? -epsilon : epsilon;
    if (Math.abs(du)<epsilon && Math.abs(u)>w+rim || Math.abs(dv)<epsilon && Math.abs(v)>d+rim) continue;
    const side=du>0 ? -w : w, face=dv>0 ? -d : d;
    const u0=Math.abs(du)<epsilon ? -Infinity : (side-u)/du;
    const v0=Math.abs(dv)<epsilon ? -Infinity : (face-v)/dv;
    const t=Math.max(0,u0,v0,y0);
    if (t>1 || hit && t>=hit.t || t>y1+epsilon ||
        Math.abs(du)>=epsilon && t>(-side-u)/du+epsilon ||
        Math.abs(dv)>=epsilon && t>(-face-v)/dv+epsilon) continue;

    // Keep an initial overlap on its nearest side, allowing escape. Inward
    // normals follow the existing projectile and reflection convention.
    const end=t===0 ? w-Math.abs(u)<d-Math.abs(v) : u0>v0;
    const position=end ? u : v, delta=end ? du : dv;
    const sign=t===0 ? -Math.sign(position || delta || 1) : Math.sign(delta);
    const push=t===0 ? (end ? w : d)-Math.abs(position) : 0;
    if (walking && push+(1-t)*delta*sign<=epsilon) continue;
    hit={t,nx:(end ? c : s)*sign,nz:(end ? -s : c)*sign,push};
  }
  return hit;
}

// Subtract only the blocked part of the step and velocity. A diagonal push
// retains its tangent, including while sliding along a rotated panel.
export function slideRails(p,x,z,rails=localRails,radius=.34) {
  const dx=p.x-x, dz=p.z-z;
  const hit=railHit(rails,x,1,z,dx,0,dz,radius,true);
  if (!hit) return;
  const {t,nx,nz,push}=hit;
  const back=push+(1-t)*(dx*nx+dz*nz);
  p.x-=nx*back;
  p.z-=nz*back;
  if (p.vx!=null) {
    const inward=Math.max(0,p.vx*nx+p.vz*nz);
    p.vx-=nx*inward;
    p.vz-=nz*inward;
  }
}
