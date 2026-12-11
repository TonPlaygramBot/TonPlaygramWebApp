import * as THREE from 'three';
import { createWetStreet } from './wetStreet';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { createFountain } from './fountainEffect';
import { fountainPoint } from './fountain.mjs';

const pi = Math.PI, half = pi / 2;
const rubber = 0x14171c, steel = 0x9daab5, charcoal = 0x242d37, navy = 0x0d3b88;
const ice = 0xf3f8ff, red = 0xee2336, amber = 0xff9b18;
type Point = [number, number, number];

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
  fill('#103c8b', 0, 0, 1024, 384);
  fill('#eb1a34', 0, 166, 1024, 16);
  text('POLICIA', 512, 89, 925, 174);
  text('POLICIA', 472, 294, 548, 124);
  text('UJË', 888, 296, 156, 94, '#85f0ff');
  fill('#82ddff', 778, 230, 6, 118);
  // Stylised water service badge.
  c.fillStyle = '#ec2432';
  c.fill(new Path2D('M31 218 H165 V291 Q164 348 98 372 Q31 348 31 291 Z'));
  c.fillStyle = '#fff';
  c.fill(new Path2D('M98 231 Q168 319 98 339 Q28 319 98 231'));
  for (let i = 0; i < 32; i++) fill('#f6fcff', i * 32, 187 + i % 2 * 16, 32, 16);
  const glass = c.createLinearGradient(0, 384, 0, 768);
  glass.addColorStop(0, '#1b2837');
  glass.addColorStop(.13, '#55768b');
  glass.addColorStop(.57, '#263b4a');
  glass.addColorStop(.62, '#162732');
  glass.addColorStop(1, '#09121c');
  c.fillStyle = glass;
  c.fillRect(0, 384, 1024, 384);
  c.fillStyle = '#d0e6ff23';
  c.fill(new Path2D('M93 385 H415 L90 768 H0 V503 Z M451 385 H497 L172 768 H126 Z M903 385 H1024 V452 L741 768 H582 Z'));
  fill('#101720', 0, 764, 1024, 4);
  for (let i = 0; i < 2; i++) {
    const x = i * 512;
    fill('#f2f3ed', x, 768, 512, 128);
    fill('#1256a2', x, 768, 51, 128);
    text('AL', x + 25, 853, 44, 32);
    text(i ? 'UJ 028' : 'UJ 017', x + 279, 837, 409, 99, '#111826');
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

export function createWaterFleet() {
  const map = fleetAtlas();
  const finish = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .56, metalness: .19 });
  const decals = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  // A warm lens and a softer halo share a plane. Match the two pools of
  // reflected light on the paving without adding per-vehicle point lights.
  const headlights = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 lens;
      void main() {
        lens = uv * 2. - 1.;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      varying vec2 lens;
      void main() {
        float r2 = dot(lens, lens);
        float lamp = 1. - smoothstep(.05, .086, max(abs(lens.x) * .32, abs(lens.y) * .73));
        float air = .41 * exp(-6.5 * r2) + .17 * exp(-32. * r2);
        gl_FragColor = vec4(1., .83, .57, min(1., lamp + air));
        #include <colorspace_fragment>
      }`
  });
  const beacons = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x178dff, toneMapped: false }));
  const geometries: THREE.BufferGeometry[] = [];

  function truck(tanker: boolean) {
    const root = new THREE.Group();
    root.name = tanker ? 'Tirana • water tanker' : 'Tirana • water service';
    const body: THREE.BufferGeometry[] = [], labels: THREE.BufferGeometry[] = [];
    const paint = tanker ? 0xeff3f5 : 0x1a222c, trim = tanker ? 0xbecbd6 : 0x424e5a;
    const nose = tanker ? -3.28 : -3.09, end = tanker ? 3.28 : 3.09;
    const sill = tanker ? 1.84 : 1.49, roof = tanker ? 2.96 : 2.37;
    const windshield = tanker ? nose + .045 : nose + .68;
    const lean = tanker ? .16 : .32, back = tanker ? -1.15 : -.7;

    function part(g: THREE.BufferGeometry, tint: number, [x,y,z]: Point, [rx,ry,rz]: Point = [0,0,0]) {
      const geo = g.index ? g.toNonIndexed() : g;
      geo.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
      const color = new THREE.Color(tint);
      const rgb = new Float32Array(geo.getAttribute('position').count * 3);
      for (let i = 0; i < rgb.length; i += 3) color.toArray(rgb, i);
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
        plate: [tanker ? 0 : 512,768,512,128], tape: [0,896,1024,128]
      }[row];
      const geo = new THREE.PlaneGeometry(w,h);
      const uv = geo.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) uv.setXY(i,
        (u + 4 + uv.getX(i) * (width - 8)) / 1024,
        1 - (v + 4 + (1 - uv.getY(i)) * (height - 8)) / 1024);
      labels.push(geo.rotateY(yaw).rotateX(pitch).translate(...at));
    }

    // Frame rails, steps, exposed tanks, tyres and machined hub details.
    box(rubber, [0,.69,0], [1.74,.42,end * 2]);
    const axles = tanker ? [-2.21,1.04,2.32] : [-2.09,2.04];
    for (const z of axles) {
      disk(charcoal,[0,.465,z],.138,2,[0,0,half],12);
      for (const s of [-1,1]) {
        const axis: Point = [0,0,half];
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
        box(charcoal,[s * 1.015,.986,z],[.32,.102,1.16],.045);
        for (const d of [-1,1]) box(charcoal,[s * 1.014,.815,z + .531 * d],[.32,.41,.093],0,[d * .37,0,0]);
        box(rubber,[s * 1.01,.42,z + .595],[.31,.43,.04]);
      }
    }
    for (const s of [-1,1]) {
      const z = tanker ? -.55 : -.12;
      box(trim,[s * .915,.66,z],[.38,.488,tanker ? 1.52 : 2.18],.085);
      for (const y of [.5,.73]) box(steel,[s * 1.124,y,z],[.055,.082,tanker ? 1.58 : 2.22]);
      for (const d of [-1,1]) box(charcoal,[s * 1.108,.67,z + d * .49],[.05,.45,.07]);
    }

    // A raked glasshouse and cab-over nose on the tanker, short hood on the van.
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
    part(cabin,paint,[0,sill + height/2,(back + front)/2]);
    const mid = sill + height/2;
    box(rubber,[0,mid,front - .013],[1.989,height / Math.cos(lean) - .04,.05],.023,[lean,0,0]);
    sticker([0,mid,front - .041],1.91,height / Math.cos(lean) - .11,pi,'glass',lean);
    const roofFront = front + height * Math.tan(lean)/2 - .082;
    box(paint,[0,roof - .05,(roofFront + back)/2],[2.112,.176,back - roofFront + .085],.069);
    box(charcoal,[0,roof - .137,roofFront - .02],[2.05,.058,.164]);
    box(trim,[0,roof + .044,back - .45],[.91,.079,.62],.034);
    const barZ = roofFront + .34;
    box(rubber,[0,roof + .068,barZ],[1.74,.077,.314],.032);
    box(steel,[0,roof + .167,barZ],[.43,.114,.259]);
    for (const [i,s] of [-1,1].entries()) {
      const lamp = new THREE.Mesh(new RoundedBoxGeometry(.621,.127,.268,1,.043),beacons[i]);
      geometries.push(lamp.geometry);
      lamp.position.set(s * .534,roof + .171,barZ);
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
      sticker([s * 1.093,1.282,doorZ],1.25,.275,s * half,'side');
    }

    // Recessed grille, alternating bars, lamp clusters and plate surrounds.
    box(charcoal,[0,.616,nose + .016],[2.193,.423,.321],.063);
    box(paint,[0,.936,nose + .15],[2.155,.438,.514],.046);
    box(rubber,[0,tanker ? .929 : .861,nose - .124],[1.169,tanker ? .693 : .557,.074],.032);
    for (let n=0;n<(tanker ? 6 : 5);n++) box(n===4 ? steel : trim,[0,.685 + n * .096,nose - .167],[1.113,.03,.016]);
    sticker([0,.48,nose - .16],.558,.141,pi,'plate');
    const bannerY = tanker ? 1.54 : 1.34;
    box(navy,[0,bannerY,nose - .035],[2.076,.337,.084],.034);
    sticker([0,bannerY,nose - .082],1.74,.314,pi,'front');
    for (const s of [-1,1]) {
      box(charcoal,[s * .837,.94,nose - .11],[.448,.306,.074],.033);
      box(ice,[s * .805,.973,nose - .158],[.304,.133,.042],.019);
      box(amber,[s * 1.006,.969,nose - .159],[.067,.149,.042]);
      box(ice,[s * .832,.611,nose - .148],[.254,.067,.032]);
    }

    if (tanker) {
      // Oval barrel with pressed end caps and stainless hoops.
      const axis: Point = [half,0,0];
      const barrel = (tint: number, z: number, length: number, scale: number) =>
        part(new THREE.CylinderGeometry(1,1,length,32).scale(1.065 * scale,1,.946 * scale),tint,[0,2.007,z],axis);
      box(trim,[0,1.041,1.073],[2.154,.159,4.127],.045);
      barrel(ice,1.079,3.91,1);
      for (const z of [-.866,3.024]) part(new THREE.SphereGeometry(1,24,12).scale(1.06,.937,.243),ice,[0,2.007,z]);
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

    for (const [parts, material] of [[body, finish], [labels, decals]] as const) {
      const merged = mergeGeometries(parts)!;
      for (const part of parts) part.dispose();
      geometries.push(merged);
      const mesh = new THREE.Mesh(merged, material);
      mesh.receiveShadow = mesh.castShadow = true;
      root.add(mesh);
    }
    const center = new THREE.Box3().setFromObject(root).getCenter(new THREE.Vector3());
    for (const mesh of root.children) mesh.position.z -= center.z;
    const lenses = [-1, 1].map(side => new THREE.PlaneGeometry(1.32, 1.32).rotateY(pi)
      .translate(side * .805, .973, nose - .187 - center.z));
    const glow = mergeGeometries(lenses)!;
    for (const plane of lenses) plane.dispose();
    geometries.push(glow);
    root.add(new THREE.Mesh(glow, headlights));
    // A fixed upward-facing overflow on the tank roof.
    const lip = fountainPoint(0, 1, !tanker);
    const base = new THREE.CylinderGeometry(.208, .317, .55, 20);
    const rim = new THREE.TorusGeometry(.179, .058, 8, 24).rotateX(half).translate(0, .275, 0);
    const collar = mergeGeometries([base, rim])!;
    base.dispose();
    rim.dispose();
    geometries.push(collar);
    const fountain = new THREE.Mesh(collar, roofTrim);
    fountain.position.set(0, lip.y - .275, lip.z);
    root.add(fountain);
    return root;
  }
  const roofTrim = new THREE.MeshStandardMaterial({color: 0x5484a4, metalness: .4, roughness: .28});
  const white = truck(true), black = truck(false);
  const surfaces = [createWetStreet(white, false), createWetStreet(black, true)];
  const fountains = [createFountain(white, false), createFountain(black, true)];
  return {
    white, black,
    update(time: number, reducedMotion: boolean) {
      for (const fountain of fountains) fountain.update(time, reducedMotion);
      for (const surface of surfaces) surface.update(time, reducedMotion);
      const glow = reducedMotion ? 0 : Math.sin(time * 5);
      beacons[0].color.setRGB(.026, .35 + .25 * glow, 1);
      beacons[1].color.setRGB(.026, .35 - .25 * glow, 1);
    },
    dispose() {
      for (const fountain of fountains) fountain.dispose();
      for (const surface of surfaces) surface.dispose();
      roofTrim.dispose();
      white.removeFromParent();
      black.removeFromParent();
      for (const g of geometries) g.dispose();
      for (const m of [finish, decals, headlights, ...beacons]) m.dispose();
      map.dispose();
    }
  };
}
