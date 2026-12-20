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
  fill('#111821', 0, 0, 1024, 184);
  text('POLICIA', 512, 99, 932, 174, '#eeeae0');
  fill('#213045', 0, 184, 1024, 200);
  text('POLICIA', 456, 295, 655, 146, '#e7e7df');
  text('UJË', 908, 295, 150, 84, '#b0c0ce');
  fill('#aeb9c3', 805, 232, 5, 117);
  fill('#a63c3a', 27, 196, 62, 174);
  const glass = c.createLinearGradient(0, 384, 0, 768);
  glass.addColorStop(0, '#12191e');
  glass.addColorStop(.19, '#415058');
  glass.addColorStop(.56, '#28363e');
  glass.addColorStop(1, '#0a1016');
  c.fillStyle = glass;
  c.fillRect(0, 384, 1024, 384);
  // A broken skyline, diffuse sun and faint grime in the reflective glass.
  for (let i = 0; i < 30; i++) {
    const y = 498 + (i * 53 % 91);
    fill('#0a11164c', i * 36, y, 37, 768 - y);
    for (let j = 0; j < 4; j++) fill('#94b4bd12', i * 36 + 8, y + 10 + 17 * j, 22, 9);
  }
  c.fillStyle = '#d0e6ff11';
  c.fill(new Path2D('M93 385 H415 L90 768 H0 V503 Z M451 385 H496 L172 768 H126 Z M903 385 H1024 V452 L741 768 H582 Z'));
  for (let i = 0; i < 2400; i++) {
    const x = (i * 571) % 1024;
    const y = (i * 223 + i * i * 3) % 766;
    fill(i % 2 ? '#c7ccd11a' : '#00000025', x, y, i % 5 + 1, i % 3 + 1);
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
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function createWaterFleet(shadeTemplate?: THREE.Mesh) {
  const map = fleetAtlas();
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .79, metalness: .12 });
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
        if (kind > 1.5) {
          gl_FragColor = vec4(.058, .46, 1., air * (.6 + (kind - 2.5) * pulse));
        } else if (kind > .5) {
          gl_FragColor = vec4(1., .026, .009, min(1., lamp + air) * (.29 + .71 * brake));
        } else {
          gl_FragColor = vec4(1., .83, .57, min(1., lamp + air));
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

  function truck(tanker: boolean) {
    const root = new THREE.Group();
    root.name = tanker ? 'Tirana • water tanker' : 'Tirana • water service';
    const body: THREE.BufferGeometry[] = [], labels: THREE.BufferGeometry[] = [];
    const paint = tanker ? 0xd2d1c7 : 0x2d3135, trim = tanker ? 0x888981 : 0x46494a;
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
    }
    function box(tint: number, at: Point, size: Point, bevel = 0, angle?: Point) {
      part(bevel ? new RoundedBoxGeometry(...size, 1, bevel) : new THREE.BoxGeometry(...size), tint, at, angle);
    }
    function disk(tint: number, at: Point, r: number, depth: number, angle: Point, sides = 24) {
      part(new THREE.CylinderGeometry(r,r,depth,sides), tint, at, angle);
    }
    function sticker(at: Point, w: number, h: number, yaw: number, row: 'front'|'side'|'glass'|'plate'|'tape', pitch = 0) {
      const [u,v,width,height] = {
        front: [0,0,1024,184], side: [0,184,1024,200], glass: [0,384,1024,384],
        plate: [tanker ? 0 : 256,768,256,128], tape: [0,896,1024,128]
      }[row];
      const geo = new THREE.PlaneGeometry(w,h);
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
    box(rubber,[0,mid,front - .065],[.068,height - .06,.051],0,[lean,0,0]);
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
    // Fictional roof display. The lit stripe shortens as the tank empties.
    box(charcoal,[0,roof + .169,-1.98],[.98,.32,.86],.093);
    box(paint,[0,roof + .37,-2.03],[1.11,.285,.965],.115);
    box(navy,[0,roof + .373,-2.504],[.938,.17,.055],.026);
    for (const s of [-1,1]) {
      box(steel,[s * .465,roof + .22,-1.98],[.083,.332,.54],.03);
      box(navy,[s * .546,roof + .37,-2.03],[.03,.084,.586],.012);
    }
    const barZ = roofFront + .34;
    box(rubber,[0,roof + .068,barZ],[1.74,.077,.314],.032);
    box(steel,[0,roof + .167,barZ],[.43,.114,.259]);
    for (const [i,s] of [-1,1].entries()) {
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(.621,.127,.268,1,.043),beacons[i + (tanker ? 0 : 2)]);
      geometries.push(lamp.geometry);
      lamp.position.set(s * .534,roof + .171,barZ);
      lamps.push(lamp);
      root.add(lamp);
      box(steel,[s * .53,roof + .24,barZ],[.628,.018,.231]);
      box(rubber,[s * .43,sill + .135,windshield - .05],[.789,.028,.026],0,[0,0,s * .054]);
      box(rubber,[s * .415,sill + .134,windshield - .054],[.38,.025,.034],0,[0,0,-s * .34]);
      const doorZ = (roofFront + back) / 2 - .05;
      const doorW = back - roofFront - .29;
      box(rubber,[s * 1.052,mid,doorZ],[.054,height - .11,doorW],.026);
      sticker([s * 1.083,mid,doorZ],doorW - .08,height - .18,s * half,'glass');
      box(charcoal,[s * 1.088,mid,doorZ + .24],[.034,height - .14,.058]);
      box(trim,[s * 1.089,(sill + 1)/2,back - .18],[.018,sill - 1,.025]);
      box(rubber,[s * 1.107,sill - .115,back - .345],[.06,.061,.227],.027);
      for (const y of [mid - .144,mid + .144]) box(charcoal,[s * 1.14,y,windshield + .08],[.204,.039,.042]);
      box(charcoal,[s * 1.205,mid,windshield + .08],[.134,.408,.176],.045);
      box(steel,[s * 1.205,mid,windshield + .172],[.106,.346,.023]);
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
    box(0x434444,[0,.414,nose - .15],[1.924,.061,.079]);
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
      box(ice,[s * .805,.973,nose - .158],[.304,.133,.042],.019);
      box(amber,[s * 1.006,.969,nose - .159],[.067,.149,.042]);
      box(0x131517,[s * .832,.579,nose - .19],[.278,.116,.024]);
      box(0xa8a8a2,[s * .832,.58,nose - .205],[.207,.056,.014]);
      box(rubber,[s * .537,.576,nose - .189],[.13,.364,.084],.02);
      box(trim,[s * .537,.58,nose - .236],[.068,.118,.017]);
      for (const y of [1.363,1.674]) {
        for (const x of [.683,.953]) disk(charcoal,[s * x,y,nose - .108],.018,.014,[half,0,0],6);
      }
      for (const y of [1.196,1.245]) box(charcoal,[s * .831,y,nose - .074],[.345,.021,.031]);
      for (let i = 0; i < 5; i++) box(charcoal,[s * (.148 + .123 * i),1.55,nose - .11],[.104,.034,.02]);
      box(charcoal,[s * .466,sill - .024,nose - .05],[.924,.069,.12]);
    }

    if (tanker) {
      // Oval barrel with pressed end caps and stainless hoops.
      const axis: Point = [half,0,0];
      const barrel = (tint: number, z: number, length: number, scale: number) =>
        part(new THREE.CylinderGeometry(1,1,length,32).scale(1.065 * scale,1,.946 * scale),tint,[0,2.007,z],axis);
      box(trim,[0,1.041,1.073],[2.154,.159,4.127],.045);
      barrel(paint,1.079,3.91,1);
      for (const z of [-.866,3.024]) part(new THREE.SphereGeometry(1,24,12).scale(1.06,.937,.243),paint,[0,2.007,z]);
      for (const z of [-.79,-.501,2.68,2.955]) barrel(steel,z,.094,1.019);
      for (const z of [.237,1.818]) {
        disk(charcoal,[0,2.956,z],.301,.112,[0,0,0]);
        disk(steel,[0,3.026,z],.337,.041,[0,0,0]);
      }
      for (const s of [-1,1]) {
        box(navy,[s * 1.052,2.015,1.077],[.044,.586,3.051],.02);
        sticker([s * 1.08,2.014,1.077],2.884,.557,s * half,'side');
        box(red,[s * .983,1.621,1.077],[.044,.061,3.05]);
        for (const y of [2.94,3.104]) box(steel,[s * .557,y,1.08],[.034,.034,3.72]);
        for (const z of [-.76,.46,1.68,2.92]) box(steel,[s * .557,2.91,z],[.042,.422,.042]);
      }
      sticker([0,2,3.275],1.54,.32,0,'side');
    } else {
      // Compact rectangular body with twin ribbed service doors and roof rails.
      box(paint,[0,1.707,1.179],[2.184,1.52,3.618],.092);
      box(trim,[0,2.451,1.18],[2.181,.081,3.606],.036);
      for (let i=-3;i<=3;i++) box(charcoal,[i * .239,2.504,1.18],[.107,.035,3.37]);
      for (const s of [-1,1]) {
        box(steel,[s * 1.05,2.5,1.18],[.052,.073,3.496]);
        for (const z of [.328,2.044]) {
          box(rubber,[s * 1.088,1.585,z],[.04,1.015,1.627]);
          box(0x333e48,[s * 1.11,1.585,z],[.035,.958,1.551]);
          for (let i=0;i<6;i++) box(trim,[s * 1.137,1.153 + i * .076,z],[.015,.031,1.525]);
          box(steel,[s * 1.144,1.23,z],[.021,.056,.348]);
        }
        sticker([s * 1.145,1.889,1.175],3.38,.587,s * half,'side');
        box(ice,[s * 1.092,2.264,1.188],[.042,.06,3.463]);
        box(red,[s * 1.092,2.343,1.188],[.042,.064,3.463]);
        box(trim,[s * .519,1.65,2.99],[.98,1.249,.051]);
        box(charcoal,[s * .519,1.65,3.021],[.914,1.177,.022]);
        box(steel,[s * .092,1.402,3.062],[.051,.413,.08]);
      }
      sticker([0,1.929,3.056],1.93,.399,0,'side');
      sticker([0,1.139,3.056],1.94,.177,0,'tape');
    }
    box(charcoal,[0,.72,end - .102],[2.162,.493,.251],.069);
    sticker([0,.785,end + .03],2.014,.19,0,'tape');
    sticker([0,.563,end + .03],.55,.14,0,'plate');
    for (const s of [-1,1]) {
      box(red,[s * .788,.575,end + .027],[.324,.111,.037]);
      box(amber,[s * .971,.575,end + .027],[.082,.111,.037]);
    }

    const shell: THREE.Mesh[] = [];
    for (const [parts, material] of [[body, finish], [labels, decals]] as const) {
      const merged = mergeGeometries(parts)!;
      for (const part of parts) part.dispose();
      geometries.push(merged);
      const mesh = new THREE.Mesh(merged, material);
      mesh.receiveShadow = mesh.castShadow = true;
      shell.push(mesh);
      root.add(mesh);
    }
    roadParts.push({body:shell[0], decals:shell[1], wheels, lamps});
    const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
    centerZ.push(center.z);
    for (const mesh of root.children) mesh.position.z -= center.z;
    const stripe = new THREE.BoxGeometry(.834,.073,.013).translate(.417,0,0);
    geometries.push(stripe);
    const meter = new THREE.Mesh(stripe, glowBlue);
    meter.position.set(-.417,roof + .365,-2.539 - center.z);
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
      lens(side < 0 ? 3 : 2, side, [.534, roof + .171, barZ - .138], pi, 1.77);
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
    return mount;
  }
  const white = truck(true), black = truck(false);
  const surfaces = [createWetStreet(white, false), createWetStreet(black, true)];
  const runoff = [createRunoff(white, false), createRunoff(black, true)];
  const sprays = [createWindSpray(white, false, centerZ[0]), createWindSpray(black, true, centerZ[1])];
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
      if (piece === beams[i]) {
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
    if (shadeTemplate) {
      const shade = shadeTemplate.clone();
      shade.visible = true;
      shade.position.set(0, .035, 0);
      shade.rotation.set(0, 0, 0);
      shade.scale.set(1.77, 1, i ? 3.85 : 4.05);
      shade.updateMatrix();
      shade.matrixAutoUpdate = false;
      root.add(shade);
    }
    reserve.add(root);
    return {root, light, lamps, indicators};
  }
  const parked: ReturnType<typeof parkedVehicle>[] = [];
  const primary: (TankView | undefined)[] = [];
  return {
    white, black, reserve, roadParts: { white: roadParts[0], black: roadParts[1] },
    update(time: number, reducedMotion: boolean, pair: boolean, trucks: readonly TankView[], night = 0, showReserve = true, warningSource?: string, hazards?: readonly WaterCue[]) {
      if (disposed) return;
      primary[0] = primary[1] = undefined;
      reserve.visible = false;
      for (const root of reserve.children) root.visible = false;
      for (const tank of trucks) {
        const i = tank.model === 'white' ? 0 : 1;
        if (!tank.reserveUnit) { primary[i] = tank; continue; }
        if (!showReserve || tank.offStreet || tank.state === 'refill') continue;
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
        livery(i, bodies[i], tank?.colour, tank?.painted);
        condition(i, bodies[i], tank, reducedMotion);
        // Galleries have no live street cue. In play the stream only exists
        // while the identified primary truck and its own patch both exist.
        const flowing = tank?.state === 'flow' && !tank.offStreet && tank.water > 0;
        const wave = flowing ? hazards?.find(h => h.type === 'water' && h.source === tank.model && h.age >= 0) : undefined;
        const age = flowing && (!hazards || wave) ? tank.flowAge : -1;
        spray.update(time, reducedMotion, pair, age, wave);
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
        const roll = reducedMotion ? 0 : travel / .465;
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
