import * as THREE from 'three';
import { ballRadius, circleRadius, type createInteraction } from './interaction.mjs';

type State = ReturnType<typeof createInteraction>;
type Frame = { player: { x: number, z: number }, police: boolean, first?: boolean, yaw: number };
type Paint = CanvasRenderingContext2D;
const ink = '#17162d', cream = '#fff6dc', gold = '#ffcf48', mint = '#48f4c5';

function texture(paint: (c: Paint) => void, width = 256, height = width) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Six vinyl panels with a dark weld at the edge and two opposing number badges.
function vinyl(c: Paint) {
  const colors = ['#ff3049', gold, cream, '#ff3049', mint, cream];
  for (let i = 0; i < colors.length; i++) {
    const x = i * 512 / 6;
    c.fillStyle = colors[i];
    c.fillRect(x, 0, 87, 256);
    c.fillStyle = '#4f14234d';
    c.fillRect(x, 0, 2, 256);
    c.fillStyle = '#ffffff85';
    c.fillRect(x + 2, 0, 1.25, 256);
  }
  for (const y of [0, 243]) {
    c.fillStyle = ink;
    c.fillRect(0, y, 512, 13);
    c.fillStyle = gold;
    c.fillRect(0, y + 5, 512, 4);
  }
  c.textAlign = 'center';
  c.font = 'italic 900 44px system-ui, sans-serif';
  for (const x of [128, 384]) {
    c.beginPath();
    c.arc(x, 128, 39, 0, Math.PI * 2);
    c.fillStyle = ink;
    c.fill();
    c.strokeStyle = cream;
    c.lineWidth = 3;
    c.stroke();
    c.fillStyle = cream;
    c.fillText('27', x - 2, 144);
  }
}

function chalk(c: Paint) {
  c.translate(128, 128);
  c.fillStyle = '#172a3ba3';
  c.beginPath();
  c.arc(0, 0, 122, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 8;
  c.strokeStyle = mint;
  c.stroke();
  c.lineWidth = 3;
  c.strokeStyle = cream;
  c.setLineDash([13, 7]);
  c.beginPath();
  c.arc(0, 0, 108, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = cream;
  c.textAlign = 'center';
  c.font = '900 33px system-ui, sans-serif';
  c.fillText('BASHKË', 0, 13);
  c.fillStyle = mint;
  for (const sign of [1, -1]) {
    c.scale(1, sign);
    for (const y of [48, 70]) {
      c.beginPath();
      c.moveTo(0, y - 15);
      c.lineTo(-35, y);
      c.lineTo(-35, y + 12);
      c.lineTo(0, y - 3);
      c.lineTo(35, y + 12);
      c.lineTo(35, y);
      c.fill();
    }
  }
}

function shade(c: Paint) {
  const g = c.createRadialGradient(32, 32, 3, 32, 32, 32);
  g.addColorStop(0, '#151226b0');
  g.addColorStop(1, '#15122600');
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
}

// The ball, chalk, soft contact shadow and pulse persist across restarts.
// All coordinates here are in the existing street group's local frame.
export function createInteractionProps() {
  const group = new THREE.Group();
  group.name = 'Rrethi 27';
  const map = texture(vinyl, 512, 256);
  const sphere = new THREE.SphereGeometry(ballRadius, 36, 20);
  const { position, uv } = sphere.attributes;
  for (let i = 0; i < position.count; i++) {
    const seam = Math.cos(uv.getX(i) * Math.PI * 6) ** 12;
    const r = 1 - .026 * seam * Math.sin(uv.getY(i) * Math.PI);
    position.setXYZ(i, r * position.getX(i), r * position.getY(i), r * position.getZ(i));
  }
  sphere.computeVertexNormals();
  const ball = new THREE.Mesh(sphere, new THREE.MeshStandardMaterial({
    map, emissiveMap: map, emissive: 0x727272, roughness: .31
  }));
  const plane = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const print = { transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -3 };
  const pad = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ ...print, map: texture(chalk) }));
  pad.scale.setScalar(circleRadius);
  const shadow = new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ ...print, map: texture(shade, 64) }));
  const ring = new THREE.Mesh(new THREE.RingGeometry(.9, 1, 48).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ ...print, color: gold }));
  group.add(pad, shadow, ring, ball);
  const offset = new THREE.Vector3();

  function update(state: State, frame: Frame, calm: boolean, palm?: THREE.Vector3) {
    const { ball: b, phase, age, time } = state;
    const loose = phase === 'loose', airborne = phase === 'air', scored = phase === 'celebrate';
    ball.position.set(b.x, b.y, b.z);
    if (frame.first && (phase === 'equipped' || phase === 'passing')) {
      // The full body is hidden in this view. Keep the print off the
      // centreline and in frame at the default portrait field of view.
      const sin = Math.sin(frame.yaw), cos = Math.cos(frame.yaw);
      offset.set(.19 * cos + 1.05 * sin, 1.25, .19 * sin - 1.05 * cos);
      offset.x += frame.player.x;
      offset.z += frame.player.z;
      offset.sub(ball.position);
      ball.position.add(offset);
    } else if (!frame.police && palm && (phase === 'equipped' || phase === 'passing')) {
      // The authored hand clip can move while the player walks. Ease its
      // visual offset out when the fixed simulation takes over the ball.
      offset.copy(palm);
      offset.y += ballRadius * .72;
      offset.sub(ball.position);
      ball.position.add(offset);
    } else if (airborne && !calm && age < .13) {
      ball.position.addScaledVector(offset, 1 - THREE.MathUtils.smoothstep(age, 0, .13));
    } else offset.set(0, 0, 0);
    const roll = calm ? 0 : airborne ? age * 6 : loose ? Math.sin(time * 1.8) * .12 : 0;
    ball.rotation.set(-roll, frame.police ? Math.PI : 0, -.32);
    shadow.position.set(ball.position.x, .066, ball.position.z);
    shadow.scale.setScalar(.38 + ball.position.y * .11);
    shadow.material.opacity = 1 / (1 + ball.position.y * .68);
    shadow.visible = !state.carried;
    pad.visible = !loose;
    pad.position.set(state.pad.x, .062, state.pad.z);
    pad.rotation.y = Math.atan2(frame.player.x - state.pad.x, frame.player.z - state.pad.z);
    pad.material.opacity = state.ready || airborne || scored ? 1 : .64;
    ring.visible = loose || scored;
    if (ring.visible) {
      const wave = calm ? 0 : scored ? Math.min(age, 1) : .5 + .5 * Math.sin(time * 4);
      ring.position.set(loose ? b.x : state.pad.x, .074, loose ? b.z : state.pad.z);
      ring.scale.setScalar(loose ? .48 + wave * .09 : circleRadius + wave * 2.7);
      ring.material.opacity = loose ? .95 - wave * .22 : 1 - wave;
      ring.material.color.set(loose ? gold : mint);
    }
  }

  function dispose() {
    group.removeFromParent();
    group.clear();
    for (const geometry of [plane, sphere, ring.geometry]) geometry.dispose();
    for (const mesh of [ball, pad, shadow, ring]) {
      mesh.material.map?.dispose();
      mesh.material.dispose();
    }
  }

  return { group, update, dispose };
}
