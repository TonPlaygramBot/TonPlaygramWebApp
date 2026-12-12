import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { begin } from './campaign.mjs';
import { starFade } from './starMist.mjs';

type March = ReturnType<typeof begin>;
const { sin, cos, PI } = Math;

// Original faceted star. Each ray has a sunlit plane and an amber plane.
// The same shape is stitched into the back of the work glove.
function starGeometry() {
  const points: number[] = [], colors: number[] = [];
  const tint = new THREE.Color();
  for (let i = 0; i < 10; i++) {
    const a = i * PI / 5, b = (i + 1) * PI / 5;
    const r = i % 2 ? .285 : .605, q = i % 2 ? .605 : .285;
    for (const side of [-1, 1]) {
      points.push(0, 0, side * .18, r * sin(a), r * cos(a), 0, q * sin(b), q * cos(b), 0);
      for (const color of i % 2 ? [0xfffdbc, 0xffb51b, 0xff8e13] : [0xffffff, 0xffeb75, 0xffdf58]) {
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
  return {
    pickup, glove, aura, ring,
    stars: Array.from({ length: count }, () => {
      const group = new THREE.Group();
      const jewel = new THREE.Mesh(star,light);
      const violet = haze(fog,0x8121ed), lilac = haze(fog,0xca8eff), halo = haze(glow,0xffc350);
      group.add(violet,lilac,halo,jewel);
      root.add(group);
      return {group, jewel, violet, lilac, halo};
    })
  };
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
    const {glove, pickup, ring, aura, stars} = pool;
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
      const cloud = light.phase === 'cloud';
      token.group.position.set(light.x,light.y,light.z);
      token.jewel.rotation.set(pitch,-view.yaw,.17*sin(t*3),'YXZ');
      token.jewel.scale.setScalar(light.phase === 'held' ? .26 : .56);
      token.halo.material.color.setHex(0x45ffee);
      token.halo.scale.setScalar(cloud ? 2.5 : .95);
      token.violet.visible = token.lilac.visible = cloud;
      token.violet.scale.set(4.4,1.9,1);
      token.violet.material.opacity = .72;
      token.lilac.scale.set(3,1.4,1);
      token.lilac.position.set(.4*cos(t),.32,.2);
      token.lilac.material.opacity = .55;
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
