import * as THREE from 'three';
import { createCity } from './city';
import { createPerson, createVan, createDrone } from './cast';
import { begin, effects, goal, radius, distance } from './campaign.mjs';

type March = ReturnType<typeof begin>;
const gold = 0xffd351;
const mint = 0x51f3c6;

function disc(parent: THREE.Object3D, color: number, opacity: number, inner = 0) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, 1, 56).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false })
  );
  mesh.position.y = .055;
  parent.add(mesh);
  return mesh;
}

function sky() {
  const canvas = document.createElement('canvas');
  canvas.width = 2;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 512);
  gradient.addColorStop(0, '#373665');
  gradient.addColorStop(.27, '#855d98');
  gradient.addColorStop(.45, '#ffbf8d');
  gradient.addColorStop(.51, '#c49db0');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 2, 512);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.SphereGeometry(155, 32, 24),
    new THREE.MeshBasicMaterial({ map, side: THREE.BackSide, fog: false, depthWrite: false }));
}

// Silk-screen style collectible street prints, with a high-contrast silhouette at distance.
function poster(index: number) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff4d4';
  ctx.fillRect(9, 0, 110, 128);
  ctx.fillStyle = ['#46578a', '#8b3690', '#ee852f', '#e6645b', '#16a291', '#db3347'][index];
  ctx.fillRect(16, 7, 96, 114);
  ctx.fillStyle = '#fff4d4';
  ctx.fill(new Path2D([
    'M25 74L45 40 76 30 97 75 80 96 46 94Z',
    'M64 15L71 48 99 29 81 57 106 64 79 72 93 99 70 80 64 113 57 80 32 99 47 70 23 64 46 55 32 28 58 48Z',
    'M64 21C35 26 11 102 64 103C117 102 93 26 64 21Z',
    'M65 42Q35 30 30 60Q23 104 65 101Q108 104 98 59Q93 33 72 43L86 24 66 33 49 21Z',
    'M38 20L64 55 89 20 99 31 72 70 72 106 56 106 56 70 28 31Z',
    'M44 51Q49 61 53 59Q68 42 57 15Q87 27 84 61L95 48Q116 97 66 105Q13 99 44 51Z'
  ][index]));
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthWrite: false }));
  sprite.scale.setScalar(.95);
  return sprite;
}

function createEffect(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const edge = disc(group, 0xffffff, 1, .96);
  const area = disc(group, 0xffffff, .35);
  const bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: .25, depthWrite: false }), 25);
  bubbles.frustumCulled = false;
  group.add(bubbles);
  const particle = new THREE.Object3D();
  return (h: March['hazards'][number], time: number) => {
    group.visible = !!h;
    if (!h) return;
    const effect = effects[h.type];
    const wave = h.type === 'water';
    const warning = h.age < 0;
    const color = warning ? 0xff5447 : effect.color;
    group.position.set(h.x, .03, h.z);
    edge.material.color.setHex(color);
    area.material.color.setHex(color);
    edge.scale.set(effect.width, 1, effect.depth);
    area.scale.copy(edge.scale);
    area.material.opacity = warning ? .21 + .11 * Math.sin(time * 9) : .32;
    bubbles.visible = !warning;
    if (warning) return;
    bubbles.material.color.setHex(color);
    for (let i = 0; i < bubbles.count; i++) {
      const r = Math.sqrt(i / bubbles.count), a = i * 2.4 + time * .32;
      const y = Math.sin(i * 3.7 + time * 2);
      particle.position.set(r * Math.cos(a) * effect.width, .48 + y * .43, r * Math.sin(a) * effect.depth);
      particle.scale.setScalar(.8 + y * .32);
      if (wave) particle.scale.z *= .43;
      particle.updateMatrix();
      bubbles.setMatrixAt(i, particle.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  };
}

export function createStreet(canvas: HTMLCanvasElement, march: March) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(52, 1, .15, 190);
  scene.fog = new THREE.Fog(0xc49db0, 30, 130);
  const sunset = sky();
  scene.add(sunset, new THREE.HemisphereLight(0xfff1ed, 0xae8494, 1.85));
  const sun = new THREE.DirectionalLight(0xffdfb5, 2.2);
  sun.position.set(-35, 36, -18);
  scene.add(sun, createCity(march.stage));

  const people: ReturnType<typeof createPerson>[] = [];
  function actor(role: Parameters<typeof createPerson>[0], seed: number, x: number, z: number) {
    const person = createPerson(role, seed);
    person.group.position.set(x, 0, z);
    scene.add(person.group);
    people.push(person);
    return person;
  }
  const turi = actor('turi', 0, 0, 0);
  const partner = actor(march.stage === 1 ? 'reporter' : 'marcher', 4, 0, 0);
  const friendRing = disc(partner.group, 0x66dfff, .96, .83);
  friendRing.scale.setScalar(.76);

  // Flags extend to the right. Keep them on the outer edge of the front row.
  const marchers = Array.from({ length: 16 }, (_, i) => actor('marcher', i + 5, 0, 0));
  const bystanders = march.chapter.stops.map(({ x, z, kind }, i) => {
    if (kind === 'rescue') return [actor('marcher', 4, x, z)];
    return [-1, 0, 1].map((offset, j) => {
      const tv = kind === 'broadcast' && j === 1;
      const person = actor(tv ? 'reporter' : 'marcher', 18 + i * 5 + j, x + offset * 1.7, z - 2.3 - j % 2);
      if (tv) person.group.rotation.y = Math.PI;
      return person;
    });
  });
  const patrols: typeof people = [];
  const flashers: THREE.MeshBasicMaterial[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const officer = actor('officer', i, side * 9.7, -10 - i * 9);
      patrols.push(officer);
    }
    const van = createVan();
    van.position.set(side * 7, 0, -76);
    van.rotation.y = Math.PI + side * .25;
    scene.add(van);
    disc(van, 0x100e2c, .36).scale.set(1.7, 1, 3.1);
    for (const x of [-.44, .44]) {
      const lamp = new THREE.MeshBasicMaterial({ color: x < 0 ? 0x5acbff : 0xff3851, transparent: true });
      flashers.push(lamp);
      const light = new THREE.Mesh(new THREE.BoxGeometry(.86,.24,.3), lamp);
      light.position.set(x, 2.87, -1.53);
      van.add(light);
    }
    for (let i = 0; i < 5; i++) {
      const officer = actor('officer', i, side * (.8 + i * 1.07), -76);
      officer.group.rotation.y = Math.PI;
    }
  }
  const shadows = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x180f29, transparent: true, opacity: .33, depthWrite: false }), people.length);
  shadows.frustumCulled = false;
  scene.add(shadows);
  const matrix = new THREE.Matrix4();

  const drone = createDrone();
  scene.add(drone);
  const hazards = Array.from({ length: 4 }, () => createEffect(scene));
  const destination = new THREE.Group();
  scene.add(destination);
  const ring = disc(destination, gold, 1, .937);
  const zone = disc(destination, gold, .25);
  ring.scale.setScalar(radius);
  zone.scale.setScalar(radius);
  const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(.61), new THREE.MeshBasicMaterial({ color: gold }));
  destination.add(beacon);
  const guide = new THREE.Mesh(new THREE.ConeGeometry(.35, .85, 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: gold }));
  scene.add(guide);
  const halo = disc(turi.group, gold, 1, .9);
  halo.scale.setScalar(.61);
  const prints = march.pickups.map(item => {
    const print = poster(item.type);
    print.position.set(item.x, 1, item.z);
    scene.add(print);
    return print;
  });
  const breeze = new THREE.InstancedMesh(new THREE.PlaneGeometry(.11, .22),
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 190);
  breeze.frustumCulled = false;
  const scrap = new THREE.Object3D();
  for (let i = 0; i < breeze.count; i++) breeze.setColorAt(i, new THREE.Color([0xfd2536, 0xffce6d, 0xfaf1dd][i % 3]));
  scene.add(breeze);

  let width = 0, height = 0, time = 0;
  function draw(dt: number, intro: boolean) {
    if (width !== canvas.clientWidth || height !== canvas.clientHeight) {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      camera.aspect = width / height;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65, Math.sqrt(1550000 / (width * height))));
      renderer.setSize(width, height, false);
    }
    time += dt;
    const p = march.player, friend = march.companion;
    const stride = Math.min(1, Math.hypot(p.vx, p.vz) / 4);
    const cheer = march.chanting || march.outcome === 'win';
    turi.group.position.set(p.x, 0, p.z);
    const angle = stride > .1 ? Math.atan2(-p.vx, -p.vz) : 0;
    const turn = angle - turi.group.rotation.y;
    turi.group.rotation.y += Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-16 * dt));
    turi.animate(time, stride, cheer ? 1 : 0);
    partner.group.visible = !!friend;
    if (friend) {
      partner.group.position.set(friend.x, 0, friend.z);
      partner.group.rotation.y = Math.atan2(friend.x - p.x, friend.z - p.z);
      partner.animate(time, friend.moving ? 1 : 0, 0);
    }
    patrols.forEach(({ group, animate }, i) => {
      const phase = time * .87 + i;
      const { x } = group.position;
      group.position.z = -10 - (i % 7) * 9 + Math.sin(phase) * 1.45;
      group.rotation.y = Math.atan2(x, THREE.MathUtils.clamp(group.position.z - p.z, -8, 8));
      animate(time, Math.abs(Math.cos(phase)) * .32, 0);
    });
    flashers.forEach((lamp, i) => { lamp.opacity = .5 + .5 * Math.sin(time * 7 + i * Math.PI); });
    marchers.forEach(({ group, animate }, i) => {
      const side = i % 2 ? 1 : -1;
      const row = Math.floor(i / 2);
      group.visible = i < (intro ? 16 : 6 + march.joined + march.stage);
      const x = side * ((intro ? 1.55 : 2.25) + (row % 3) * 1.6 + .22 * Math.sin(time + i));
      const z = intro ? -1.4 - row * 1.6 : 1.5 + row * .87;
      const blend = intro ? 1 : 1 - Math.exp(-dt * 4);
      const lane = p.x + (intro ? -x : x);
      group.visible &&= Math.abs(lane) < 9.6;
      group.position.x += (lane - group.position.x) * blend;
      group.position.z += (p.z + z - group.position.z) * blend;
      animate(time, stride, cheer || intro ? 1 : .16);
    });
    bystanders.forEach((row, i) => row.forEach(({ group, animate }) => {
      group.visible = i >= march.index;
      animate(time, 0, march.index === i ? .9 : .1);
    }));
    let count = 0;
    for (const { group } of people) {
      if (!group.visible) continue;
      const { x, z } = group.position;
      shadows.setMatrixAt(count++, matrix.makeScale(.48, 1, .71).setPosition(x + .12, .03, z + .15));
    }
    shadows.count = count;
    shadows.instanceMatrix.needsUpdate = true;
    const overhead = march.hazards.find(h => h.type === 'drone');
    const follow = 1 - Math.exp(-dt * (overhead ? 3 : 1.6));
    drone.position.x += ((overhead?.x ?? 6 * Math.sin(time * .47)) - drone.position.x) * follow;
    drone.position.z += ((overhead?.z ?? p.z - 16) - drone.position.z) * follow;
    drone.position.y = 5.1 + .28 * Math.sin(time * 2);
    drone.rotation.y = time * .56;
    drone.rotation.z = .12 * Math.sin(time * 3);
    hazards.forEach((update, i) => update(march.hazards[i], time));
    const { target, near, stop, waiting } = goal(march);
    const tint = waiting ? 0x66dfff : near || stop.kind === 'deliver' ? mint : gold;
    ring.material.color.setHex(tint);
    zone.material.color.setHex(tint);
    beacon.material.color.setHex(tint);
    guide.material.color.setHex(tint);
    destination.visible = !intro;
    destination.position.set(target.x, 0, target.z);
    beacon.visible = !near;
    beacon.position.y = 3.3 + Math.sin(time * 4) * .26;
    beacon.rotation.y = time * 2;
    halo.visible = !intro;
    guide.visible = !intro && !near;
    const d = Math.max(.1, distance(p, target));
    guide.position.set(p.x + (target.x - p.x) / d * 2.45, .19, p.z + (target.z - p.z) / d * 2.45);
    guide.rotation.y = Math.atan2(p.x - target.x, p.z - target.z);
    prints.forEach((print, i) => {
      print.visible = !intro && !march.pickups[i].taken;
      print.position.y = 1.2 + .16 * Math.sin(time * 3 + i);
      print.material.rotation = Math.sin(time * 2 + i) * .13;
    });
    breeze.count = intro || cheer || march.pulse > 0 ? 190 : 52;
    for (let i = 0; i < breeze.count; i++) {
      scrap.position.set((i * 11.37 % 24) - 12 + Math.sin(i + time), 10 - (i * .79 + time * 1.62) % 10, p.z - i * 3.1 % 35);
      scrap.rotation.set(time + i, time * 3, i + time * 1.75);
      scrap.updateMatrix();
      breeze.setMatrixAt(i, scrap.matrix);
    }
    breeze.instanceMatrix.needsUpdate = true;

    const tall = camera.aspect < .9;
    camera.fov = intro ? 49 : tall ? 65 : 58;
    camera.updateProjectionMatrix();
    if (intro) {
      const offset = tall ? 0 : -1.5;
      camera.position.set(offset + Math.sin(time * .24) * .45, tall ? 2.4 : 1.6, tall ? 4.8 : 3.75);
      camera.lookAt(offset, tall ? -.9 : 1.45, -4);
    } else {
      const zoom = tall ? 1.17 : 1;
      camera.position.set(p.x * .89, 5.5 * zoom, p.z + 7.3 * zoom);
      camera.lookAt(p.x * .89, 2, p.z - 5);
    }
    sunset.position.copy(camera.position);
    renderer.render(scene, camera);
  }

  function dispose() {
    const materials = new Set<THREE.Material>();
    scene.traverse(obj => {
      if (obj instanceof THREE.SkinnedMesh) obj.skeleton.dispose();
      if (obj instanceof THREE.InstancedMesh) obj.dispose();
      if (obj instanceof THREE.Mesh || obj instanceof THREE.Sprite) {
        obj.geometry.dispose();
        for (const mat of [obj.material].flat()) materials.add(mat);
      }
    });
    for (const material of materials) {
      if ('map' in material && material.map instanceof THREE.Texture) material.map.dispose();
      material.dispose();
    }
    renderer.dispose();
  }
  return { draw, dispose };
}
