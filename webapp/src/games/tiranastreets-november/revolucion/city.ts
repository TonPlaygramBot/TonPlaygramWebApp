import * as THREE from 'three';
import {drawEagle} from './cast';

// Compressed stage sets, in metres. Keep the central 18 m clear for the march.
const halfPi = Math.PI / 2;

function paint(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

// One repeating surface for paving joints, wear, paper scraps and pools of lamplight.
function surface(stage: number, random: () => number) {
  const plaza = stage === 0 || stage === 3;
  const map = paint(1024, 512, ctx => {
    const width = 1024;
    ctx.fillStyle = plaza ? '#655966' : '#454453';
    ctx.fillRect(0, 0, width, 512);
    if (plaza) {
      const tiles = stage === 0 ? ['#ae9696','#b79f9e','#ac9b9d','#ab9496'] : ['#808193','#8c8896','#898595'];
      for (let y = 0; y < 512; y += 64) {
        for (let x = 0; x < width; x += 64) {
          ctx.fillStyle = tiles[Math.floor(random() * tiles.length)];
          ctx.fillRect(x, y, 63, 63);
        }
      }
    } else {
      for (const x of [0, 1]) {
        ctx.save();
        ctx.translate(x * width, 0);
        ctx.scale(1 - 2 * x, 1);
        for (const lane of [120, 210, 385]) {
          const shade = ctx.createLinearGradient(lane - 40, 0, lane + 40, 0);
          shade.addColorStop(0, 'transparent');
          shade.addColorStop(.5, '#2f2f461c');
          shade.addColorStop(1, 'transparent');
          ctx.fillStyle = shade;
          ctx.fillRect(lane - 40, 0, 80, 512);
        }
        ctx.fillStyle = stage === 4 ? '#ba4954' : '#d39d59';
        ctx.fillRect(47, 0, 9, 512);
        ctx.fillRect(65, 0, 4, 512);
        ctx.fillStyle = '#ded4c980';
        ctx.fillRect(265, 0, 8, 154);
        ctx.fillRect(265, 256, 8, 154);
        ctx.fillRect(501, 0, 5, 512);
        ctx.restore();
      }
    }
    for (const x of [0, width]) {
      const light = ctx.createRadialGradient(x, 256, 6, x, 256, 280);
      light.addColorStop(0, '#ffc98583');
      light.addColorStop(1, '#ffbd7200');
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, width, 512);
    }
    // The sun is on the left. Bake the long low shadows instead of a shadow map.
    ctx.fillStyle = '#2f26402e';
    ctx.beginPath();
    for (const offset of [0, -512]) {
      if (stage !== 0) {
        ctx.moveTo(0, 258 + offset);
        ctx.lineTo(326, 426 + offset);
        ctx.lineTo(326, 417 + offset);
        ctx.lineTo(0, 249 + offset);
        ctx.rect(319, 410 + offset, 26, 27);
      }
      if (stage !== 2) {
        for (const [x,y,r] of [[46, 524, 100], [138, 566, 98], [98, 477, 82]]) {
          ctx.moveTo(x+r, y + offset);
          ctx.arc(x, y + offset, r, 0, Math.PI * 2);
        }
      }
    }
    ctx.fill();
    for (let i = 0; i < 14000; i++) {
      ctx.fillStyle = random() > .48 ? '#ffeac513' : '#3529431f';
      ctx.fillRect(random() * width, random() * 512, 1 + random() * 5, 2);
    }
    for (let i = 0; i < 26; i++) {
      ctx.save();
      ctx.translate(random() * width, random() * 512);
      ctx.rotate(random() * Math.PI);
      ctx.fillStyle = random() > .18 ? '#ffe5cd9c' : '#cc3645';
      ctx.fillRect(0, 0, 4 + random() * 8, 8);
      ctx.restore();
    }
  });
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.y = 16;
  map.anisotropy = 4;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(20, 160), new THREE.MeshLambertMaterial({map}));
  mesh.rotation.x = -halfPi;
  mesh.position.z = -60;
  return mesh;
}

// Original stylised double-headed eagle motif on red street pennants.
function flag() {
  return paint(192, 256, ctx => {
    ctx.fillStyle = '#ea152d';
    ctx.fillRect(0, 0, 192, 256);
    ctx.translate(96, 122);
    ctx.scale(.78, .78);
    drawEagle(ctx);
  });
}

export function createCity(stage: number): THREE.Group {
  const city = new THREE.Group();
  let seed = stage + 27;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  city.add(surface(stage, random));

  // Share a geometry and a draw call for every repeated shape, including the lights.
  function batch(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const instances: {matrix: THREE.Matrix4, color: THREE.Color}[] = [];
    const transform = new THREE.Object3D();
    function add(color: number, x: number, y: number, z: number,
      w: number, h: number, d: number, rx = 0, ry = 0, rz = 0) {
      transform.position.set(x, y, z);
      transform.scale.set(w, h, d);
      transform.rotation.set(rx, ry, rz);
      transform.updateMatrix();
      instances.push({matrix: transform.matrix.clone(), color: new THREE.Color(color)});
    }
    function finish() {
      if (!instances.length) {
        geometry.dispose();
        material.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(geometry, material, instances.length);
      instances.forEach(({matrix, color}, i) => {
        mesh.setMatrixAt(i, matrix);
        mesh.setColorAt(i, color);
      });
      city.add(mesh);
    }
    return {add, finish};
  }
  const blocks = batch(new THREE.BoxGeometry(), new THREE.MeshLambertMaterial());
  const lights = batch(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
  const posts = batch(new THREE.CylinderGeometry(.5, .5, 1, 12), new THREE.MeshLambertMaterial());
  const crowns = batch(new THREE.DodecahedronGeometry(.5), new THREE.MeshLambertMaterial());
  const flags = batch(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({map: flag(), side: THREE.DoubleSide}));
  const falloff = paint(64, 64, ctx => {
    const spot = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    spot.addColorStop(0, '#ffffffaa');
    spot.addColorStop(.4, '#ffffff50');
    spot.addColorStop(1, '#ffffff00');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, 64, 64);
  });
  const glows = batch(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial({
    map: falloff, transparent: true, depthWrite: false
  }));
  const box = blocks.add, lit = lights.add, post = posts.add, leaves = crowns.add;
  const stone = 0xf7d3ad, iron = 0x333049, glass = 0x344467, cream = 0xffdda0;

  function lamp(side: number, z: number) {
    const x = side * 10.3;
    post(iron, x, 3, z, .13, 6, .13);
    post(iron, x, .6, z, .32, 1.2, .32);
    box(iron, x, 5.9, z, 1.95, .12, .13);
    box(iron, x - side * .67, 5.84, z, 1.42, .05, .05, 0, -side * .23);
    for (const arm of [-.81, .81]) {
      box(iron, x + arm, 6.6, z, .56, .13, .56);
      lit(0xffe3aa, x + arm, 6.23, z, .4, .6, .4);
      glows.add(0xffca7d, x + arm, 6.23, z + .26, 2.38, 2.38, 1);
    }
    flags.add(0xffffff, x - side * .67, 4.72, z, 1.26, 2.24, 1, 0, -side * .23);
  }

  function tree(x: number, z: number) {
    const size = 3.3 + random() * 2;
    box(0x796774, x, .23, z, 2.7, .46, 2.8);
    glows.add(0x362637, x, .11, z, 6.6, 5.4, 1, -halfPi);
    box(0x3d514b, x, .49, z, 2.45, .08, 2.55);
    post(0x583d42, x, 2.4, z, .42, 4.6, .42);
    leaves(0x295656, x, 4.8, z, size, size * .82, size, 0, random());
    leaves(0x648558, x + .68, 5.6, z + .31, size * .78, size * .75, size, 0, random());
    leaves(0x92a962, x - 1.3, 5.2, z - .24, size * .7, size * .74, size * .8, 0, random());
  }

  function office(side: number, z: number, i: number) {
    const paint = [0xeda565, 0xb95648, 0xeec397, 0x96a9ab, 0xd88460][(i + stage) % 5];
    const floors = 2 + Math.floor(random() * 4);
    const h = 4 + 3.25 * floors;
    box(paint, side * 22, h / 2, z, 12, h, 14);
    box(stone, side * 22, h, z, 12.6, .48, 14.4);
    lit(i % 2 ? 0xa47466 : glass, side * 16, 1.75, z, .2, 3.5, 13.5);
    box(stone, side * 15.6, 3.56, z, 1.64, .25, 14);
    lit(cream, side * 14.8, 3.4, z, .12, .14, 13.4);
    if (i % 3 !== 1) {
      for (let n = -7; n <= 7; n++) {
        box(n % 2 ? stone : i % 2 ? 0x20706b : 0xb72b37,
          side * 15.1, 3, z + n * .8, 1.9, .25, .8, 0, 0, side * .34);
      }
    }
    for (let j = -2; j <= 2; j++) {
      const along = z + j * 2.72;
      box(stone, side * 15.8, 1.8, along, .4, 3.6, .42);
      for (let n = 0; n < floors; n++) {
        const y = 5.54 + 3.25 * n;
        lit(random() < .35 ? cream : glass, side * 16, y, along, .14, 1.85, 1.32);
        box(stone, side * 15.86, y - 1, along, .4, .18, 1.67);
        lit(random() < .3 ? cream : glass, side * 22 + j * 2.3, y, z + 7, 1.15, 1.74, .15);
      }
    }
  }

  function square() {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 8; i++) {
        const z = -4 - i * 10;
        box(0xcfad97, side * 13, .34, z, 4, .72, 9.16);
        for (let j = -2; j <= 2; j++) {
          leaves(j % 2 ? 0x436e4c : 0x628355, side * 11.94, .86, z + j * 1.72, 2, 1.42, 2.36);
        }
      }
    }
    // The clock tower and the domed roof and slender minaret of Et'hem Bey.
    const tower = -7;
    box(0xdda96e, tower, 9, -93, 4.3, 18, 4.3);
    for (const dx of [-2, 2]) box(stone, tower + dx, 9, -90.84, .38, 18, .25);
    for (const y of [3, 7, 11, 15]) box(iron, tower, y, -90.82, .68, 1.48, .15);
    box(stone, tower, 19.4, -93, 4.8, 4.8, 4.8);
    for (const y of [16.92, 21.8]) box(0xffe8c7, tower, y, -93, 5.28, .48, 5.28);
    const face = new THREE.Mesh(new THREE.CircleGeometry(1.74, 32), new THREE.MeshBasicMaterial({color: 0xffefd4}));
    face.position.set(tower, 19.4, -90.5);
    city.add(face);
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      box(iron, tower + Math.sin(a) * 1.44, 19.4 + Math.cos(a) * 1.44, -90.46, .11, .3, .1, 0, 0, -a);
    }
    box(iron, tower + .38, 19.7, -90.36, 1.14, .16, .12, 0, 0, .65);
    box(iron, tower - .26, 19.94, -90.32, .15, 1.46, .12, 0, 0, .45);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.85, 3.7, 4), new THREE.MeshLambertMaterial({color: glass}));
    cap.rotation.y = Math.PI / 4;
    cap.position.set(tower, 23.84, -93);
    city.add(cap);
    box(stone, 5, 5.6, -96, 13.5, 11.2, 13.5);
    for (const dx of [-4, 0, 4]) {
      for (const y of [3, 8.7]) box(glass, 5 + dx, y, -89.19, 1.3, 2.7, .22);
    }
    box(0xad684e, 5, 5.6, -88, 16, .72, 5.6);
    for (let i = -3; i <= 3; i++) post(stone, 5 + i * 2.5, 2.77, -86, .45, 5.54, .45);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(6.26, 24, 10, 0, Math.PI * 2, 0, halfPi),
      new THREE.MeshLambertMaterial({color: 0x6d8c91, flatShading: true}));
    dome.position.set(5, 11.2, -96);
    city.add(dome);
    post(cream, 5, 17.72, -96, .14, 1.9, .14);
    post(stone, 13, 11.5, -95, 1.97, 23, 1.97);
    for (const y of [5, 16.8, 17.52]) post(0xcca382, 13, y, -95, 3.9, .57, 3.9);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.36, 6.4, 12), new THREE.MeshLambertMaterial({color: 0x6d8c91}));
    spire.position.set(13, 26, -95);
    city.add(spire);
  }

  function pyramid() {
    // A flight of white stairways fans out from the flat top over the glazing.
    const apex = new THREE.Vector3(0, 18, -109);
    const glassRoof = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 31, 18, 18),
      new THREE.MeshLambertMaterial({color: 0x57758b, flatShading: true}));
    glassRoof.position.set(0, 9, apex.z);
    city.add(glassRoof);
    for (let i = -8; i <= 8; i++) {
      const angle = i * Math.PI / 16;
      for (let j = 0; j < 40; j++) {
        const r = 4.3 + j * .67;
        box(0xfff3e6, r * Math.sin(angle), apex.y - j * .45, apex.z + r * Math.cos(angle),
          .96 + j * .058, .68, .87, 0, angle);
      }
    }
    for (const s of [-1, 1]) {
      box(s > 0 ? 0xf6b83a : 0x30bda5, 14 * s, 6.6, -89, 8, 5, 7);
      box(glass, 14 * s, 6.6, -85.48, 6.75, 3.62, .18);
      box(s > 0 ? 0xe34f55 : 0x9182c2, 12 * s, 2.2, -77, 6, 4.4, 8);
      box(glass, 12 * s, 2.2, -73, 5, 3.4, .15);
    }
  }

  function government() {
    const white = 0xffedcf;
    box(white, 0, 9, -100, 66, 18, 16);
    for (let i = -10; i <= 10; i++) {
      const x = i * 3.1;
      box(0xe2bc92, x, 9, -91.68, .7, 17.8, .72);
      for (let y = 3; y < 16; y += 4) lit(random() < .35 ? cream : glass, x + 1.55, y, -91.92, 1.56, 2.68, .24);
    }
    box(white, 0, 8, -90, 16.5, 16, 5);
    box(iron, 0, 4.46, -87.36, 11.4, 8.8, .3);
    for (const x of [-4.4, -2.2, 0, 2.2, 4.4]) lit(cream, x, 5, -87.14, 1.5, 5, .35);
    box(white, 0, 9.42, -86, 13.46, 1.28, 5.4);
    for (let i = 0; i < 8; i++) box(stone, 0, i * .17, -83 - i * .52, 15, .26, 1.8);
    flags.add(0xffffff, 0, 13.26, -87.36, 3.14, 4.32, 1);
    for (const x of [-10.86, 10.86]) {
      lit(0xea152d, x, 10.55, -91, 2.84, 13, .04);
      flags.add(0xffffff, x, 10.55, -90.95, 2.84, 4, 1);
    }
    const sign = paint(512, 64, ctx => {
      ctx.fillStyle = '#433b4b';
      ctx.font = 'bold 52px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KRYEMINISTRIA', 256, 55);
    });
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.2), new THREE.MeshBasicMaterial({map: sign, transparent: true}));
    plaque.position.set(0, 9.42, -83.24);
    city.add(plaque);
  }

  function bridge() {
    box(0x546781, 0, -2.57, -34, 180, .2, 78);
    for (const side of [-1, 1]) {
      box(0x726783, side * 11.6, -1.6, -34, 3.5, 3.4, 78);
      for (const h of [.4, 1.05]) box(stone, side * 11.24, h, -34, .44, .2, 78);
      for (let z = -73; z <= 5; z += 1.5) post(stone, side * 11.24, .66, z, .26, .94, .26);
      for (let i = 0; i < 110; i++) {
        lit(i % 4 ? 0x7d7993 : cream, side * (13 + random() * 38), -2.45, 5 - random() * 78,
          random() * 3 + .35, .02, .13);
      }
      for (let i = 0; i < 10; i++) tree(side * (17 + i * 5), -75 + random() * 2);
    }
  }

  // A low civic colonnade anchors the end of the avenue and the far bank.
  function colonnade() {
    box(stage === 2 ? 0x759592 : 0xbe6957, 0, 6.5, -100, 48, 13, 12);
    box(glass, 0, 5, -93.8, 20, 10, 1);
    for (let i = -3; i <= 3; i++) {
      lit(cream, i * 2.5, 4.92, -93.26, 1.56, 7.66, .16);
    }
    for (let i = -4; i < 4; i++) box(stone, i * 2.5 + 1.25, 5, -91, .75, 10, .75);
    for (const y of [1, 10]) box(stone, 0, y, -92, 21, .6, 4.2);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) tree(side * (12 + i * 4), -89);
      flags.add(0xffffff, side * 11.5, 7.6, -93, 2.4, 6.56, 1);
    }
  }

  for (const side of [-1, 1]) {
    for (let i = 0; i < 8; i++) {
      const z = 6 - i * 15;
      if ((stage !== 2 || z < -74) && (stage !== 3 || z > -65)) office(side, z, i);
    }
    if (stage !== 2) box(0xa69799, side * 13, -.09, -48, 6, .38, 126);
    for (let z = 5; z > -85; z -= 10) {
      if (stage === 3 && z < -65) continue;
      if (stage !== 0 || z % 20 === -15) lamp(side, z);
      if (stage !== 2) tree(side * 12.8, z - 4);
    }
  }
  if (stage === 2) {
    box(0x927e8c, 0, -1.78, -105, 172, 3.5, 64);
    box(0x927e8c, 0, -1.78, 13, 172, 3.5, 16);
  } else box(0x927e8c, 0, -.28, -60, 172, .5, 160);
  if (stage === 0) square();
  if (stage === 1 || stage === 2) colonnade();
  if (stage === 2) bridge();
  if (stage === 3) pyramid();
  if (stage === 4) government();
  if (stage === 1 || stage === 4) {
    for (const z of [-13, -49, -70]) {
      for (let i = -10; i <= 10; i++) box(0xcac3c8, i * .9, .006, z, .48, .012, 3.6);
    }
  }
  // Staggered city skyline above the main landmark.
  for (let i = -5; i <= 5; i++) {
    const h = 9 + random() * (Math.abs(i) < 2 ? 10 : 31);
    const x = 13 * i, z = -114 - random() * 11;
    box(0x5f617f, x, h / 2, z, 12, h, 10);
    for (let y = 3; y < h; y += 3.2) {
      box(0xafa1a8, x, y, z, 12.1, .45, 10.5);
      lit(random() < .4 ? cream : 0x494564, x + random() * 6 - 3, y - 1, z + 5, 3.2, 1.06, .15);
    }
  }
  for (const group of [blocks, lights, posts, crowns, flags, glows]) group.finish();
  return city;
}
