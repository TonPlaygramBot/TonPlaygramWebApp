import * as THREE from 'three';
import { artDuration, paintTime, releaseTime, type ArtAction } from './artActions.mjs';

type Print = 'stone' | 'flame';
type Prop = Exclude<ArtAction['kind'], 'fireworks'>;
const palette: Record<Prop, string> = {
  egg: '#fff6d9', tomato: '#fa342e', stone: '#63dcff', flame: '#ff772a'
};

function produce(egg: boolean) {
  const body = new THREE.SphereGeometry(1, 20, 14);
  const positions = body.getAttribute('position');
  for (let i = 0; i < positions.count; ++i) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    const r = egg ? .104 * (1 - .18 * y) : .146 * (1 + .05 * Math.cos(5 * Math.atan2(z, x)));
    positions.setXYZ(i, x * r, egg ? .155 * y : .13 * y * (1 - .22 * y ** 4), z * r);
  }
  body.computeVertexNormals();
  const fruit = new THREE.Mesh(body, new THREE.MeshStandardMaterial({
    color: egg ? palette.egg : palette.tomato, roughness: egg ? .6 : .29
  }));
  if (!egg) {
    const leaf = new THREE.ConeGeometry(.026, .135, 5);
    const green = new THREE.MeshStandardMaterial({ color: 0x53ac43 });
    for (let i = 0; i < 5; i++) {
      const sprig = new THREE.Mesh(leaf, green);
      sprig.rotation.set(1.8, i * Math.PI * 2 / 5, 0, 'YXZ');
      sprig.position.y = .118;
      sprig.translateY(.05);
      fruit.add(sprig);
    }
  }
  return fruit;
}

function artwork(kind: Prop, card = false) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const c = canvas.getContext('2d')!;
  const color = palette[kind];
  const circle = (x: number, y: number, r: number) => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    c.fill();
  };
  if (kind === 'stone' || kind === 'flame') {
    if (card) {
      c.fillStyle = '#fff8e2';
      c.fillRect(18, 0, 220, 256);
      c.fillStyle = '#232139';
      c.fillRect(30, 12, 196, 232);
    }
    c.strokeStyle = c.fillStyle = color;
    if (!card) {
      c.lineWidth = 7;
      c.setLineDash([14, 7]);
      c.beginPath();
      c.arc(128, 128, 109, 0, 2 * Math.PI);
      c.stroke();
    }
    const path = kind === 'stone'
      ? 'M46 138L81 80 150 55 208 135 171 191 90 197Z'
      : 'M65 125Q97 145 100 101Q117 77 109 37Q174 68 162 122L189 95Q230 178 140 213Q46 220 65 125Z';
    c.fill(new Path2D(path));
    c.fillStyle = kind === 'stone' ? '#3058ad' : '#ffe472';
    c.fill(new Path2D(kind === 'stone'
      ? 'M46 138L139 111 208 135 171 191 90 197Z M139 111L150 55 208 135Z'
      : 'M94 170Q136 161 128 110Q188 165 130 203Q99 200 94 170Z'));
  } else {
    c.fillStyle = color;
    circle(128, 128, 63);
    for (let i = 0; i < 17; ++i) {
      const a = i * 2.4, r = 54 + i % 4 * 6;
      circle(128 + r * Math.cos(a), 128 + r * Math.sin(a), 9 + (17 * i % 24));
      circle(128 + 112 * Math.cos(a), 128 + 112 * Math.sin(a), 2 + i % 6);
    }
    if (kind === 'egg') {
      c.fillStyle = '#f69b09';
      circle(120, 130, 37);
      c.fillStyle = '#ffcb29';
      circle(117, 124, 32);
      c.fillStyle = '#fffad8';
      circle(103, 112, 8);
    } else {
      c.fillStyle = '#92132b';
      circle(137, 136, 38);
      c.fillStyle = '#ffcc7f';
      for (let i = 0; i < 10; i++) circle(128 + Math.cos(i * 2.4) * 53, 128 + Math.sin(i * 2.4) * 37, 4);
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function print(kind: Print) {
  return new THREE.Mesh(new THREE.PlaneGeometry(.35, .43), new THREE.MeshBasicMaterial({
    map: artwork(kind, true), side: THREE.DoubleSide, alphaTest: .4, toneMapped: false
  }));
}

// The scene owns these meshes, materials and textures for all five chapters.
// All positions below are relative to the campaign, including the sampled palm.
export function createStreetArt() {
  const group = new THREE.Group();
  const props = { egg: produce(true), tomato: produce(false), stone: print('stone'), flame: print('flame') };
  const stamps = new Map<Prop, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
  const pavement = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const kind of Object.keys(props) as Prop[]) {
    const stamp = new THREE.Mesh(pavement, new THREE.MeshBasicMaterial({
      map: artwork(kind), transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3
    }));
    stamps.set(kind, stamp);
    group.add(props[kind], stamp);
  }
  const flecks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), 28);
  flecks.frustumCulled = false;
  const streak = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .68, depthWrite: false, toneMapped: false }), 9);
  streak.frustumCulled = false;
  group.add(flecks, streak);
  const dot = new THREE.Object3D();
  const from = new THREE.Vector3(), end = new THREE.Vector3();
  let previous: ArtAction | null = null;
  let released = false;

  function arc(out: THREE.Vector3, t: number) {
    out.lerpVectors(from, end, t);
    out.y += 5.8 * t * (1 - t);
  }

  function update(action: ArtAction | null, palm: THREE.Vector3) {
    group.visible = !!action && action.kind !== 'fireworks';
    if (!action || action.kind === 'fireworks') {
      previous = null;
      return;
    }
    const { age, kind } = action;
    const prop = props[kind], stamp = stamps.get(kind)!;
    if (action !== previous) {
      previous = action;
      released = false;
      for (const child of group.children) child.visible = false;
      flecks.material.color.set(palette[kind]);
      streak.material.color.set(palette[kind]);
    }
    if (!released) {
      from.copy(palm);
      end.set(from.x + .39, .095, from.z - 3.8);
      released = age >= releaseTime;
    }
    const t = THREE.MathUtils.clamp((age - releaseTime) / (paintTime - releaseTime), 0, 1);
    prop.visible = t < 1;
    prop.scale.setScalar(THREE.MathUtils.smoothstep(age, 0, .12) * (1 + .5 * Math.sin(Math.PI * t)));
    prop.rotation.set(.19 + t * 5, -.3 + t * 4, -.23 + t * 3);
    arc(prop.position, t);
    streak.visible = t > 0 && t < 1;
    if (streak.visible) {
      for (let i = 0; i < streak.count; i++) {
        const delay = (i + 1) * .021;
        arc(dot.position, Math.max(0, t - delay));
        dot.scale.setScalar(t < delay ? 0 : .065 * (1 - i / streak.count));
        dot.updateMatrix();
        streak.setMatrixAt(i, dot.matrix);
      }
      streak.instanceMatrix.needsUpdate = true;
    }
    stamp.visible = flecks.visible = t === 1;
    if (!stamp.visible) return;
    const life = (age - paintTime) / (artDuration(kind) - paintTime);
    stamp.position.copy(end);
    stamp.scale.setScalar(2.1 * (1 - (1 - Math.min(1, life * 4)) ** 3) + .19 * Math.sin(Math.PI * life));
    stamp.material.opacity = 1 - THREE.MathUtils.smoothstep(life, .6, 1);
    flecks.material.opacity = 1 - THREE.MathUtils.smoothstep(life, .24, .78);
    for (let i = 0; i < flecks.count; i++) {
      const u = Math.min(1, life * (1.25 + (i % 7) * .14));
      const a = i * 2.4, r = (1 - (1 - u) ** 2) * (.72 + i % 5 * .19);
      dot.position.set(end.x + r * Math.cos(a), end.y + u * (1 - u) * (1.3 + i % 4), end.z + r * Math.sin(a));
      dot.scale.setScalar(.07 * (1 - u));
      dot.scale.y *= 1.6;
      dot.rotation.set(a, 6 * u, 4 * u);
      dot.updateMatrix();
      flecks.setMatrixAt(i, dot.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
  }
  group.visible = false;
  return { group, update };
}
