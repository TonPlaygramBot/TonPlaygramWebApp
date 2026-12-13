import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { begin } from './campaign.mjs';
import { mistLifetime, mistRadius, sampleLight, signalDuration } from './mistLight.mjs';
import { starFade } from './starMist.mjs';

type March = ReturnType<typeof begin>;
const { sin, cos, PI } = Math;

// Original faceted star. Each ray has a sunlit plane and an amber plane.
// The same shape is stitched into the back of the work glove.
function starGeometry() {
  const points: number[] = [], colors: number[] = [];
  const tint = new THREE.Color();
  const dark = [0xfffdbc, 0xffb51b, 0xff8e13];
  const bright = [0xffffff, 0xffeb75, 0xffdf58];
  for (let i = 0; i < 10; i++) {
    const a = i * PI / 5, b = (i + 1) * PI / 5;
    const r = i % 2 ? .285 : .605, q = i % 2 ? .605 : .285;
    for (const side of [-1, 1]) {
      points.push(0, 0, side * .18, r * sin(a), r * cos(a), 0, q * sin(b), q * cos(b), 0);
      for (const color of i % 2 ? dark : bright) {
        tint.setHex(color).toArray(colors, colors.length);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

// The dark table keeps the gold inlay legible against a bright sky. Bake
// the crown, girdle and inlay into one mesh with colour per cut surface.
function crystalGeometry(star: THREE.BufferGeometry) {
  const points:number[] = [], colors:number[] = [], tint = new THREE.Color();
  const facets = [0x54ffef,0x00cbe4,0x0997cd,0x00ead8,0x00acc9,0x006a9e,0x02f5d5,0xcaffff];
  function corner(i:number, radius:number, z:number, color:number) {
    points.push(.61*radius*sin(i*PI/4),.77*radius*cos(i*PI/4),z);
    tint.setHex(color).toArray(colors,colors.length);
  }
  for (let i=0;i<8;i++) {
    const cut=facets[i], edge=facets[(i+3)%8];
    corner(i,1,0,cut); corner(i+1,1,0,edge); corner(i,.69,.22,0xe2ffff);
    corner(i,.69,.22,edge); corner(i+1,1,0,cut); corner(i+1,.69,.22,cut);
    corner(i,.69,.22,0x005075); corner(i+1,.69,.22,0x004f73); corner(i,0,.22,0x09dcd5);
    corner(i,1,0,edge); corner(i+1,1,0,cut); corner(i,0,-.39,0x073579);
  }
  const gem=new THREE.BufferGeometry();
  gem.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  gem.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  gem.computeVertexNormals();
  const gold=star.clone().scale(.60,.60,.36).translate(0,0,.224);
  const combined=mergeGeometries([gem,gold])!;
  gem.dispose();
  gold.dispose();
  return combined;
}

// Two broken arcs and their beads move together around the crystal.
function orbitGeometry() {
  const arcs:THREE.BufferGeometry[]=[];
  for (let i=0;i<2;i++) {
    const angle=i*PI;
    arcs.push(new THREE.TorusGeometry(.85,.019,4,24,PI*.77).rotateZ(angle));
    arcs.push(new THREE.SphereGeometry(.058,8,5).translate(.85*cos(angle),.85*sin(angle),0));
  }
  const orbit=mergeGeometries(arcs)!;
  arcs.forEach(g=>g.dispose());
  return orbit;
}

// Bake the cuff, padded fingers and reinforced seams into one draw.
function workGlove(star: THREE.BufferGeometry) {
  const parts: THREE.BufferGeometry[] = [];
  const ink = 0x282140, gold = 0xffb12d, orange = 0xeb6627;
  function piece(x: number, y: number, z: number, w: number, h: number, d: number, tint: number, roll = 0) {
    const g = new RoundedBoxGeometry(w, h, d, 1, Math.min(w,h,d) * .45);
    g.deleteAttribute('uv');
    g.rotateZ(roll).translate(x,y,z);
    const value = new THREE.Color(tint);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) value.toArray(colors,i);
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    parts.push(g);
  }
  piece(0,-.09,0,.57,.54,.22,gold);
  piece(0,-.425,0,.52,.23,.22,ink);
  piece(0,-.43,0,.53,.062,.23,0x6ff8ed);
  piece(0,-.345,0,.54,.047,.225,orange);
  piece(0,-.075,.103,.455,.36,.07,ink);
  piece(-.32,-.06,0,.185,.445,.19,gold,.58);
  piece(-.418,.091,0,.186,.165,.195,ink,.58);
  for (const [i, h] of [.45,.51,.46,.36].entries()) {
    const x = (i-1.5)*.14, bend = (.9-i)*.067;
    piece(x,.072+h*.5,0,.134,h,.177,gold,bend);
    piece(x-sin(bend)*h*.44,.06+h,0,.134,.153,.18,ink,bend);
    piece(x,.214,.087,.105,.143,.027,orange,bend);
  }
  parts.push(star.clone().scale(.254,.254,.16).translate(0,-.075,.145));
  const geometry = mergeGeometries(parts)!;
  parts.forEach(p => p.dispose());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .63, emissive: 0xff752c, emissiveIntensity: .13, side: THREE.DoubleSide
  }));
  mesh.name = 'Builder’s glove';
  return mesh;
}

// Billows share a small alpha map. Generate this only when a live Turi
// session first opens, independent of the city weather and event seed.
function softMap(mist: boolean) {
  const n = mist ? 128 : 64;
  const rgba = new Uint8Array(n*n*4).fill(255);
  for (let i = 0; i < n*n; i++) {
    const x = (i%n + .5) * 2/n - 1, y = (Math.floor(i/n) + .5) * 2/n - 1;
    const edge = Math.max(0,1 - x*x - y*y);
    const a = 9*x + 2*sin(6*y), b = 8*y + 2*cos(5*x);
    const drift = .62 + .21*sin(a)*cos(b) + .13*cos(2*a + b) + .04*sin(4*a - b);
    rgba[4*i+3] = 255 * (mist ? edge * drift : edge ** 3);
  }
  const map = new THREE.DataTexture(rgba,n,n);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = map.needsUpdate = true;
  return map;
}

// Ribbon joins the same samples as the sparkle trail, closing gaps on
// long flights. No frame history, render-time integrator or new buffers.
function lightRibbon(group:THREE.Group) {
  const geometry=new THREE.PlaneGeometry(1,1,1,16);
  const positions=geometry.getAttribute('position') as THREE.BufferAttribute;
  positions.setUsage(THREE.DynamicDrawUsage);
  const colors=new Float32Array(positions.count*4).fill(1);
  for (let i=0;i<positions.count;i++) colors[i*4+3]=1-Math.floor(i/2)/16;
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,4));
  const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({
    vertexColors:true, transparent:true, opacity:.84, depthWrite:false,
    side:THREE.DoubleSide, toneMapped:false, forceSinglePass:true
  }));
  mesh.frustumCulled=false;
  mesh.name='Starlight · wake';
  group.add(mesh);
  const edge=new THREE.Vector3(), previous=new THREE.Vector3(), normal=new THREE.Vector3();
  let count=0;
  function reset(view:THREE.Euler, color:number) {
    count=0;
    previous.set(0,0,0);
    mesh.visible=false;
    mesh.material.color.setHex(color);
    normal.set(0,0,1).applyEuler(view);
  }
  function extend(next:THREE.Vector3) {
    edge.subVectors(next,previous).cross(normal).normalize().multiplyScalar(.075);
    if (!count) {
      positions.setXYZ(0,-edge.x,-edge.y,-edge.z);
      positions.setXYZ(1,edge.x,edge.y,edge.z);
    }
    count++;
    edge.multiplyScalar(1-count/16);
    positions.setXYZ(2*count,next.x-edge.x,next.y-edge.y,next.z-edge.z);
    positions.setXYZ(2*count+1,next.x+edge.x,next.y+edge.y,next.z+edge.z);
    previous.copy(next);
    mesh.visible=true;
  }
  function flush() {
    geometry.setDrawRange(0,count*6);
    if (count) positions.needsUpdate=true;
  }
  return {reset,extend,flush};
}

// Two small camera-facing batches for the animated event. The three
// permanent sprint bonuses retain their simpler gold silhouettes.
function liveStar(group: THREE.Group, fog: THREE.Texture) {
  group.name = 'Starlight';
  const ribbon=lightRibbon(group);
  const glint = new THREE.Shape();
  glint.moveTo(0,.65);
  for (const [x,y] of [[.09,.09],[.49,0],[.09,-.09],[0,-.65],[-.09,-.09],[-.49,0],[-.09,.09]]) {
    glint.lineTo(x,y);
  }
  const sparks = new THREE.InstancedMesh(new THREE.ShapeGeometry(glint),
    new THREE.MeshBasicMaterial({ toneMapped:false, side:THREE.DoubleSide }), 24);
  sparks.name = 'Starlight · glints';
  const curls = new THREE.InstancedMesh(new THREE.PlaneGeometry(),
    new THREE.MeshBasicMaterial({ map:fog, transparent:true, depthWrite:false, toneMapped:false }), 16);
  curls.name = 'Starlight · billows';
  for (const batch of [sparks,curls]) {
    batch.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    batch.frustumCulled = false;
    group.add(batch);
  }
  // The rim stays visible while the thicker inner band counts down.
  const segments = 96;
  function rim(width: number, opacity: number) {
    const shape = new THREE.RingGeometry(mistRadius-width,mistRadius,segments,1,PI/2).rotateX(-PI/2);
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({
      transparent:true, depthWrite:false, toneMapped:false, opacity, polygonOffset:true, polygonOffsetFactor:-4
    }));
    group.add(mesh);
    return mesh;
  }
  const circle = rim(.049,.68), timer = rim(.098,.84), pulse=rim(.145,.83);
  timer.name = 'Starlight · time';
  circle.name='Starlight · radius';
  pulse.name='Starlight · pulse';
  const mat = new THREE.Matrix4(), angle = new THREE.Euler(), size = new THREE.Vector3();
  const tint = new THREE.Color(), past = new THREE.Vector3();
  function put(batch: typeof curls | typeof sparks, x: number, y: number, z: number,
    width: number, height: number, spin: number, color: number) {
    angle.z = spin;
    mat.makeRotationFromEuler(angle).scale(size.set(width,height,1)).setPosition(x,y,z);
    batch.setMatrixAt(batch.count,mat);
    batch.setColorAt(batch.count++,tint.setHex(color));
  }
  function flush(batch: typeof curls | typeof sparks) {
    batch.visible = batch.count > 0;
    if (!batch.visible) return;
    batch.instanceMatrix.needsUpdate = true;
    batch.instanceColor!.needsUpdate = true;
  }
  return (s: March, reduced: boolean, fade: number) => {
    const l = s.duel.light, view = s.session!.camera;
    const cloud = l.phase==='cloud', signal = l.phase==='signal', drone = l.source==='drone';
    const age = l.age, time = reduced ? 0 : age;
    const color = drone ? 0x57ffe9 : 0xeaa8ff;
    angle.set(view.pitch,-view.yaw,0,'YXZ');
    ribbon.reset(angle,l.phase==='return' ? 0xffdf71 : color);
    const arrive=l.phase==='arrive';
    const equipped = s.starMist!.glove.taken;
    timer.visible = cloud;
    circle.visible = cloud || arrive;
    pulse.visible = !reduced && (arrive || cloud && age<.68);
    if (circle.visible) {
      circle.position.set(arrive ? l.toX-l.x : 0,(s.stage===2 ? -.04 : .04)-l.y,arrive ? l.toZ-l.z : 0);
      circle.material.color.setHex(equipped ? 0xffd973 : arrive ? color : 0x62fff6);
      circle.material.opacity = arrive ? .89 : .68;
      if (pulse.visible) {
        const t=arrive ? (age*1.55)%1 : age/.68;
        pulse.position.copy(circle.position);
        pulse.scale.setScalar(arrive ? .92-.68*t : .12+.88*(1-(1-t)**2));
        pulse.material.opacity=arrive ? .69*sin(PI*t) : .95*(1-t);
        pulse.material.color.setHex(arrive ? color : 0xe2ffff);
      }
    }
    sparks.count = curls.count = 0;
    if (cloud) {
      timer.position.copy(circle.position);
      timer.material.color.copy(circle.material.color);
      timer.geometry.setDrawRange(0, 6 * Math.ceil(segments*Math.max(0,1-age/mistLifetime)));
      // Opposed streams break into blue rolls and white, rising curls.
      // Stagger each pair so the open centre stays visible over the ring.
      const growth = reduced ? 1 : 1 - Math.exp(-age*5);
      const heading=Math.atan2(l.toX-l.fromX,l.fromZ-l.toZ);
      // Keep the billboards a little behind the inlay in camera space.
      // Otherwise a lengthwise view stacks several translucent layers
      // over the star and washes out the pickup cue on narrow screens.
      const shiftX=.5*sin(view.yaw), shiftZ=-.5*cos(view.yaw);
      curls.material.opacity = (reduced ? .37 : .61)*fade;
      for (let i=0; i<(reduced ? 8 : 16); i++) {
        const side=i%2 ? 1 : -1, seed=Math.floor(i/2);
        const life=(time*.49+seed*.375)%1, swell=sin(PI*life);
        const eddy=life*2*PI+side*time*.72+seed*2.3;
        const a=view.yaw+.43*sin(heading+PI*life)+side*.43*sin(eddy);
        const r=.39+growth*(1.31*life+.21*swell*cos(eddy));
        const high=seed%2;
        const y=-.05+growth*(life*(high ? .96 : -.075)+.16*sin(eddy)*swell);
        const size=(.7+1.38*growth)*(.04+.96*swell);
        put(curls,shiftX+side*r*cos(a),y,shiftZ+side*r*sin(a),size,size*(high ? 1 : .69),
          side*(life*PI+.45*cos(eddy)),high ? 0xdffaff : i%4 ? 0x40bbff : 0x347ddc);
      }
      if (!reduced) for (let i=0;i<18;i++) {
        const arc = i*2.4, wave = (time*.46 + i*.37)%1;
        const burst = Math.max(0,1-time/.72);
        const r = .46 + growth*(.63+.33*sin(i+time)) + .32*burst;
        const scale = (.115*sin(PI*wave)+.2*burst)*fade;
        put(sparks,r*cos(arc),1.55*wave-.58+burst*.54,r*sin(arc),
          scale,scale,.4*sin(time+i),i%3 ? color : 0xfff2bc);
      }
    } else if (signal || (!reduced && l.phase==='arrive' && age<.36)) {
      // A cyan orbit under the drone or a three-point violet crown over
      // the character. Their last light remains at the point of departure.
      const span = signal ? 1 : 1-age/.36;
      const x = signal ? 0 : l.fromX-l.x, y = signal ? 0 : l.fromY-l.y, z = signal ? 0 : l.fromZ-l.z;
      const n = drone ? 8 : 3;
      for (let i=0;i<n;i++) {
        const a = 2*PI*i/n + time*3;
        const w = span*(drone ? .18 : .26);
        if (drone) put(sparks,x+.67*cos(a),y,z+.67*sin(a),w,w,0,color);
        else put(sparks,x+.36*(i-1)*cos(view.yaw),y+.58-.17*Math.abs(i-1),
          z+.36*(i-1)*sin(view.yaw),w,w,.3*(1-i),color);
      }
    }
    if (!reduced && (l.phase==='arrive' || l.phase==='return')) {
      // No history buffer or frame interpolation; every glint is a sample
      // of this particular star, including after a restart or camera cut.
      curls.material.opacity = .45;
      for (let i=0;i<16;i++) {
        const back = (i+1)*(l.phase==='return' ? .019 : .033);
        if (back>age) break;
        sampleLight(l,age-back,past);
        past.sub(group.position);
        ribbon.extend(past);
        const w = 1-i/16;
        const tint = l.phase==='return' ? 0xffdc72 : color;
        if (i%2===0) put(curls,past.x,past.y,past.z,w*.59,w*.59,i,tint);
        put(sparks,past.x+.07*sin(i*3),past.y+.08*cos(i*2),past.z,
          w*.18,w*.19,time+i,tint);
      }
    }
    ribbon.flush();
    flush(curls);
    flush(sparks);
  };
}

function build(root: THREE.Group, count: number) {
  const star = starGeometry(), fog = softMap(true), glow = softMap(false);
  const light = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, side: THREE.DoubleSide });
  function haze(map: THREE.Texture, color: number) {
    return new THREE.Sprite(new THREE.SpriteMaterial({
      map, color, depthWrite: false, transparent: true, toneMapped: false,
      blending: map === glow ? THREE.AdditiveBlending : THREE.NormalBlending
    }));
  }
  const pickup = new THREE.Group(), glove = workGlove(star);
  const aura = haze(glow, 0xffb539);
  aura.scale.setScalar(2.55);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.82,.91,48).rotateX(-PI/2),
    new THREE.MeshBasicMaterial({ color: 0xffc637, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3 }));
  ring.position.y = .06;
  pickup.add(glove,aura,ring);
  root.add(pickup);
  const stars = Array.from({ length: count }, (_, i) => {
    const group = new THREE.Group();
    const live=i===count-1;
    const jewel = new THREE.Mesh(live ? crystalGeometry(star) : star,light);
    if (live) jewel.name='Starlight · crystal';
    const violet = haze(fog,live ? 0x3d9ed8 : 0x8121ed), lilac = haze(fog,live ? 0xd6f8ff : 0xca8eff), halo = haze(glow,0xffc350);
    group.add(violet,lilac,halo,jewel);
    root.add(group);
    return {group, jewel, violet, lilac, halo};
  });
  const orbit=new THREE.Mesh(orbitGeometry(),new THREE.MeshBasicMaterial({color:0xffe697,toneMapped:false}));
  orbit.name='Starlight · orbit';
  stars[count-1].jewel.add(orbit);
  return {pickup, glove, aura, ring, orbit, stars, updateLive:liveStar(stars[count-1].group, fog)};
}

// All meshes, sprites and maps remain on the street's disposal tree.
export function createStarMist(scene: THREE.Group) {
  const root = new THREE.Group();
  root.name = 'Star mist';
  scene.add(root);
  let pool: ReturnType<typeof build> | undefined;
  return (s: March, reduced: boolean, hidden: boolean) => {
    const mist = s.starMist, view = s.session?.camera;
    root.visible = !!mist && !!view && !hidden && !s.tour?.walking;
    if (!root.visible || !mist || !view) return;
    pool ??= build(root, mist.stars.length + 1);
    const {glove, pickup, ring, orbit, aura, stars} = pool;
    const t = reduced ? 0 : s.elapsed;
    const pitch = Math.min(0,view.pitch * .8);
    pickup.visible = !mist.glove.taken;
    if (pickup.visible) {
      pickup.position.set(mist.glove.x,0,mist.glove.z);
      glove.position.y = aura.position.y = 1.12 + .08*sin(t*2.3);
      glove.rotation.set(pitch,.31*sin(t*1.7) - view.yaw,-.18,'YXZ');
      ring.scale.setScalar(1 + .05*sin(t*2.3));
    }
    const token = stars[mist.stars.length], light = s.duel.light;
    token.group.visible = light.phase !== 'idle';
    if (token.group.visible) {
      const cloud = light.phase === 'cloud', held = light.phase === 'held', signal = light.phase === 'signal';
      const fade = cloud ? Math.min(1,Math.max(0,mistLifetime-light.age)*2.4) : 1;
      const charge = signal && !reduced ? .44+.56*Math.min(1,light.age/signalDuration) : 1;
      token.group.position.set(light.x,light.y,light.z);
      // Follow upward looks too, so the inlay stays visible under the drone.
      token.jewel.rotation.set(.8*view.pitch+.13*sin(t*2.7),-view.yaw+.44*sin(t*2),.14*sin(t*3),'YXZ');
      token.jewel.scale.setScalar(held ? .23 : (cloud ? .78 : .61)*charge);
      orbit.rotation.set(.52+.22*sin(t*1.8),.26*cos(t*1.2),t*1.7);
      orbit.visible=!held;
      token.jewel.position.y = token.halo.position.y = cloud ? .15+.064*sin(t*2.8) : 0;
      token.halo.material.color.setHex(signal && light.source==='fnsh' ? 0xd87bff : 0x45ffee);
      token.halo.material.opacity = reduced ? .48 : cloud ? .71+.12*sin(t*3.6) : .84;
      token.halo.scale.setScalar(cloud ? 2.9 : held ? .95 : 2.45*charge);
      token.violet.visible = token.lilac.visible = cloud;
      token.violet.scale.set(4.5,1.25,1);
      token.violet.position.y = -.13;
      token.violet.material.opacity = .5*fade;
      token.lilac.scale.set(3.4,1.67,1);
      token.lilac.position.set(.4*cos(t)+.44*sin(view.yaw),.25,-.44*cos(view.yaw));
      token.lilac.material.opacity = .32*fade;
      pool.updateLive(s,reduced,fade);
    }
    for (let i = 0; i < mist.stars.length; i++) {
      const {group,jewel,violet,lilac,halo} = stars[i];
      const p = mist.stars[i];
      const fade = p.cleared < 0 ? 0 : Math.min(1,(s.elapsed - p.cleared) / starFade);
      group.visible = fade < 1;
      if (!group.visible) continue;
      const beat = sin(2.15*t+p.phase);
      const spread = reduced ? 0 : fade;
      group.position.set(p.x,0,p.z);
      jewel.visible = p.cleared < 0;
      jewel.position.y = halo.position.y = 1.63 + .12*beat;
      jewel.rotation.set(pitch,.22*sin(t+p.phase) - view.yaw,.14*beat,'YXZ');
      halo.scale.setScalar(2.6 + 4*spread);
      halo.material.opacity = (mist.glove.taken ? .92 : .37) * (1-fade);
      violet.position.y = .85 + .16*beat;
      violet.scale.set(4.6+spread*3,2.4,1);
      violet.material.opacity = .86 * (1-fade);
      lilac.position.set(.4*cos(t+p.phase),1.34-.19*beat,.2);
      lilac.scale.set(3.2+spread*4,2.7,1);
      lilac.material.rotation = .32*beat;
      lilac.material.opacity = .64 * (1-fade);
    }
  };
}
