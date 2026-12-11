import * as THREE from 'three';

const tau = Math.PI * 2;

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

// Soft vertical reflections baked into a tiny studio cube. Phong samples the
// six faces directly, without a transmission render pass or a PMREM bake.
function reflections() {
  const faces = Array.from({length: 6}, (_, face) => {
    const c = surface(128, 128);
    const sky = c.createLinearGradient(0, 0, 0, 128);
    sky.addColorStop(0, '#476879');
    sky.addColorStop(.4, '#0e1619');
    sky.addColorStop(.52, '#080b0c');
    sky.addColorStop(1, '#3c3624');
    const overhead = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    overhead.addColorStop(0, '#698793');
    overhead.addColorStop(1, '#476879');
    c.fillStyle = face === 2 ? overhead : face === 3 ? '#3c3624' : sky;
    c.fillRect(0, 0, 128, 128);
    if (face !== 2 && face !== 3) {
      const x = [34, 83, 0, 0, 101, 22][face];
      const strip = c.createLinearGradient(x - 20, 0, x + 24, 0);
      strip.addColorStop(0, '#cfefff00');
      strip.addColorStop(.44, '#d7faff77');
      strip.addColorStop(.56, '#e9fdffdd');
      strip.addColorStop(.58, '#cfefff00');
      c.fillStyle = strip;
      c.fillRect(x - 20, 0, 44, 128);
      c.fillStyle = '#fffdeec7';
      c.fillRect(x + 9, 0, 2, 128);
      const feather = c.createLinearGradient(0, 0, 0, 128);
      feather.addColorStop(0, '#476879');
      feather.addColorStop(.22, '#47687900');
      feather.addColorStop(.74, '#3c362400');
      feather.addColorStop(1, '#3c3624');
      c.fillStyle = feather;
      c.fillRect(0, 0, 128, 128);
    }
    return c.canvas;
  });
  const map = new THREE.CubeTexture(faces);
  map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

function paperLabel() {
  const c = surface(1024, 512);
  const cream = '#ffedbf', copper = '#bf6524', ink = '#082d28';
  c.fillStyle = cream;
  c.fillRect(0, 0, 1024, 512);
  for (const y of [0, 490]) {
    c.fillStyle = ink;
    c.fillRect(0, y, 1024, 22);
    c.fillStyle = copper;
    c.fillRect(0, y + 8, 1024, 6);
    c.fillRect(0, y ? 480 : 29, 1024, 3);
  }
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  // Thin copper rules and lozenges mark the side panels between the badges.
  c.fillStyle = copper;
  for (const x of [256, 768]) {
    c.fillRect(x - 1, 61, 2, 143);
    c.fillRect(x - 1, 308, 2, 143);
    for (const y of [226, 256, 286]) {
      c.save();
      c.translate(x, y);
      c.rotate(Math.PI / 4);
      const size = y === 256 ? 16 : 8;
      c.fillRect(-size / 2, -size / 2, size, size);
      c.restore();
    }
  }
  function title(label: string, y: number, size: number, width: number) {
    c.font = '900 ' + size + 'px sans-serif';
    c.fillText(label, 0, y, width);
  }
  // Repeat the badge on the reverse. The texture seam passes through its centre.
  for (const x of [0, 512, 1024]) {
    c.save();
    c.translate(x, 0);
    c.fillStyle = ink;
    title('TIRANA', 88, 77, 332);
    c.fillStyle = copper;
    for (const s of [-1, 1]) {
      c.fillRect(s * 125 - 46, 404, 92, 5);
      c.fillRect(s * 120 - 30, 415, 60, 2);
    }
    c.save();
    c.translate(0, 241);
    for (let i = 0; i < 40; ++i) {
      c.rotate(tau / 40);
      c.fillRect(-1.5, i % 2 ? 107 : 109, 3, i % 2 ? 8 : 15);
    }
    c.beginPath();
    c.arc(0, 0, 105, 0, tau);
    c.fill();
    c.fillStyle = ink;
    c.beginPath();
    c.arc(0, 0, 99, 0, tau);
    c.fill();
    // A printed, two-colour flame motif.
    c.fillStyle = '#ff5414';
    c.fill(new Path2D('M-14 -90 C3 -26 -63 -35 -43 10 Q-63 4 -62 -24 C-105 54 -41 88 0 88 C65 88 94 14 53 -36 Q54 -9 35 -8 Q47 -58 -14 -90Z'));
    c.fillStyle = '#ffcc3d';
    c.fill(new Path2D('M5 -34 Q7 -10 -23 15 Q-64 54 -7 81 Q50 68 46 11 Q27 35 19 25 Q29 1 5 -34Z'));
    c.fillStyle = cream;
    c.fill(new Path2D('M-3 24 Q-32 53 -7 74 Q16 66 -3 24Z'));
    c.restore();
    c.fillStyle = ink;
    title('27', 407, 87, 141);
    c.fillStyle = copper;
    title('S O D A', 464, 22, 140);
    c.restore();
  }
  // Deterministic paper flecks and ink wear.
  for (let i = 1; i <= 6400; i++) {
    c.fillStyle = i % 3 ? '#49180719' : '#fff8d136';
    c.fillRect((i * 677) % 1024, (Math.imul(i, i * 13) >>> 5) % 512, 1 + i % 3, 1);
  }
  const map = new THREE.CanvasTexture(c.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.wrapS = THREE.RepeatWrapping;
  return map;
}

/** Decorative, sealed Tirana 27 soda. Dimensions in metres, label facing +Z. */
export function createGlassArt(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · soda';
  const envMap = reflections();

  // Work in millimetres for the moulded base, twin rings and shoulder profile.
  function lathe(profile: number[][], slices: number) {
    return new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r * .001, y * .001)), slices, -Math.PI);
  }
  function mesh(geometry: THREE.BufferGeometry, material: THREE.Material) {
    const layer = new THREE.Mesh(geometry, material);
    layer.castShadow = layer.receiveShadow = true;
    group.add(layer);
  }

  const profile = [
    [0,7],[24,5],[31,0],[35,0],[38,1],[39.7,4],[40,9],[40,13],[39,15],[39,18],
    [39.8,20],[39.8,22],[39,24],[38.7,36],[38.7,158],[39.5,162],[39.5,165],[38.7,167],
    [38.3,172],[37,178],[35,184],[31,191],[26,197],[22,203],[19,210],[17.3,218],
    [16.5,228],[15,257],[14.7,273],[15,276],[17.5,278],[17.5,281],[15,283],
    [15,286],[17,288],[17,294],[0,294]
  ];
  const glass = lathe(profile, 48);
  const tints = new THREE.BufferAttribute(new Float32Array(glass.attributes.position.count * 3), 3);
  const green = new THREE.Color();
  for (let i = 0; i < tints.count; ++i) {
    const y = profile[i % profile.length][1];
    const angle = Math.floor(i / profile.length) * tau / 48;
    const thick = y < 5 || y === 15 || y === 24 || y === 167 || y === 283;
    green.setHex(thick ? 0x041b10 : y < 14 || y > 257 ? 0x37933a : 0x075531);
    green.multiplyScalar(.48 + .47 * Math.sin(angle * 3 + .8) ** 2);
    tints.setXYZ(i, green.r, green.g, green.b);
  }
  glass.setAttribute('color', tints);
  mesh(glass, new THREE.MeshPhongMaterial({
    vertexColors: true, envMap, combine: THREE.AddOperation, reflectivity: .52,
    shininess: 92, specular: 0xb4d9cb
  }));
  mesh(lathe([[39,36],[39,158]], 48), new THREE.MeshStandardMaterial({
    map: paperLabel(), roughness: .8
  }));

  // Folded edge of the metal crown, with 21 flutes tapering into a raised rim.
  const rim = [[15,289],[18.3,288],[18.3,290],[17,296],[16,299],[14,300],[12,299.4],[0,299.4]];
  const cap = lathe(rim, 84);
  const positions = cap.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const fold = Math.sin(Math.floor(i / rim.length) * Math.PI / 2);
    const k = Math.max(0, (297 - rim[i % rim.length][1]) / 9);
    const scale = 1 + .069 * fold * k;
    positions.setXYZ(i, positions.getX(i) * scale, positions.getY(i) - .00072 * fold * k, positions.getZ(i) * scale);
  }
  cap.computeVertexNormals();
  mesh(cap, new THREE.MeshPhongMaterial({
    color: 0xe48c18, specular: 0xfff0be, shininess: 44,
    envMap, combine: THREE.AddOperation, reflectivity: .54
  }));
  return group;
}
