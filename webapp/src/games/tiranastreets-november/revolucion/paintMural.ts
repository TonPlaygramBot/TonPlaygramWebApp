import * as THREE from 'three';
import { burstTime, paintColors, previewTime, slingDuration, type PaintSpot, type startNeon } from './neon.mjs';

const { sin, cos, PI } = Math;
const { smoothstep } = THREE.MathUtils;
type Canvas = CanvasRenderingContext2D;
const height = 512, width = height * 2;

// Poster coordinates range from -1 to 1 horizontally and -.5 to .5 vertically.
// Keep the centre mark readable until the bubble slides onto it.
export function paintBubble(x: number, y: number, age: number, still: boolean) {
  const contact = burstTime - .042;
  const offset = still ? 0 : 1 - smoothstep(age, previewTime, contact);
  return {
    x: x - Math.min(.17, x + .86) * offset,
    y: y - Math.min(.255, y + .36) * offset,
    size: still ? .098 : (.074 + .037 * offset) * smoothstep(age, 0, .16),
    compress: still ? 0 : smoothstep(age, contact, burstTime)
  };
}

function randomStream(seed: number) {
  return () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function dot(ctx: Canvas, x: number, y: number, radius: number, color: string) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * PI);
  ctx.fill();
}

// Original screen print of the Dajti ridge, the pyramid and the clock tower.
// Bake the paper grain and the older paint into a single backing layer.
function poster(ctx: Canvas) {
  const random = randomStream(27);
  const ink = '#152c3b', paper = '#f0e7d1', red = '#e94438';
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  dot(ctx, 788, 196, 130, red);
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    ctx.moveTo(0, height);
    for (let x = 0; x <= width; x += 16) {
      const ridge = 275 + 47 * band + 49 * sin(x / 167 + band) + 23 * sin(x / 48) + 14 * random();
      ctx.lineTo(x, ridge);
    }
    ctx.lineTo(width, height);
    ctx.fillStyle = ['#94c3ba', '#418391', '#265566'][band];
    ctx.fill();
  }
  ctx.fillStyle = ink;
  for (let x = 0; x < width; x += 33) {
    const y = 392 + 36 * random();
    ctx.fillRect(x, y, 34, height - y);
  }
  ctx.fillRect(130, 239, 53, 200);
  ctx.fillRect(120, 284, 73, 8);
  ctx.fillRect(675, 318, 82, 117);
  ctx.fillRect(835, 273, 56, 160);
  ctx.beginPath();
  ctx.moveTo(119, 240); ctx.lineTo(156, 170); ctx.lineTo(194, 240);
  ctx.moveTo(222, 427); ctx.lineTo(420, 290); ctx.lineTo(485, 290); ctx.lineTo(662, 427);
  ctx.fill();
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(452 + i * 9, 300); ctx.lineTo(452 + i * 53, 412);
    ctx.strokeStyle = paper; ctx.lineWidth = 6; ctx.stroke();
  }
  dot(ctx, 156, 262, 17, paper);
  ctx.lineWidth = 3; ctx.strokeStyle = ink;
  ctx.beginPath(); ctx.moveTo(156, 249); ctx.lineTo(156, 262); ctx.lineTo(166, 267); ctx.stroke();
  ctx.fillStyle = ink;
  ctx.font = '900 128px Arial, sans-serif';
  ctx.fillText('TIRANA', 48, 153, 505);
  ctx.fillStyle = paper;
  ctx.font = 'italic 900 156px Arial, sans-serif';
  ctx.fillText('27', 693, 242);
  ctx.fillStyle = paper;
  ctx.font = 'bold 27px monospace';
  ctx.fillText('Z Ë R I   I   R R U G Ë S', 49, 476);
  paintColors.forEach((color, i) => dot(ctx, 804 + i * 38, 465, 12, color));
  for (let i = 0; i < 14500; i++) {
    ctx.fillStyle = random() > .5 ? '#fff8dd38' : '#381c1723';
    ctx.fillRect(random() * width, random() * height, 1 + random() * 2, random() * 3);
  }
  ctx.lineWidth = 12; ctx.strokeStyle = ink; ctx.strokeRect(6, 6, width - 12, height - 12);
  ctx.lineWidth = 2; ctx.strokeStyle = paper; ctx.strokeRect(15, 15, width - 30, height - 30);
}

function splat(ctx: Canvas, spot: PaintSpot, age: number) {
  const random = randomStream(104729 * (spot.id + 1));
  const color = paintColors[spot.id % paintColors.length];
  const spread = 1 - Math.exp(-age * 19);
  ctx.save();
  ctx.translate(spot.u * width, spot.v * height);
  const blob = new Path2D();
  const radius = 34 + 47 * spread;
  // Uneven lobes join a wet centre, with a few longer, narrow streaks.
  const phase = random() * PI;
  for (let i = 0; i < 22; i++) {
    const a = phase + i * 2 * PI / 22;
    const outer = radius * (.9 + random() ** 3 * 1.58 * spread);
    const start = radius * (.74 + .28 * random());
    const x = cos(a), y = sin(a);
    const w = (4 + 11 * random()) * spread;
    blob.lineTo(x * start, y * start);
    blob.quadraticCurveTo(x * outer + y * w, y * outer - x * w, x * outer, y * outer);
    blob.quadraticCurveTo(x * outer - y * w, y * outer + x * w, cos(a + .17) * radius * .8, sin(a + .17) * radius * .8);
  }
  blob.closePath();
  // Gravity starts stretching the lower beads after the main flash.
  for (let i = 0; i < 6; i++) {
    const x = (-.63 + .25 * i + .055 * random()) * radius;
    const w = 2 + 4.5 * random();
    const end = 40 + (47 + random() * 133) * smoothstep(age, .06, .4 + random() * .41);
    blob.moveTo(x + w, 18);
    blob.lineTo(x + .51 * w, end);
    blob.arc(x, end, w, 0, PI);
    blob.lineTo(x - w, 18);
    blob.closePath();
  }
  ctx.lineJoin = 'round';
  ctx.lineWidth = 5; ctx.strokeStyle = '#180b283f'; ctx.stroke(blob);
  ctx.fillStyle = color; ctx.fill(blob);
  const sheen = ctx.createLinearGradient(0, -radius, 0, radius);
  sheen.addColorStop(0, '#ffffff60');
  sheen.addColorStop(.38, '#ffffff00');
  sheen.addColorStop(1, '#29062633');
  ctx.fillStyle = sheen; ctx.fill(blob);
  for (let i = 0; i < 83; i++) {
    const a = random() * 2 * PI;
    const r = (79 + 165 * random()) * (1 - Math.exp(-age * (8 + 12 * random())));
    const x = cos(a) * r, y = sin(a) * r * .86;
    const size = 1.3 + 9 * random() ** 3;
    dot(ctx, x, y + 1, size + .75, '#1e0b2744');
    dot(ctx, x, y, size, color);
    if (size > 4) dot(ctx, x - size * .27, y - size * .46, .2 * size, '#ffffff93');
  }
  ctx.lineCap = 'round';
  ctx.lineWidth = 5; ctx.strokeStyle = '#ffffff80';
  ctx.beginPath(); ctx.arc(0, 0, .64 * radius, 3.68, 4.23); ctx.stroke();
  ctx.restore();
}

function canvas() {
  const surface = document.createElement('canvas');
  surface.width = width;
  surface.height = height;
  return surface.getContext('2d')!;
}

// A silver finish that also reads in the city renderer without a reflection map.
// Use the view-space normal so the sky, paving and highlights stay distinct
// as the camera turns. A seam around the shell shows the paint colour.
function paintMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { paint: { value: new THREE.Color() }, pulse: { value: 0 } },
    toneMapped: false,
    vertexShader: `
      varying vec3 n, eye;
      varying float band;
      void main() {
        vec4 p = modelViewMatrix * vec4(position, 1.);
        eye = -p.xyz;
        n = normalMatrix * normal;
        band = normal.y;
        gl_Position = projectionMatrix * p;
      }`,
    fragmentShader: `
      varying vec3 n, eye;
      varying float band;
      uniform vec3 paint;
      uniform float pulse;
      void main() {
        vec3 v = normalize(eye), m = normalize(n);
        vec3 r = reflect(-v, m);
        float edge = pow(1. - max(0., dot(m, v)), 2.);
        float y = r.y + .12 * r.x;
        vec3 sky = mix(vec3(.96,.99,1.), vec3(.132,.23,.37), smoothstep(.1,.96,y));
        vec3 road = mix(vec3(.015,.022,.042), vec3(.4,.36,.32), smoothstep(.18,.97,-y));
        vec3 metal = mix(road, sky, smoothstep(.02,.16,y));
        float window = smoothstep(.71,.8,abs(r.x)) * (1. - smoothstep(.43,.69,abs(y)));
        metal *= 1. - window * .65;
        metal += 1.4 * pow(max(0.,dot(r,normalize(vec3(-.52,.79,.37)))),22.);
        metal += vec3(.28,.39,.53) * edge;
        float inset = 1. - smoothstep(.13,.27,abs(band));
        metal = mix(metal, paint, .93*inset);
        gl_FragColor = vec4(metal + paint * pulse * (.18 + edge + inset),1.);
        #include <colorspace_fragment>
      }`
  });
}

export function createPaintMural() {
  const group = new THREE.Group();
  group.name = 'Tirana 27 · Bojë';
  group.visible = false;
  const old = canvas(), current = canvas();
  const map = new THREE.CanvasTexture(current.canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.minFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(2, 1),
    new THREE.MeshBasicMaterial({ map, transparent: true, toneMapped: false, fog: false }));
  const orb = new THREE.Mesh(new THREE.SphereGeometry(1, 36, 24), paintMaterial());
  group.add(paper, orb);
  let previous: PaintSpot | undefined;
  let frame = -2;

  function update(n: ReturnType<typeof startNeon>, camera: THREE.PerspectiveCamera, first: boolean, still: boolean) {
    const age = n.slingAge;
    group.visible = age >= 0 && age < slingDuration;
    if (!group.visible) return;
    const paint = n.spot;
    const elapsed = age - burstTime;
    if (previous !== paint) {
      // Reuse dry paint across taps. Rebuild if the oldest mark has expired
      // or a new mission has replaced the paint history.
      if (previous && previous.id + 1 === paint.id && n.marks[0]?.id === 0) {
        splat(old, previous, 1);
      } else {
        poster(old);
        for (const mark of n.marks) if (mark.id !== paint.id) splat(old, mark, 1);
      }
      frame = -2;
      previous = paint;
    }

    const next = elapsed < 0 ? -1 : still ? 20 : Math.min(20, Math.floor(elapsed * 24));
    if (next !== frame) {
      current.drawImage(old.canvas, 0, 0);
      if (next >= 0) splat(current, paint, next / 24);
      map.needsUpdate = true;
      frame = next;
    }

    // The entire composition lives on the poster. Sliding it beneath the
    // centre mark never selects anything in the street scene.
    const depth = 1.18;
    const span = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    const scale = span * Math.min(first ? .39 : .3, .42 * camera.aspect);
    const x = 2 * (paint.u - .5), y = .5 - paint.v;
    group.scale.setScalar(scale);
    group.quaternion.copy(camera.quaternion);
    group.position.set(first ? -x * scale : 0, first ? -y * scale : span * .185, -depth)
      .applyQuaternion(group.quaternion).add(camera.position);
    paper.material.opacity = smoothstep(age, 0, .14) * smoothstep(slingDuration - age, 0, .16);
    orb.visible = elapsed < 0;
    if (orb.visible) {
      const bubble = paintBubble(x, y, age, still);
      const { compress, size } = bubble;
      const thickness = size * (1 - compress * .84);
      orb.position.set(bubble.x, bubble.y, thickness);
      orb.scale.set(size * (1 + .29 * compress), size * (1 + .29 * compress), thickness);
      orb.rotation.z = -.31;
      orb.material.uniforms.paint.value.set(paintColors[paint.id % paintColors.length]);
      orb.material.uniforms.pulse.value = compress;
    }
  }

  function dispose() {
    group.removeFromParent();
    group.clear();
    map.dispose();
    for (const mesh of [paper, orb]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
  return { group, update, dispose };
}
