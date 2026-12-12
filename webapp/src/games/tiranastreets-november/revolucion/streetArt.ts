import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { artDuration, paintTime, releaseTime, sculptureScale, type ArtAction } from './artActions.mjs';
import { createExhibits, exhibitionMark, illustrateCard, type StreetPrint } from './streetPrints';
import { flourBag, flourDust, flourStencil } from './flourArt';
import { createFlameFestival } from './flameFestival';

type Prop = Exclude<ArtAction['kind'], 'fireworks'>;
const palette: Record<Prop, string> = {
  egg: '#fff6d9', tomato: '#fa342e', stone: '#63dcff', flame: '#ff772a', flour: '#fffef5'
};

const assetRoot = '/assets/tirana-streets/revolucion/';

// Kenney geometry with a scanned fruit normal and roughness layer. The two
// kinds use different scales for the pores and very different highlights.
async function dressProps(egg: THREE.Group, tomato: THREE.Group, paper: THREE.MeshStandardMaterial[]) {
  const loader = new THREE.TextureLoader();
  const texture = (name: string) => loader.loadAsync(assetRoot + name).catch(() => null);
  const [produce, normal, roughness, fibers] = await Promise.all([
    new GLTFLoader().loadAsync(assetRoot + 'produce.glb').catch(() => null),
    texture('fruit-normal.jpg'), texture('fruit-rough.jpg'), texture('paper-height.jpg')
  ]);
  const shell = new THREE.MeshStandardMaterial({ color: 0xf1d6b0, roughness: .74, normalMap: normal,
    normalScale: new THREE.Vector2(.25, .25) });
  const skin = new THREE.MeshStandardMaterial({ color: 0xda240c, roughness: .68, roughnessMap: roughness,
    normalMap: normal, normalScale: new THREE.Vector2(.6, .6) });
  const green = new THREE.MeshStandardMaterial({ color: 0x47602a, roughness: .9, side: THREE.DoubleSide });
  if (produce) {
    produce.scene.traverse(node => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const mat of [node.material].flat()) mat.dispose();
      const parent = node.name === 'Egg' ? egg : tomato;
      const material = node.name === 'Egg' ? shell : node.name === 'Calyx' ? green : skin;
      parent.add(new THREE.Mesh(node.geometry, material));
    });
  } else {
    // Keep the rest of the city playable if a prop download fails.
    const oval = new THREE.Mesh(new THREE.SphereGeometry(.033), shell);
    oval.scale.y = 1.4;
    egg.add(oval);
    tomato.add(new THREE.Mesh(new THREE.SphereGeometry(.058), skin));
    green.dispose();
  }
  for (const mat of paper) {
    mat.bumpMap = fibers;
    mat.bumpScale = .0012;
    mat.needsUpdate = true;
  }
}

function artwork(kind: Prop) {
  if (kind === 'flour') return flourStencil();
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
    c.fillStyle = '#fff8e2';
    c.fillRect(18, 0, 220, 256);
    c.fillStyle = '#232139';
    c.fillRect(30, 12, 196, 232);
    c.strokeStyle = c.fillStyle = color;
    const path = kind === 'stone'
      ? 'M46 138L81 80 150 55 208 135 171 191 90 197Z'
      : 'M65 125Q97 145 100 101Q117 77 109 37Q174 68 162 122L189 95Q230 178 140 213Q46 220 65 125Z';
    c.fill(new Path2D(path));
    c.fillStyle = kind === 'stone' ? '#3058ad' : '#ffe472';
    c.fill(new Path2D(kind === 'stone'
      ? 'M46 138L139 111 208 135 171 191 90 197Z M139 111L150 55 208 135Z'
      : 'M94 170Q136 161 128 110Q188 165 130 203Q99 200 94 170Z'));
  } else {
    // A thin translucent edge lets the underlying paving show through.
    const egg = kind === 'egg';
    const pool = c.createRadialGradient(118, 113, 15, 128, 128, 97);
    pool.addColorStop(0, egg ? '#ffe5b7db' : '#b7210efe');
    pool.addColorStop(.7, egg ? '#fff9deac' : '#dc3317e7');
    pool.addColorStop(1, egg ? '#ddd1ae4a' : '#fa5a2878');
    c.fillStyle = pool;
    c.beginPath();
    for (let i = 0; i < 128; ++i) {
      const a = Math.PI * i / 64;
      const r = 62 + 8 * Math.sin(5*a) + 6 * Math.cos(11*a) + 31 * Math.pow(Math.sin(9*a+.5), 16);
      c.lineTo(128 + r*Math.cos(a), 128 + r*Math.sin(a));
    }
    c.closePath();
    c.fill();
    c.strokeStyle = egg ? '#ffffffaa' : '#fe80569c';
    c.lineWidth = 1.5;
    c.stroke();
    for (let i = 0; i < 41; ++i) {
      const a = i * 2.4, r = 72 + (i * 17) % 47;
      c.fillStyle = egg ? '#fff9db94' : '#db240cca';
      circle(128 + r * Math.cos(a), 128 + r * Math.sin(a), 1.2 + i % 5);
    }
    if (egg) {
      const yolk = c.createRadialGradient(109, 115, 2, 119, 128, 36);
      yolk.addColorStop(0, '#fff5aa');
      yolk.addColorStop(.27, '#ffcc2a');
      yolk.addColorStop(1, '#db6904');
      c.fillStyle = yolk;
      circle(119, 128, 36);
      c.fillStyle = '#ffffffdb';
      circle(107, 113, 4);
    } else {
      for (let i = 0; i < 38; i++) {
        const a = i * 2.4, r = 10 + i * 1.28;
        c.fillStyle = i % 3 === 0 ? '#efb052' : '#f34e238c';
        c.beginPath();
        c.ellipse(128 + Math.cos(a)*r, 128 + Math.sin(a)*r, 4, 2, a, 0, Math.PI * 2);
        c.fill();
      }
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function print(kind: StreetPrint) {
  const shape = new THREE.PlaneGeometry(.24, .29, 10, 6);
  const pos = shape.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    pos.setZ(i, 1.2*x*x + .45*x*y + .0015*Math.sin(50*y));
  }
  shape.computeVertexNormals();
  return new THREE.Mesh(shape, new THREE.MeshStandardMaterial({
    map: artwork(kind), side: THREE.DoubleSide, alphaTest: .4, roughness: .91
  }));
}

// The scene owns these meshes, materials and textures across missions.
// All positions below are relative to the campaign, including the sampled palm.
export function createStreetArt() {
  const group = new THREE.Group();
  const props = {
    egg: new THREE.Group(), tomato: new THREE.Group(), stone: print('stone'), flame: print('flame'), flour: flourBag()
  };
  const dust = flourDust();
  const exhibits = createExhibits();
  const festival = createFlameFestival();
  group.add(exhibits.mount, dust.cloud, festival.group);
  const ready = Promise.all([
    dressProps(props.egg, props.tomato, [props.stone.material, props.flame.material, props.flour.material]),
    illustrateCard('stone', props.stone.material.map as THREE.CanvasTexture),
    illustrateCard('flame', props.flame.material.map as THREE.CanvasTexture),
    exhibits.ready
  ]);
  const stamps = new Map<Prop, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>>();
  const pavement = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  for (const kind of Object.keys(props) as Prop[]) {
    const stamp = new THREE.Mesh(pavement, new THREE.MeshBasicMaterial({
      map: kind === 'stone' || kind === 'flame' ? exhibitionMark(kind) : artwork(kind),
      transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -3
    }));
    stamps.set(kind, stamp);
    group.add(props[kind], stamp);
  }
  const flecks = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: .23 }), 42);
  flecks.frustumCulled = false;
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI/2),
    new THREE.MeshBasicMaterial({ color: 0x160f0a, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -3 }));
  group.add(flecks, shadow);
  const dot = new THREE.Object3D();
  const from = new THREE.Vector3(), end = new THREE.Vector3();
  let previous: ArtAction | null = null;
  let released = false;
  let streetLevel = false;

  function arc(out: THREE.Vector3, t: number) {
    out.lerpVectors(from, end, t);
    out.y += (streetLevel ? 1.9 : 4.9) * t * (1 - t);
  }

  function update(action: ArtAction | null, palm: THREE.Vector3, reduced: boolean,
    printAt: { x: number; z: number } | undefined, firstPerson: boolean, surface: 'plastic'|'metal') {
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
      const shade = new THREE.Color();
      for (let i = 0; i < flecks.count; i++) {
        const tint = kind === 'flour' ? 0xffffff : kind === 'egg' ? (i % 3 ? 0xfff8ec : 0xffb620) : kind === 'tomato'
          ? (i % 4 ? 0xcc2b10 : 0xff9c49) : (i % 3 ? 0xffffff : 0xffd089);
        flecks.setColorAt(i, shade.setHex(tint));
      }
      flecks.instanceColor!.needsUpdate = true;
    }
    if (!released) {
      streetLevel = firstPerson;
      from.copy(palm);
      // The optional mission tile is sampled once at release, never followed.
      end.set(printAt?.x ?? from.x + .39, .095, printAt?.z ?? from.z - 3.8);
      released = age >= releaseTime;
    }
    const t = THREE.MathUtils.clamp((age - releaseTime) / (paintTime - releaseTime), 0, 1);
    prop.visible = t < 1;
    const paper = kind === 'stone' || kind === 'flame';
    prop.scale.setScalar(THREE.MathUtils.smoothstep(age, 0, .1) * (streetLevel && paper ? .76 : 1));
    prop.rotation.set(.19 + t * 5, -.3 + t * 4, -.23 + t * 3);
    arc(prop.position, t);
    shadow.visible = prop.visible && t > 0;
    shadow.position.set(prop.position.x, end.y - .01, prop.position.z);
    shadow.material.opacity = .34 / (1 + prop.position.y * 2);
    const flour = kind === 'flour';
    shadow.scale.setScalar((paper || flour ? .13 : .057) + prop.position.y * .049);
    if (flour) {
      prop.rotation.set(-.36 + (reduced ? 0 : t ** 3 * 2.2), .22, -.24 + .6 * t);
    } else if (paper) {
      if (streetLevel) prop.position.y += .045 * (1 - t);
      // The illustrated paper flexes along its long edge and slows as it
      // flattens onto the tile. Its curl settles before the sculpture opens.
      const flutter = reduced ? 0 : Math.sin(Math.PI*t);
      const swing = Math.sin(2 * Math.PI * t);
      prop.position.x += .24 * swing * flutter;
      prop.rotation.set(-Math.PI/2 * t + .34*swing*flutter,
        .43 * Math.sin(Math.PI * 3 * t) * flutter, .62 * Math.sin(t * 8) * flutter);
      if (kind === 'flame' && prop.visible) {
        const card = props.flame.geometry;
        const pos = card.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i);
          pos.setZ(i, (1-t) * (1.2*x*x + .45*x*y) +
            flutter * (.023*Math.sin(21*y-12*t) + .009*Math.sin(33*x+13*t)));
        }
        pos.needsUpdate = true;
        card.computeVertexNormals();
      }
    }
    stamp.visible = flecks.visible = t === 1;
    if (!stamp.visible) return;
    const life = (age - paintTime) / (artDuration(kind) - paintTime);
    stamp.position.copy(end);
    const span = flour ? 1.84 : paper ? 1.33 : .91;
    stamp.scale.setScalar(span * (1 - (1 - Math.min(1, life * (paper ? 13 : 7))) ** 3));
    stamp.material.opacity = 1 - THREE.MathUtils.smoothstep(life, paper ? .8 : .6, 1);
    if (paper) exhibits.reveal(kind, end, sculptureScale(age), surface);
    if (kind === 'flame') festival.update(end,age - paintTime,reduced);
    if (flour) dust.update(end, reduced ? 1 : life);
    const particleAge = paper ? (age - paintTime) / .73 : life;
    flecks.visible = !reduced && particleAge < .78;
    if (!flecks.visible) return;
    flecks.material.opacity = 1 - THREE.MathUtils.smoothstep(particleAge, .24, .78);
    for (let i = 0; i < flecks.count; i++) {
      const u = Math.min(1, particleAge * (1.25 + (i % 7) * .14));
      const a = i * 2.4, r = (1 - (1 - u) ** 2) * (.14 + i % 8 * .062);
      dot.position.set(end.x + r * Math.cos(a), end.y + u * (1 - u) * (.34 + (i % 6) * .24), end.z + r * Math.sin(a));
      dot.scale.setScalar((.009 + .004 * (i % 5)) * (1 - .55 * u));
      dot.scale.y *= paper ? .14 : 1.7 - u;
      if (kind === 'egg' && i % 3) dot.scale.x *= .23;
      dot.rotation.set(a, 6 * u, 4 * u);
      dot.updateMatrix();
      flecks.setMatrixAt(i, dot.matrix);
    }
    flecks.instanceMatrix.needsUpdate = true;
  }
  group.visible = false;
  return { group, update, ready, collectible: exhibits.collectible, displayPosition: end };
}
