import * as THREE from 'three';
import { inkGesture } from './arcadeGrip.mjs';
import type { begin } from './campaign.mjs';

type March = ReturnType<typeof begin>;
const {sin,cos,PI} = Math;

// A hand-drawn Y of turquoise light, one continuous ribbon and a gold
// star. Construct their strips in the player's frame, once per visible
// frame, in a single reusable mesh. Width is in scene units.
export function createInkArc() {
  const group = new THREE.Group();
  group.name = 'Ink · glow arc';
  group.visible = false;
  const geometry = new THREE.BufferGeometry();
  const xyz = new THREE.BufferAttribute(new Float32Array(512*3),3).setUsage(THREE.DynamicDrawUsage);
  const rgba = new THREE.BufferAttribute(new Float32Array(512*4),4).setUsage(THREE.DynamicDrawUsage);
  const index = new THREE.BufferAttribute(new Uint16Array(512*6),1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position',xyz).setAttribute('color',rgba).setIndex(index);
  const material = new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, depthWrite:false, toneMapped:false, side:THREE.DoubleSide
  });
  material.forceSinglePass = true;
  const mesh = new THREE.Mesh(geometry,material);
  mesh.frustumCulled = false;
  group.add(mesh);

  const aqua = new THREE.Color(0x04f6ff), blue = new THREE.Color(0x3541ee);
  const berry = new THREE.Color(0xec147f), yellow = new THREE.Color(0xffc318);
  const bright = new THREE.Color(0xfffbee), edge = new THREE.Color();
  let vertices = 0, indices = 0;
  function vertex(x:number,y:number,z:number,color:THREE.Color,a:number) {
    xyz.setXYZ(vertices,x,y,-z);
    rgba.setXYZW(vertices++,color.r,color.g,color.b,a);
  }
  function triangle(a:number,b:number,c:number) {
    index.setX(indices++,a);
    index.setX(indices++,b);
    index.setX(indices++,c);
  }
  function cross(first:boolean,x:number,y:number,z:number,dx:number,dy:number,tint:THREE.Color,shine:number) {
    const row = vertices;
    vertex(x-2*dx,y-2*dy,z,tint,0);
    vertex(x-.72*dx,y-.72*dy,z,tint,.97);
    vertex(x,y,z,bright,shine);
    vertex(x+.72*dx,y+.72*dy,z,tint,.97);
    vertex(x+2*dx,y+2*dy,z,tint,0);
    if (!first) for (let k=row; k<row+4; k++) {
      triangle(k-5,k,k+1);
      triangle(k-5,k+1,k-4);
    }
  }
  function glow(x:number,y:number,z:number,size:number,teeth:number,angle:number) {
    if (size<.001) return;
    const center = vertices;
    vertex(x,y,z,bright,1);
    for (let j=0;j<=2*teeth;j++) {
      const theta = angle+PI*j/teeth;
      const length = size*.75;
      const dx = length*cos(theta), dy = length*sin(theta);
      const tip = vertices;
      vertex(x+dx,y+dy,z,j%2 ? bright : yellow,1);
      vertex(x+dx*1.31,y+dy*1.31,z,berry,0);
      if (j) {
        triangle(center,tip-2,tip);
        triangle(tip,tip-2,tip-1);
        triangle(tip,tip-1,tip+1);
      }
    }
  }
  const up = new THREE.Vector3(0,1,0);
  function update(s:March, calm:boolean, offset?: THREE.Vector3) {
    const p = s.duel?.player;
    const a = p?.action;
    group.visible = !!p && !p.gloveBusy && (a?.kind ?? p.selected)==='ink' && !p.fall && !p.reach &&
      !(p.guard>.2) && !!(a || p.ammo.ink);
    if (!group.visible) return;
    vertices = indices = 0;
    group.position.set(s.player.x,group.position.y,s.player.z);
    group.rotation.y = -p.facing;
    if (offset) mesh.position.copy(offset).applyAxisAngle(up,p.facing);
    else mesh.position.set(0,0,0);
    const {anchor,orb,charge,open} = inkGesture(p);
    const t = calm ? 0 : s.elapsed ?? 0;
    const w = .135+.018*charge;
    const x = anchor.right, y = anchor.height, z = anchor.forward;
    const top = y+.197;
    // The lower stem is braided into the left palm. Each branch sweeps
    // outward from it and comes to a point under one of the glints.
    for (let j=0;j<=8;j++) {
      const u = j/8;
      cross(!j,x+.008*sin(PI*u),y-.079+.161*u,z,.022-.008*u,0,blue,.94);
    }
    for (const sign of [-1,1]) {
      for (let j=0;j<=12;j++) {
        const u = j/12, bow = sin(PI*u);
        const radius = .014+.004*bow;
        const dx = w+.032*PI*cos(PI*u), dy = .115;
        const r = radius/Math.hypot(dx,dy);
        cross(!j,x+sign*(w*u+.032*bow), y+.082+dy*u,z,
          dy*r,-sign*dx*r,edge.copy(blue).lerp(aqua,u),.96);
      }
      glow(x+sign*w,top,z,.026+.006*charge,4,PI*.5);
    }
    // A single strip travels through the moving light. On release the
    // middle of the strip drifts back to the glyph as the orb departs.
    const live = !a?.spent;
    const gather = live ? 0 : THREE.MathUtils.smoothstep(a.age,a.wind,a.wind+a.active);
    const cx = orb.right+(x-orb.right)*gather;
    const cy = orb.height+(top-.033-orb.height)*gather;
    const cz = orb.forward+(z-orb.forward)*gather;
    for (let j=0;j<=32;j++) {
      const u = (j-16)/16, v = Math.abs(u);
      const dx = x + Math.sign(u)*w-cx, dy = top-cy;
      const width = (.009+.004*charge)/Math.max(.01,Math.hypot(dx,dy));
      const glow = .81+.18*sin(14*u-t*7);
      cross(!j,cx+dx*v,cy+dy*v*v,cz+(z-cz)*v,
        -Math.sign(u)*dy*width,Math.abs(dx)*width,edge.copy(berry).lerp(aqua,v*v),glow);
    }
    // Leave the small mineral visible in the centre of the light arc.
    if (!s.duel.pebbles) glow(cx,cy,cz,(.088+.014*charge)*(1-gather),5,PI/2+.09*sin(t*2));
    for (let j=0;j<5;j++) {
      const phase = t*.95+2*PI*j/5;
      glow(x+cos(phase)*.16,y+.083+sin(phase)*.14,z,
        (.005+.007*charge)*(1-open),4,phase);
    }
    geometry.setDrawRange(0,indices);
    xyz.needsUpdate = rgba.needsUpdate = index.needsUpdate = true;
  }
  function dispose() {
    group.removeFromParent();
    group.clear();
    geometry.dispose();
    material.dispose();
  }
  return {group,update,dispose};
}
