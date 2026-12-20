import { paneFractures } from './paneFracture';
import * as THREE from 'three';
import { createWetStreet } from './wetStreet';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createWindSpray, type WaterCue } from './windSpray';
import { createRunoff } from './runoff';
import {
  drainSeconds, refillSpan, serviceRestSeconds, serviceSeconds, truckCapacity, truckFlashSeconds, type createTrucks
} from './waterCycle.mjs';
import { createTruckCondition } from './truckCondition';
import { monitorReach } from './waterMonitor';
import { truckOnStreet } from './truckStreet.mjs';

type TankView = ReturnType<typeof createTrucks>[number];

const pi = Math.PI, half = pi / 2;
const rubber = 0x14171c, steel = 0x9daab5, charcoal = 0x242d37, navy = 0x1b3048;
const ice = 0xf3f8ff, red = 0xee2336, amber = 0xff9b18;
type Point = [number, number, number];

// Persistent Ink and the three independent festival layers share one mesh.
// Enabling a layer changes the draw range only, with no texture uploads.
type CabGlass = {y:number;z:number;lean:number};
function festivalPaint(tanker: boolean, cab: CabGlass) {
  const vertices: number[] = [], colours: number[] = [];
  const rgb = new THREE.Color();
  function splash(at: Point, yaw: number, width: number, height: number, seed: number, pitch = 0) {
    const dx = Math.cos(yaw) * width, dz = -Math.sin(yaw) * width;
    const dy = Math.cos(pitch)*height, slope = Math.sin(pitch)*height;
    function vertex(x: number, y: number) {
      vertices.push(at[0] + dx*x, at[1] + dy*y, at[2] + dz*x + slope*y);
      colours.push(rgb.r, rgb.g, rgb.b);
    }
    function spot(u: number, v: number, w: number, h: number, n: number) {
      function edge(j: number) {
        const a = 2 * pi * j / n;
        const r = n === 6 ? 1 : .72 + .09 * Math.sin(5*a + seed) + .29 * Math.cos(8*a - seed) ** 8;
        vertex(u + w * r * Math.cos(a), v + h * r * Math.sin(a));
      }
      for (let j = 0; j < n; j++) {
        vertex(u, v);
        edge(j);
        edge(j + 1);
      }
    }
    spot(0, 0, 1, .78, 40);
    spot(.21, -.61, .038, .48, 6);
    spot(-.27, -.52, .052, .33, 6);
    for (let j = 0; j < 7; j++) {
      const a = seed + j * 2.4, size = .045 + .028 * (j % 3);
      spot(1.13 * Math.sin(a), .87 * Math.cos(a), size, size * 1.18, 6);
    }
  }
  // Repeat the same pink stamp on both flanks and ends. Keep these
  // vertices before the earned layers so all combinations are contiguous.
  rgb.setHex(0xff1273);
  for (const side of [-1,1]) {
    splash([side*.44,cab.y,cab.z-.009],pi,.378,.328,side*2.13,cab.lean);
    splash([side*(tanker ? 1.091 : 1.161),tanker ? 2.25 : 2.105,.54],
      side*half,.537,.409,side*1.17);
    splash([side*.49,tanker ? 2.2 : 1.98,tanker ? 3.285 : 3.067],0,.4,.264,side*1.52);
  }
  const permanent = vertices.length/3;
  for (const [i, tint] of [0xa76bff, 0x35eed9, 0xff4f93].entries()) {
    rgb.setHex(tint);
    const side = [-1, 1, 0][i];
    splash([side*.66, 1.535, tanker ? -3.398 : -3.208], pi, .299, .204, i);
    splash([side*.52, tanker ? 2 : 1.929, tanker ? 3.282 : 3.064], 0, .327, .155, i + .4);
    for (const s of [-1, 1]) {
      splash([s * (tanker ? 1.089 : 1.159), tanker ? 2.014 : 1.889, 1.08 + side*.947],
        s * half, .398, .249, i + s);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.userData.permanent = permanent;
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return geometry;
}

// Shared 1024 px atlas for the two service liveries, glass and reflective tape.
function fleetAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1024;
  const c = canvas.getContext('2d')!;
  const fill = (color: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = color;
    c.fillRect(x, y, w, h);
  };
  function text(label: string, x: number, y: number, w: number, size: number, color = 'white') {
    c.fillStyle = color;
    c.font = '900 ' + size + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(label, x, y, w);
  }
  fill('#141b22', 0, 0, 1024, 184);
  text('POLICIA', 512, 99, 932, 174, '#fafbfc');
  fill('#161f2b', 0, 184, 1024, 200);
  text('POLICIA', 454, 293, 636, 151, '#f1f4f5');
  text('UJË', 902, 293, 139, 78, '#d4dee8');
  fill('#8794a0', 798, 237, 4, 101);
  for (const y of [192,372]) fill('#6b7a87', 5, y, 1014, 3);
  c.fillStyle='#bf2533';
  c.fill(new Path2D('M24 232 L70 218 116 232 112 310 Q110 334 70 355 Q30 334 28 310Z'));
  c.fillStyle='#1c2026';
  c.fill(new Path2D('M70 268 L59 249 43 252 52 259 59 259 61 273 37 257 39 269 53 281 39 276 42 287 58 298 44 294 48 304 63 308 55 319 64 317 70 329 76 317 85 319 77 308 92 304 96 294 82 298 98 287 101 276 87 281 101 269 103 257 79 273 81 259 88 259 97 252 81 249Z'));
  const glass = c.createLinearGradient(0, 384, 0, 768);
  glass.addColorStop(0, '#0a1015');
  glass.addColorStop(.27, '#394952');
  glass.addColorStop(.66, '#28343d');
  glass.addColorStop(1, '#141c22');
  c.fillStyle = glass;
  c.fillRect(0, 384, 1024, 384);
  // A broken skyline, diffuse sun and faint grime in the reflective glass.
  for (let i = 0; i < 30; i++) {
    const y = 498 + (i * 53 % 91);
    fill('#0a11164c', i * 36, y, 37, 768 - y);
    for (let j = 0; j < 4; j++) fill('#94b4bd12', i * 36 + 8, y + 10 + 17 * j, 22, 9);
  }
  c.fillStyle = '#d0e6ff0b';
  c.fill(new Path2D('M93 385 H415 L90 768 H0 V503 Z M451 385 H496 L172 768 H126 Z M903 385 H1024 V452 L741 768 H582 Z'));
  for (let i = 0; i < 2400; i++) {
    const x = (i * 571) % 1024;
    const y = (i * 223 + i * i * 3) % 766;
    fill(i % 2 ? '#c7ccd11a' : '#00000025', x, y, i % 5 + 1, i % 3 + 1);
  }
  // Welded screen. Mipmaps soften the fine weave on distant trucks.
  // The posts and the heavy cross rails have their own physical depth.
  for (let x = 0; x < 1024; x+=19) {
    fill('#060b10e6', x,384,4,384);
    fill('#99a9b548', x+4,384,1,384);
  }
  for (let y=387; y<765; y+=17) {
    fill('#070a10ee', 0,y,1024,4);
    fill('#a5b6c647', 0,y+4,1024,1);
  }
  for (const [i, label] of ['UJ 017', 'UJ 028', 'UJ 031', 'UJ 044'].entries()) {
    const x = i * 256;
    fill('#f2f3ed', x, 768, 256, 128);
    fill('#1256a2', x, 768, 26, 128);
    text('AL', x + 13, 853, 22, 32);
    text(label, x + 140, 837, 205, 99, '#111826');
  }
  fill('#ffda41', 0, 896, 1024, 128);
  for (let i = -1; i <= 6; i++) {
    c.save();
    c.translate(i * 180, 896);
    c.transform(1, 0, -.65, 1, 0, 0);
    fill('#ed2335', 0, 0, 92, 128);
    c.restore();
  }
  // A single folded red panel across the water compartment. Draw both
  // halves of the double-headed eagle from one wing in the tape row.
  fill('#bd1728', 640,896,384,128);
  for (const side of [-1,1]) {
    c.save();
    c.translate(832,960);
    c.transform(side*1.72,0,0,.94,0,0);
    c.fillStyle = '#13161a';
    c.fill(new Path2D(
      'M-1 -23 Q9 -27 8 -36 L3 -34 6 -42 3 -48 13 -47 18 -50 24 -47 30 -46 ' +
      'Q35 -44 33 -39 L29 -43 21 -41 30 -38 20 -37 Q13 -35 19 -29 L16 -28 21 -24 ' +
      'L16 -22 20 -17 34 -31 33 -36 42 -42 55 -45 Q52 -38 41 -35 L36 -29 ' +
      'L56 -39 Q55 -31 41 -28 L34 -21 55 -30 Q54 -23 40 -20 L32 -14 55 -21 ' +
      'Q53 -13 37 -12 L29 -7 53 -12 Q49 -4 33 -4 L26 0 51 -3 Q46 5 30 4 L22 7 ' +
      'L44 6 Q40 14 23 10 L18 11 33 16 Q26 22 14 12 L9 17 29 25 40 21 46 26 ' +
      'L37 25 45 32 34 28 31 35 28 28 8 22 20 34 11 31 18 41 9 37 10 46 5 43 -1 56 Z'
    ));
    fill('#c5162a', 18,-46,4,2);
    c.restore();
  }
  for (let i=0; i<22; i++) {
    const x = 646 + i*17;
    fill('#10070d15', x,896,8,128);
    fill('#ffd7ad0f', x+8,896,5,128);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createWaterFleet(shadeTemplate?: THREE.Mesh) {
  const map = fleetAtlas();
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .63, metalness: .19 });
  const decals = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  const paintFinish = new THREE.MeshBasicMaterial({
    vertexColors: true, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2
  });
  // Each truck batches warm lenses, stop lamps and the two roof halos into
  // one draw. They add no point lights to the mobile renderer.
  const lights = Array.from({ length: 2 }, () => new THREE.ShaderMaterial({
    uniforms: { brake: { value: 0 }, pulse: { value: 0 } },
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      attribute float lampType;
      varying float kind;
      varying vec2 lens;
      void main() {
        lens = uv * 2. - 1.;
        kind = lampType;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform float brake, pulse;
      varying float kind;
      varying vec2 lens;
      void main() {
        float r2 = dot(lens, lens);
        float lamp = 1. - smoothstep(.05, .086, max(abs(lens.x) * .32, abs(lens.y) * .73));
        float air = .41 * exp(-6.5 * r2) + .17 * exp(-32. * r2);
        if (kind > 3.5) {
          gl_FragColor = vec4(.58,.81,1.,.56*lamp+.21*air);
        } else if (kind > 1.5) {
          gl_FragColor = vec4(.058, .46, 1., air * (.6 + (kind - 2.5) * pulse));
        } else if (kind > .5) {
          gl_FragColor = vec4(1., .026, .009, min(1., lamp + air) * (.29 + .71 * brake));
        } else {
          vec2 d = abs(lens);
          float block = max(abs(d.x - .125) * .99, d.y);
          float pair = 1. - smoothstep(.080,.108,block);
          float divider = (1. - smoothstep(.01,.08,d.x)) * (1. - smoothstep(.09,.16,d.y));
          gl_FragColor = vec4(1., .77, .47, min(1., pair + air * (1.24 - .56 * divider)));
        }
        #include <colorspace_fragment>
      }`
  }));
  const beacons = Array.from({length: 4}, () => new THREE.MeshBasicMaterial({ color: 0x178dff, toneMapped: false }));
  const geometries: THREE.BufferGeometry[] = [];
  const meters: THREE.Mesh[] = [];
  const wheelSets: THREE.Mesh[][] = [];
  // Other streets borrow these immutable parts. Keep particle systems,
  // moving suspension transforms and stateful overlays on the local rigs.
  const roadParts: { body: THREE.Mesh; decals: THREE.Mesh; wheels: THREE.Mesh[]; lamps: THREE.Mesh[] }[] = [];
  const glowBlue = new THREE.MeshBasicMaterial({ color: 0x65eaff, toneMapped: false });
  const warning = new THREE.MeshBasicMaterial({ color: 0xff962b, toneMapped: false });
  const bodies: THREE.Group[] = [], beams: THREE.Mesh[] = [];
  const monitors: THREE.Mesh[] = [];
  const centerZ: number[] = [];
  const cabGlass: CabGlass[] = [];
  const painted: THREE.Mesh[] = [];

  const cabPanes:THREE.BufferGeometry[][]=[[],[]];
  const fractures:ReturnType<typeof paneFractures>[]=[];
  const conditions: ReturnType<typeof createTruckCondition>[] = [];
  function condition(slot: number, root: THREE.Group, tank: TankView | undefined, reduced: boolean) {
    if (!conditions[slot] && tank && (tank.energy < truckCapacity || tank.flareContacts.length) && !tank.painted) {
      const i = slot % 2;
      const badge = conditions[slot] = createTruckCondition(i === 0, centerZ[i]);
      root.add(badge.mesh);
    }
    conditions[slot]?.update(tank, reduced);
    if (!fractures[slot] && tank?.glassHits?.length) {
      const i=slot%2;
      const panes=mergeGeometries(cabPanes[i])!.translate(0,0,-centerZ[i]);
      const marks=fractures[slot]=paneFractures(panes,'Cab · glass chip');
      root.add(marks.group);
    }
    fractures[slot]?.update(tank?.glassHits??[],tank?.glassTime??0,reduced);
  }

  function livery(slot: number, root: THREE.Group, colour = 0, ink = false) {
    let mesh = painted[slot];
    if ((colour > 0 || ink) && !mesh) {
      const i = slot % 2;
      const geo = festivalPaint(i === 0, cabGlass[i]);
      geometries.push(geo);
      mesh = painted[slot] = new THREE.Mesh(geo, paintFinish);
      mesh.name = 'Festival · colour';
      mesh.position.z = -centerZ[i];
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    }
    if (!mesh || (mesh.userData.colour === colour && mesh.userData.ink === ink)) return;
    mesh.userData.colour = colour;
    mesh.userData.ink = ink;
    mesh.visible = ink || colour > 0;
    const first = mesh.geometry.userData.permanent;
    const earned = (mesh.geometry.attributes.position.count-first)*colour/3;
    mesh.geometry.setDrawRange(ink ? 0 : first, earned + (ink ? first : 0));
  }

  // The shadow follows the mount in both street and gallery shots. Keep
  // it outside the suspension so a leaning body never tilts the pavement.
  function contactShadow(root: THREE.Group, tanker: boolean) {
    if (!shadeTemplate) return;
    const shade = shadeTemplate.clone();
    shade.visible = true;
    shade.position.set(0, .035, 0);
    shade.rotation.set(0, 0, 0);
    shade.scale.set(1.77, 1, tanker ? 4.05 : 3.85);
    shade.updateMatrix();
    shade.matrixAutoUpdate = false;
    root.add(shade);
  }

  function truck(tanker: boolean) {
    const root = new THREE.Group();
    root.name = tanker ? 'Tirana • water tanker' : 'Tirana • water service';
    const body: THREE.BufferGeometry[] = [], labels: THREE.BufferGeometry[] = [];
    const paint = tanker ? 0xd5d7d4 : 0x25313e, trim = tanker ? 0x888f93 : 0x414d59;
    const frame = 0x151c24, armour = tanker ? 0x434d57 : 0x1b2732, highlight = 0x687682;
    const nose = tanker ? -3.28 : -3.09, end = tanker ? 3.28 : 3.09;
    const sill = tanker ? 1.9 : 1.825, roof = tanker ? 3.09 : 2.965;
    const windshield = nose + (tanker ? .045 : .105);
    const lean = tanker ? .069 : .11, back = tanker ? -1.15 : -.7;

    function part(g: THREE.BufferGeometry, tint: number, [x,y,z]: Point, [rx,ry,rz]: Point = [0,0,0]) {
      const geo = g.index ? g.toNonIndexed() : g;
      geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
      const color = new THREE.Color(tint);
      const rgb = new Float32Array(geo.getAttribute('position').count * 3);
      // Road dust settles on the lower panels and dulls the lower wheel rims.
      const p = geo.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const dust = Math.max(0, 1 - .76 * p.getY(i));
        const shade = 1 - dust * (.32 + .14 * Math.sin(31 * p.getX(i) + 9 * p.getZ(i)));
        rgb[3 * i] = color.r * shade + .009 * dust;
        rgb[3 * i + 1] = color.g * shade + .006 * dust;
        rgb[3 * i + 2] = color.b * shade + .004 * dust;
      }
      geo.setAttribute('color', new THREE.BufferAttribute(rgb, 3));
      body.push(geo);
      if (geo !== g) g.dispose();
    }
    function box(tint: number, at: Point, size: Point, bevel = 0, angle?: Point) {
      part(bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new THREE.BoxGeometry(...size), tint, at, angle);
    }
    function disk(tint: number, at: Point, r: number, depth: number, angle: Point, sides = 24) {
      part(new THREE.CylinderGeometry(r,r,depth,sides), tint, at, angle);
    }
    function rod(tint:number, a:Point, b:Point, r:number) {
      const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
      const shaft = new THREE.CylinderGeometry(r,r,p.distanceTo(q),7,1,true);
      shaft.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(THREE.Object3D.DEFAULT_UP,q.sub(p).normalize()));
      part(shaft,tint,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2]);
    }
    function sticker(at: Point, w: number, h: number, yaw: number, row: 'front'|'side'|'glass'|'plate'|'tape'|'flag', pitch = 0) {
      const [u,v,width,height] = {
        front: [0,0,1024,184], side: [0,184,1024,200], glass: [0,384,1024,384],
        plate: [tanker ? 0 : 256,768,256,128], tape: [0,896,640,128], flag: [640,896,384,128]
      }[row];
      const geo = new THREE.PlaneGeometry(w,h,row==='flag' ? 28 : 1);
      if (row==='flag') {
        const pos = geo.attributes.position;
        for (let i=0; i<pos.count; i++) {
          const f = i%29;
          pos.setZ(i,.006*Math.sin(f*1.74));
          if (i>=29) pos.setY(i, pos.getY(i) + .01*Math.cos(f*1.22));
        }
      }
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i,
        (u + 4 + uv.getX(i) * (width - 8)) / 1024,
        1 - (v + 4 + (1 - uv.getY(i)) * (height - 8)) / 1024);
      labels.push(geo.rotateY(yaw).rotateX(pitch).translate(...at));
      if (row==='glass') {
        // Split the existing atlas plane at its central post. These small
        // surfaces are only used to limit the decal to one pane.
        const split=pitch ? 0 : -.24*Math.sin(yaw);
        const gap=pitch ? .035 : .029;
        for (const side of [-1,1]) {
          const edge=split+side*gap;
          const outer=side*w/2;
          const piece=new THREE.PlaneGeometry(Math.abs(outer-edge),h);
          piece.translate((outer+edge)/2,0,0).rotateY(yaw).rotateX(pitch).translate(...at);
          cabPanes[tanker?0:1].push(piece);
          geometries.push(piece);
        }
      }
    }

    // Frame rails, steps, exposed tanks, tyres and machined hub details.
    box(rubber, [0,.69,0], [1.74,.42,end * 2]);
    const axles = tanker ? [-2.21,1.04,2.32] : [-2.09,2.04];
    const wheels: THREE.Mesh[] = [], lamps: THREE.Mesh[] = [];
    wheelSets.push(wheels);
    for (const z of axles) {
      const wheelParts: THREE.BufferGeometry[] = [];
      disk(charcoal,[0,.465,z],.138,2,[0,0,half],12);
      for (const s of [-1,1]) {
        const axis: Point = [0,0,half];
        const start = body.length;
        disk(rubber,[s * .973,.465,z],.465,.328,axis);
        part(new THREE.TorusGeometry(.361,.082,6,24),0x222429,[s * 1.078,.465,z],[0,half,0]);
        disk(steel,[s * 1.132,.465,z],.289,.036,axis);
        disk(0x535f6a,[s * 1.153,.465,z],.245,.021,axis);
        disk(steel,[s * 1.168,.465,z],.134,.041,axis,12);
        disk(charcoal,[s * 1.194,.465,z],.078,.036,axis,12);
        for (let i = 0; i < 8; i++) {
          const a = i * pi / 4;
          disk(rubber,[s * 1.165,.465 + .19 * Math.cos(a),z + .19 * Math.sin(a)],.039,.012,axis,6);
          part(new THREE.CircleGeometry(.018,6),highlight,
            [s*1.191,.465+.104*Math.cos(a),z+.104*Math.sin(a)],[0,s*half,0]);
        }
        for (let i=0;i<16;i++) {
          const a=i*pi/8;
          box(0x202328,[s*1.102,.465+.434*Math.cos(a),z+.434*Math.sin(a)],[.079,.048,.067],0,[a,0,0]);
        }
        wheelParts.push(...body.splice(start));
        box(charcoal,[s * 1.015,.986,z],[.32,.102,1.16],.045);
        for (const d of [-1,1]) box(charcoal,[s * 1.014,.815,z + .531 * d],[.32,.41,.093],0,[d * .37,0,0]);
        box(rubber,[s * 1.01,.42,z + .595],[.31,.43,.04]);
      }
      const pair = mergeGeometries(wheelParts)!.translate(0, -.465, -z);
      for (const g of wheelParts) g.dispose();
      geometries.push(pair);
      const wheel = new THREE.Mesh(pair, finish);
      wheel.position.set(0, .465, z);
      wheels.push(wheel);
      root.add(wheel);
    }
    for (const s of [-1,1]) {
      const z = tanker ? -.55 : -.12;
      box(trim,[s * .915,.66,z],[.38,.488,tanker ? 1.52 : 2.18],.085);
      for (const y of [.5,.73]) box(steel,[s * 1.124,y,z],[.055,.082,tanker ? 1.58 : 2.22]);
      for (const d of [-1,1]) box(charcoal,[s * 1.108,.67,z + d * .49],[.05,.45,.07]);
    }

    // Tall cab-over bodies with an inset dark glasshouse and a projecting sun visor.
    box(paint,[0,(sill + .94)/2,(nose + back)/2],[2.17,sill - .94,back - nose],.07);
    const height = roof - sill - .09;
    const front = windshield + height * Math.tan(lean) / 2;
    const gap = back - front;
    const cabin = new RoundedBoxGeometry(2.136,height,gap,1,.088);
    const pos = cabin.getAttribute('position');
    for (let i=0;i<pos.count;i++) {
      const k = .5 + pos.getY(i)/height;
      pos.setZ(i, pos.getZ(i) + (k - .5) * height * Math.tan(lean) * (.5 - pos.getZ(i)/gap));
      pos.setX(i, pos.getX(i) * (1 - k * .035));
    }
    cabin.computeVertexNormals();
    part(cabin,charcoal,[0,sill + height/2,(back + front)/2]);
    const mid = sill + height/2;
    box(rubber,[0,mid,front - .013],[1.989,height / Math.cos(lean) - .04,.05],.023,[lean,0,0]);
    sticker([0,mid - .051,front - .046],1.87,height - .255,pi,'glass',lean);
    cabGlass.push({y:mid-.051,z:front-.046,lean});
    box(frame,[0,mid,front - .071],[.073,height - .06,.06],0,[lean,0,0]);
    box(trim,[.026,mid,front - .103],[.009,height - .06,.008],0,[lean,0,0]);
    for (const h of [-.37,-.083,.224]) {
      box(frame,[0,mid + h,front - .077 + h*Math.tan(lean)],[1.882,.024,.023],0,[lean,0,0]);
      for (const x of [-.914,0,.914]) {
        disk(highlight,[x,mid+h,front-.109+h*Math.tan(lean)],.014,.017,[half+lean,0,0],6);
      }
    }
    for (const s of [-1,1]) {
      box(charcoal,[s * .973,mid,front - .057],[.106,height,.069],0,[lean,0,0]);
      box(trim,[s * .923,mid,front - .083],[.012,height - .18,.017],0,[lean,0,0]);
    }
    const roofFront = front + height * Math.tan(lean)/2 - .082;
    box(paint,[0,roof - .05,(roofFront + back)/2],[2.112,.176,back - roofFront + .085],.069);
    box(rubber,[0,roof - .129,roofFront - .027],[2.15,.279,.218],.037);
    box(trim,[0,roof - .008,roofFront - .059],[2.164,.032,.184]);
    sticker([0,roof - .124,roofFront - .14],1.24,.222,pi,'front');
    for (const s of [-1,1]) {
      box(amber,[s * .949,roof - .129,roofFront - .14],[.091,.039,.014]);
      box(steel,[s * .78,roof - .136,roofFront - .14],[.018,.018,.013]);
    }
    box(trim,[0,roof + .044,back - .45],[.91,.079,.62],.034);
    // Plinth, sleeved riser and saddles. The rotating pipe is the only
    // additional draw on an active cab. The gauge sits below the pivot.
    const pivotZ = -1.93, pivotY = roof + .495;
    disk(frame,[0,roof+.08,pivotZ],.447,.105,[0,0,0]);
    disk(highlight,[0,roof+.147,pivotZ],.357,.052,[0,0,0]);
    disk(armour,[0,roof+.232,pivotZ],.32,.123,[0,0,0]);
    disk(frame,[0,roof+.369,pivotZ],.213,.197,[0,0,0]);
    box(navy,[0,roof+.142,-2.388],[.931,.18,.147],.031);
    for (const s of [-1,1]) {
      box(armour,[s*.156,roof+.356,pivotZ],[.106,.217,.296]);
      rod(rubber,[s*.27,roof+.16,pivotZ],[s*.28,roof+.27,pivotZ+.39],.045);
      rod(rubber,[s*.28,roof+.27,pivotZ+.39],[s*.245,roof+.056,pivotZ+.56],.045);
    }
    const barZ = roofFront + .34;
    for (const [i,s] of [-1,1].entries()) {
      box(rubber,[s*.729,roof+.071,barZ],[.546,.078,.346],.024);
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(.474,.127,.268,1,.043),beacons[i + (tanker ? 0 : 2)]);
      geometries.push(lamp.geometry);
      lamp.position.set(s * .729,roof + .171,barZ);
      lamps.push(lamp);
      root.add(lamp);
      box(frame,[s*.729,roof+.248,barZ],[.525,.027,.308]);
      for (const x of [.488,.625,.833,.968]) box(frame,[s*x,roof+.172,barZ-.139],[.017,.139,.015]);
      box(rubber,[s * .43,sill + .135,windshield - .05],[.789,.028,.026],0,[0,0,s * .054]);
      box(rubber,[s * .415,sill + .134,windshield - .054],[.38,.025,.034],0,[0,0,-s * .34]);
      const doorZ = (roofFront + back) / 2 - .05;
      const doorW = back - roofFront - .29;
      box(rubber,[s * 1.052,mid,doorZ],[.054,height - .11,doorW],.026);
      sticker([s * 1.083,mid,doorZ],doorW - .08,height - .18,s * half,'glass');
      box(charcoal,[s * 1.088,mid,doorZ + .24],[.034,height - .14,.058]);
      box(trim,[s * 1.089,(sill + 1)/2,back - .18],[.018,sill - 1,.025]);
      box(rubber,[s * 1.107,sill - .115,back - .345],[.06,.061,.227],.027);
      // Twin mirrors, welded arms and the draped banners at the cab corners.
      for (const y of [mid-.34,mid+.37]) {
        rod(frame,[s*1.05,y,windshield+.31],[s*1.27,y,windshield+.031],.026);
      }
      rod(frame,[s*1.27,mid-.35,windshield+.031],[s*1.27,mid+.39,windshield+.031],.024);
      for (const [h,size] of [[.114,.42],[-.215,.19]]) {
        box(frame,[s*1.268,mid+h,windshield+.106],[.191,size,.128],.038);
        box(steel,[s*1.268,mid+h,windshield+.17],[.15,size-.048,.016]);
      }
      const top=roof+.364;
      rod(frame,[s*1.073,.784,nose-.175],[s*1.073,top,nose-.175],.022);
      disk(trim,[s*1.073,top,nose-.175],.031,.062,[0,0,0],8);
      const wind = tanker ? .061 : -.043;
      for (const face of [-1,1]) {
        const cloth = new THREE.PlaneGeometry(1,1,10,6), p = cloth.attributes.position;
        for (let j=0;j<p.count;j++) {
          const u=.5+s*face*p.getX(j), v=.5-p.getY(j);
          const fold=.072*Math.sin(14*u+1.8*v+s)*(.22+.78*v);
          const drift=v*v*(wind+.036*Math.sin(4.4*v+2*u));
          p.setXYZ(j,s*(1.067+(.041+.282*v)*u)+drift,top-.05-v*(1.433+.163*u)+.32*fold,
            nose-.208-.121*v*u+fold);
        }
        cloth.computeVertexNormals();
        part(cloth,0xc4162a,[0,0,0]);
      }
      box(amber,[s * 1.092,1.093,nose + .194],[.028,.065,.113]);
      box(trim,[s * 1.089,1.427,doorZ],[.021,.671,doorW - .03]);
      box(paint,[s * 1.102,1.427,doorZ],[.021,.646,doorW - .058]);
      for (const dz of [-1,1]) for (const y of [1.153,1.697]) {
        box(charcoal,[s * 1.116,y,doorZ + dz * (doorW/2 - .082)],[.017,.028,.028]);
      }
      sticker([s * 1.118,1.462,doorZ],1.07,.213,s * half,'side');
    }

    // Pressed front panels, dark radiator recess and a stepped bumper.
    box(rubber,[0,.586,nose + .024],[2.246,.458,.36],.045);
    box(charcoal,[0,.607,nose - .135],[2.21,.271,.102],.026);
    box(trim,[0,.734,nose - .186],[2.148,.022,.014]);
    // Low steel ram with an inclined blade, replaceable shoe and lifting eyes.
    box(frame,[0,.338,nose-.221],[2.346,.294,.104],.025,[.437,0,0]);
    box(0x444d55,[0,.214,nose-.294],[2.365,.059,.071]);
    for (let j=-5; j<=5; j++) {
      disk(highlight,[j*.214,.24,nose-.33],.012,.014,[half,0,0],6);
    }
    sticker([0,.585,nose - .192],.512,.128,pi,'plate');
    box(paint,[0,1.318,nose + .091],[2.174,1.07,.311],.046);
    box(trim,[0,1.521,nose - .069],[2.06,.47,.034]);
    box(paint,[0,1.527,nose - .088],[2.032,.437,.031]);
    box(rubber,[0,1.103,nose - .124],[1.21,.621,.079],.024);
    for (let i = 0; i < 8; i++) {
      box(i === 7 ? trim : 0x393e42,[0,.862 + i * .071,nose - .169],[1.145,.027,.026]);
    }
    for (const s of [-1,1]) {
      box(rubber,[s * .832,.971,nose - .094],[.466,.348,.097],.019);
      for (const dx of [-.082,.082]) box(ice,[s*.805+dx,.973,nose-.158],[.142,.127,.041]);
      box(frame,[s*.473,1.676,nose-.116],[.326,.132,.051]);
      box(0xc9dced,[s*.473,1.676,nose-.148],[.272,.075,.022]);
      for (let j=0;j<5;j++) box(steel,[s*(.374+j*.05),1.676,nose-.16],[.018,.061,.008]);
      box(frame,[s*.971,1.387,nose-.13],[.064,.909,.063]);
      rod(frame,[s*.995,1.153,nose-.163],[s*.773,1.441,nose-.154],.022);
      rod(frame,[s*1.011,1.682,nose-.155],[s*.997,roof-.159,roofFront-.117],.035);
      box(trim,[s*.563,.363,nose-.273],[.119,.226,.056],0,[.437,0,0]);
      part(new THREE.TorusGeometry(.052,.018,5,10),0x93372e,[s*.537,.55,nose-.264]);
      box(amber,[s * 1.006,.969,nose - .159],[.067,.149,.042]);
      box(0x131517,[s * .832,.579,nose - .19],[.278,.116,.024]);
      box(0xa8a8a2,[s * .832,.58,nose - .205],[.207,.056,.014]);
      box(rubber,[s * .537,.576,nose - .189],[.13,.364,.084],.02);
      box(trim,[s * .537,.58,nose - .236],[.068,.118,.017]);
      for (const y of [1.363,1.674]) {
        for (const x of [.683,.953]) disk(charcoal,[s * x,y,nose - .108],.018,.014,[half,0,0],6);
      }
      for (const y of [1.196,1.245]) box(charcoal,[s * .831,y,nose - .074],[.345,.021,.031]);
      for (let i = 0; i < 5; i++) box(frame,[s*(.088+.127*i),1.494,nose-.11],[.107,.042,.022]);
      box(armour,[s*.415,1.105,nose-.175],[.043,.604,.023]);
      box(charcoal,[s * .466,sill - .024,nose - .05],[.924,.069,.12]);
    }

    // The white three-axle unit has a sloping rear roof. The dark unit
    // carries a shorter square tank. Both have lower service shutters.
    const panelX = tanker ? 1.064 : 1.134;
    const bodyFront = back + .081, bodyBack = end - .083;
    const length = bodyBack - bodyFront, bodyZ = (bodyFront+bodyBack)/2;
    const eaves = tanker ? 2.712 : 2.763;
    const rise = tanker ? .274 : .113;
    box(paint,[0,(eaves+.97)/2,bodyZ],[panelX*2,eaves-.97,length],.051);
    const cap = new THREE.BoxGeometry(panelX*2,rise,length);
    const corners = cap.attributes.position;
    for (let j=0; j<corners.count; j++) {
      if (corners.getY(j)<=0) continue;
      corners.setX(j,corners.getX(j)*(tanker ? .82 : .947));
      if (corners.getZ(j)>0) corners.setZ(j,corners.getZ(j)-(tanker ? .51 : .11));
    }
    cap.computeVertexNormals();
    part(cap,paint,[0,eaves+rise/2,bodyZ]);
    for (const z of [.13,1.675]) {
      disk(frame,[0,eaves+rise+.028,z],.283,.063,[0,0,0],16);
      disk(trim,[0,eaves+rise+.074,z],.317,.038,[0,0,0],16);
      box(steel,[0,eaves+rise+.109,z],[.211,.04,.037]);
    }
    for (const s of [-1,1]) {
      box(trim,[s*panelX,eaves-.018,bodyZ],[.031,.038,length]);
      box(armour,[s*panelX,1.026,bodyZ],[.04,.097,length]);
      for (const z of [bodyFront+.062,bodyBack-.062]) {
        box(trim,[s*panelX,1.874,z],[.03,1.58,.052]);
        box(amber,[s*(panelX+.022),1.088,z],[.024,.061,.105]);
      }
      const flagWidth = tanker ? 2.03 : 2.178, flagX = panelX+.016;
      sticker([s*flagX,2.035,1.072],flagWidth,1.326,s*half,'flag');
      box(highlight,[s*flagX,2.708,1.072],[.035,.022,flagWidth+.09]);
      for (const direction of [-1,1]) {
        const edge = 1.072 + direction*flagWidth/2;
        const outer = direction>0 ? bodyBack : bodyFront;
        const z = (edge+outer)/2, span = Math.abs(edge-outer)-.204;
        box(trim,[s*panelX,2.027,z],[.021,1.241,span]);
        box(paint,[s*(panelX+.009),2.027,z],[.018,1.201,span-.041]);
        box(frame,[s*(panelX+.021),1.652,z],[.018,.068,.174]);
        for (let j=0; j<7; j++) {
          box(armour,[s*(panelX+.022),2.209+j*.051,z],[.021,.022,span-.103],0,[0,0,-s*.31]);
        }
        const dz = bodyZ+direction*length*.24;
        box(armour,[s*panelX,1.215,dz],[.021,.236,length*.46]);
        for (let j=0; j<4; j++) box(trim,[s*(panelX+.014),1.146+j*.046,dz],[.011,.019,length*.45]);
        box(highlight,[s*(panelX+.023),1.226,dz],[.017,.072,.251]);
      }
      // A split service hatch with recessed shutters and locking rods.
      box(trim,[s*.513,1.849,bodyBack],[.994,1.529,.064]);
      box(tanker ? 0xb2bac0 : frame,[s*.513,1.849,bodyBack+.047],[.935,1.456,.047]);
      for (let i=0;i<7;i++) box(armour,[s*.513,1.188+i*.061,bodyBack+.073],[.81,.022,.013]);
      for (const y of [1.225,1.862,2.472]) {
        box(highlight,[s*.956,y,bodyBack+.079],[.135,.071,.041]);
        disk(armour,[s*.988,y,bodyBack+.094],.025,.118,[0,0,0],8);
      }
      box(steel,[s*.097,1.404,bodyBack+.085],[.05,.426,.066]);
      box(frame,[s*.143,1.429,bodyBack+.131],[.142,.037,.046]);
      box(rubber,[s*.88,2.465,bodyBack+.083],[.118,.194,.04]);
      for (const h of [-.042,.042]) box(red,[s*.88,2.465+h,bodyBack+.112],[.093,.065,.028]);
    }
    sticker([0,2.146,bodyBack+.078],1.547,.311,0,'side');
    box(frame,[0,eaves+.007,bodyBack],[.456,.093,.126]);
    box(red,[0,eaves+.007,bodyBack+.066],[.394,.05,.027]);
    box(charcoal,[0,.72,end - .102],[2.162,.493,.251],.069);
    sticker([0,.785,end + .03],2.014,.19,0,'tape');
    sticker([0,.563,end + .03],.55,.14,0,'plate');
    for (const s of [-1,1]) {
      box(red,[s * .788,.575,end + .027],[.324,.111,.037]);
      box(amber,[s * .971,.575,end + .027],[.082,.111,.037]);
    }

    // The pipe turns as a unit around the two trunnions. Its local -Z axis
    // runs to the open lip so the spray can attach even when the cab rolls.
    const start = body.length, axis: Point = [half,0,0];
    disk(armour,[0,pivotY,0],.162,.441,[0,0,half],16);
    for (const s of [-1,1]) {
      disk(frame,[s*.231,pivotY,0],.127,.035,[0,0,half],16);
      disk(highlight,[s*.251,pivotY,0],.054,.024,[0,0,half],8);
    }
    disk(frame,[0,pivotY,.121],.127,.213,axis,16);
    part(new THREE.CylinderGeometry(.142,.081,.619,16),charcoal,[0,pivotY,-.392],axis);
    for (const [z,r] of [[.183,.156],[.342,.136],[.656,.119]]) {
      disk(frame,[0,pivotY,-z],r,.066,axis,16);
      disk(highlight,[0,pivotY,-z-.03],r+.002,.012,axis,16);
    }
    disk(rubber,[0,pivotY,-monitorReach+.096],.091,.191,axis,16);
    disk(highlight,[0,pivotY,-monitorReach+.021],.103,.04,axis,16);
    disk(0x080a0d,[0,pivotY,-monitorReach],.076,.007,axis,16);
    const pieces = body.slice(start);
    const pipe = mergeGeometries(pieces)!.translate(0,-pivotY,0);
    for (const piece of pieces) piece.translate(0,0,pivotZ);
    const shell = mergeGeometries(body)!;
    const lettering = mergeGeometries(labels)!;
    for (const part of [...body,...labels]) part.dispose();

    // One vertex buffer, two draw ranges. Neighbouring streets include the
    // stowed monitor in the body batch. Only the active rig aims it separately.
    const live = new THREE.BufferGeometry();
    for (const [key, attr] of Object.entries(shell.attributes)) live.setAttribute(key, attr);
    live.setDrawRange(0,shell.attributes.position.count-pipe.attributes.position.count);
    geometries.push(shell,live,pipe,lettering);
    const cab = new THREE.Mesh(live,finish);
    const marked = new THREE.Mesh(lettering,decals);
    cab.castShadow = cab.receiveShadow = marked.castShadow = marked.receiveShadow = true;
    root.add(cab,marked);
    const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
    centerZ.push(center.z);
    for (const mesh of root.children) mesh.position.z -= center.z;
    const parkedCab = new THREE.Mesh(shell,finish);
    parkedCab.position.copy(cab.position);
    parkedCab.receiveShadow = true;
    roadParts.push({body:parkedCab, decals:marked, wheels, lamps});
    const monitor = new THREE.Mesh(pipe,finish);
    monitor.name = 'Roof · water monitor';
    monitor.position.set(0,pivotY,pivotZ-center.z);
    monitor.castShadow = monitor.receiveShadow = true;
    monitors.push(monitor);
    root.add(monitor);
    const stripe = new THREE.BoxGeometry(.834,.073,.013).translate(.417,0,0);
    geometries.push(stripe);
    const meter = new THREE.Mesh(stripe, glowBlue);
    meter.position.set(-.417,roof + .142,-2.471 - center.z);
    meters.push(meter);
    root.add(meter);
    const lenses: THREE.PlaneGeometry[] = [];
    function lens(kind: number, side: number, [x, y, z]: Point, angle: number, span: number) {
      const plane = new THREE.PlaneGeometry(span, span).rotateY(angle).translate(side * x, y, z - center.z);
      plane.setAttribute('lampType', new THREE.Float32BufferAttribute([kind, kind, kind, kind], 1));
      lenses.push(plane);
    }
    for (const side of [-1, 1]) {
      lens(0, side, [.805, .973, nose - .187], pi, 1.32);
      lens(1, side, [.788, .575, end + .047], 0, 1.29);
      lens(4, side, [.473, 1.676, nose - .166], pi, .94);
      lens(side < 0 ? 3 : 2, side, [.729, roof + .171, barZ - .151], pi, 1.57);
    }
    const glow = mergeGeometries(lenses)!;
    for (const plane of lenses) plane.dispose();
    geometries.push(glow);
    const beam = new THREE.Mesh(glow, lights[tanker ? 0 : 1]);
    beams.push(beam);
    root.add(beam);
    bodies.push(root);
    const mount = new THREE.Group();
    // The suspension moves the cab and tank independently of the axles.
    // Both children still share the same pivot when the vehicle turns.
    mount.add(root, ...wheels);
    contactShadow(mount,tanker);
    return mount;
  }
  const white = truck(true), black = truck(false);
  const surfaces = [createWetStreet(white, false), createWetStreet(black, true)];
  const runoff = [createRunoff(white, false), createRunoff(black, true)];
  const sprays = [createWindSpray(white, false, monitors[0]), createWindSpray(black, true, monitors[1])];
  const reserve = new THREE.Group();
  reserve.name = 'Tirana · parked reserve fleet';
  reserve.visible = false;
  let disposed = false;

  // Borrow the finished cab, body and axles. No second atlas, procedural
  // rebuild, wet surface, runoff pass or particle system for a parked unit.
  function parkedVehicle(i: number) {
    const root = new THREE.Group();
    root.matrixAutoUpdate = false;
    const light = lights[i].clone();
    lights.push(light);
    light.uniforms.brake.value = 0;
    const lamps = [beacons[i * 2].clone(), beacons[i * 2 + 1].clone()];
    beacons.push(...lamps);
    const indicators: THREE.Mesh[] = [];
    for (const piece of [...bodies[i].children, ...wheelSets[i]]) {
      if (!(piece instanceof THREE.Mesh) || piece.material === paintFinish || piece === conditions[i]?.mesh) continue;
      const mesh = piece.clone(false);
      if (piece === monitors[i]) {
        mesh.quaternion.identity();
      } else if (piece === beams[i]) {
        indicators.push(mesh);
        mesh.material = light;
        mesh.visible = true;
      } else if (piece === meters[i]) {
        indicators.push(mesh);
        mesh.material = glowBlue;
        mesh.scale.x = 1;
        mesh.visible = true;
      } else if (piece.material === decals) {
        // Only the tiny decal buffer differs. Each reserve vehicle has its
        // own plate in the second half of the same atlas row.
        mesh.geometry = piece.geometry.clone();
        geometries.push(mesh.geometry);
        const uv = mesh.geometry.attributes.uv;
        for (let j = 0; j < uv.count; j++) {
          if (uv.getY(j) > .125 && uv.getY(j) < .25) uv.setX(j, uv.getX(j) + .5);
        }
      } else if (piece.material === beacons[i * 2]) mesh.material = lamps[0];
      else if (piece.material === beacons[i * 2 + 1]) mesh.material = lamps[1];
      else if (wheelSets[i].includes(piece)) {
        // A first visit may follow a gallery breakdown or moving vehicle.
        mesh.position.y = .465;
        mesh.rotation.x = 0;
        mesh.scale.set(1, 1, 1);
      }
      mesh.castShadow = false;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      root.add(mesh);
    }
    contactShadow(root,i === 0);
    reserve.add(root);
    return {root, light, lamps, indicators};
  }
  const parked: ReturnType<typeof parkedVehicle>[] = [];
  const primary: (TankView | undefined)[] = [];
  return {
    white, black, reserve, roadParts: { white: roadParts[0], black: roadParts[1] },
    update(time: number, reducedMotion: boolean, pair: boolean, trucks: readonly TankView[], night = 0, showVehicles = true, warningSource?: string, hazards?: readonly WaterCue[]) {
      if (disposed) return;
      primary[0] = primary[1] = undefined;
      reserve.visible = false;
      for (const root of reserve.children) root.visible = false;
      for (const tank of trucks) {
        const i = tank.model === 'white' ? 0 : 1;
        if (!tank.reserveUnit) { primary[i] = tank; continue; }
        if (!showVehicles || !truckOnStreet(tank)) continue;
        const {root, light, lamps, indicators} = parked[i] ??= parkedVehicle(i);
        condition(i + 2, root, tank, reducedMotion);
        livery(i + 2, root, tank.colour, tank.painted);
        root.visible = reserve.visible = true;
        if (root.name !== tank.id || root.position.x !== tank.x || root.position.z !== tank.z || root.rotation.y !== tank.yaw) {
          root.name = tank.id;
          root.position.set(tank.x, 0, tank.z);
          root.rotation.y = tank.yaw;
          root.updateMatrix();
        }
        const pulse = reducedMotion ? 0 : Math.sin(time * 5 + i * 1.3 + 2.7);
        light.uniforms.pulse.value = pulse;
        const offline = tank.state === 'offline';
        for (const mesh of indicators) mesh.visible = !offline;
        for (let j = 0; j < lamps.length; j++) {
          if (offline) lamps[j].color.setHex(0x493c33);
          else lamps[j].color.setRGB(.026, .35 + (j ? -.25 : .25) * pulse, 1);
        }
      }
      sprays.forEach((spray, i) => {
        const tank = primary[i];
        // Live streets pass their hazard list even when it is empty. Bind
        // the district's full pose before converting a patch to cab space.
        // Gallery cameras supply their own staging and have no street list.
        if (hazards) {
          const mount = i === 0 ? white : black;
          mount.visible = showVehicles && !!tank && truckOnStreet(tank);
          if (tank) {
            mount.position.set(tank.x, 0, tank.z);
            mount.rotation.y = tank.yaw;
          }
        }
        livery(i, bodies[i], tank?.colour, tank?.painted);
        condition(i, bodies[i], tank, reducedMotion);
        // Galleries have no live street cue. In play the stream only exists
        // while the identified primary truck and its own patch both exist.
        const flowing = tank?.state === 'flow' && truckOnStreet(tank) && tank.water > 0;
        const wave = flowing ? hazards?.find(h => h.type === 'water' && h.source === tank.model && h.age >= 0) : undefined;
        const age = flowing && (!hazards || wave) ? tank.flowAge : -1;
        const failed = tank?.state === 'draining' || tank?.state === 'offline';
        // A service stop reuses the gallery splash, but the patch must
        // settle before departure and cannot follow a moving vehicle.
        const rest = tank?.state === 'offline' && tank.recovery > 0
          ? (serviceSeconds - tank.recovery) / serviceRestSeconds : -1;
        const settle = 1 - THREE.MathUtils.smoothstep(rest, .62, 1);
        runoff[i].update((tank?.reserve ?? 0) * settle, rest < 0 ? tank?.drainAge ?? 0 : rest * drainSeconds, reducedMotion);
        // The body settles on compressed tyres. Keep the paving, shadow
        // and pool on their original planes even as the body moves.
        const sink = !failed ? 0 : reducedMotion ? 1 :
          rest >= 0 ? THREE.MathUtils.smoothstep(rest, 0, .2) * settle :
          tank.state === 'offline' ? 1 : THREE.MathUtils.smoothstep(tank.drainAge, 0, .94);
        // Derive movement from road position, not the display frame rate.
        // Fade out at either end of the refill run to settle without a pop.
        const travel = tank ? tank.homeZ - tank.z : 0;
        const span = tank ? refillSpan(tank) : 0;
        const run = tank?.guardRun;
        const moving = !!run || tank?.state === 'leaving' || tank?.state === 'returning';
        const phase = run ? run.progress : moving && span > 0 ? travel / span : 0;
        const load = moving && !reducedMotion ? 4 * phase * (1 - phase) : 0;
        const front = Math.sin(travel * 1.9), rear = Math.sin((travel - 4.45) * 1.9);
        bodies[i].position.y = -.145 * sink + .014 * load * (front + rear);
        bodies[i].rotation.x = load * ((.5 - phase) * .039 + .005 * (front - rear));
        const flash = reducedMotion ? 0 : (tank?.flash ?? 0) / truckFlashSeconds;
        bodies[i].rotation.z = load * .007 * Math.sin(travel * 2.31)
          + .027 * flash * Math.sin(flash * 2 * pi);
        spray.update(time, reducedMotion, pair, age, wave);
        const progress = run?.back || tank?.state === 'leaving' ? phase : 1 - phase;
        lights[i].uniforms.brake.value = moving && !reducedMotion ? THREE.MathUtils.smoothstep(progress, .71, .98) : 0;
        lights[i].uniforms.pulse.value = reducedMotion ? 0 : Math.sin(time * 5 + i * 1.3);
        beams[i].visible = !failed;
        surfaces[i].update(time, reducedMotion, night, !failed, lights[i].uniforms.brake.value);
        for (let j = 0; j < 2; j++) {
          const bulb = beacons[2*i+j].color;
          const pulse = lights[i].uniforms.pulse.value * (j ? -1 : 1);
          if (!failed) bulb.setRGB(.026, .35 + .25 * pulse, 1);
          else if (tank.state === 'offline') bulb.setHex(0x493c33);
          else bulb.setRGB(1, .36 + .21*pulse, .02);
        }
        // The amber tank indicator belongs to the same vehicle as the
        // upcoming patch. Its fill length still reports the actual supply.
        const pending = tank?.state === 'parked' && tank.model === warningSource;
        meters[i].material = failed || pending ? warning : glowBlue;
        meters[i].scale.y = pending ? (reducedMotion ? 1.55 : 1.55 + .24*Math.sin(time*5)) : 1;
        meters[i].scale.x = tank?.water ?? 0;
        meters[i].visible = meters[i].scale.x > .001;
        // In formation the service stop moves, but the axle's road origin stays fixed.
        const wheelTravel = tank ? (tank.formation?.front ?? tank.homeZ) - tank.z : 0;
        const roll = reducedMotion ? 0 : wheelTravel / .465;
        for (const wheel of wheelSets[i]) {
          wheel.position.y = .465 - .145 * sink;
          wheel.rotation.x = failed ? 0 : roll;
          wheel.scale.set(1 + .06 * sink, 1 - .145 / .465 * sink, 1);
        }
      });
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      reserve.removeFromParent();
      reserve.clear();
      parked.length = primary.length = painted.length = 0;
      for (const stamp of fractures) stamp?.dispose();
      for (const badge of conditions) badge?.dispose();
      conditions.length = 0;
      for (const spray of sprays) spray.dispose();
      for (const surface of surfaces) surface.dispose();
      for (const effect of runoff) effect.dispose();
      white.removeFromParent();
      black.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const m of [finish, decals, paintFinish, ...lights, glowBlue, warning, ...beacons]) m.dispose();
      map.dispose();
    }
  };
}
