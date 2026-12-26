import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export function arenaTableMetrics(field) {
  const rail = field.w * 0.066;
  return {
    rail,
    outerWidth: field.w + 2 * rail,
    outerLength: field.h + 2 * rail,
    floorY: -field.w * 0.56
  };
}

// One texel-space conversion keeps physical circles and holes round even
// when the existing decal atlas and the simulation field have different ratios.
export function rinkDecalMetrics(field, width, height) {
  const yPerX = (field.w / field.h) * (height / width);
  const columnPitch = width / 47;
  return { yPerX, columnPitch, rowPitch: columnPitch * yPerX };
}

// Authored TonPlayGram geometry. The deck is Y=0; rail and goal interior
// faces are aligned to the exact lines the fixed-step simulation uses.
export function buildAirHockeyArenaTable(field, goalMaterial) {
  const group = new THREE.Group();
  group.name = 'air-hockey-tonplaygram-table';
  const { w, h, goalW } = field;
  const { rail, outerWidth, outerLength, floorY } = arenaTableMetrics(field);
  const carbon = new THREE.MeshStandardMaterial({ color: 0x142433, roughness: 0.47, metalness: 0.28 });
  const frame = new THREE.MeshStandardMaterial({ color: 0x203b50, roughness: 0.36, metalness: 0.38 });
  const bumper = new THREE.MeshStandardMaterial({ color: 0x151c28, roughness: 0.72 });
  const trim = new THREE.MeshStandardMaterial({ color: 0xf2c581, roughness: 0.33, metalness: 0.36 });
  const shadow = new THREE.MeshStandardMaterial({ color: 0x091321, roughness: 0.86 });
  const north = new THREE.MeshStandardMaterial({ color: 0x4ec9ef, emissive: 0x077eaa, emissiveIntensity: 0.72 });
  const south = new THREE.MeshStandardMaterial({ color: 0xffa68e, emissive: 0xad3122, emissiveIntensity: 0.56 });
  const rink = new THREE.MeshStandardMaterial({ color: 0xe2e8ec, roughness: 0.46 });
  const ownedMaterials = [carbon, frame, bumper, trim, shadow, north, south, rink];
  const boxes = new Map();
  function box(name, width, height, length, radius, x, y, z, material) {
    const bevel = Math.max(0, Math.min(radius, width * 0.45, height * 0.45, length * 0.45));
    const key = [width, height, length, bevel].join(',');
    if (!boxes.has(key)) boxes.set(key, bevel
      ? new RoundedBoxGeometry(width, height, length, 2, bevel)
      : new THREE.BoxGeometry(width, height, length));
    const mesh = new THREE.Mesh(boxes.get(key), material);
    mesh.name = name;
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  let decal = null;
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = 1536;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const W = canvas.width, H = canvas.height;
      const base = ctx.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#c6dce7');
      base.addColorStop(0.17, '#e0e8ed');
      base.addColorStop(0.5, '#eef1ef');
      base.addColorStop(0.83, '#eee5df');
      base.addColorStop(1, '#e9d4ca');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, W, H);
      const { yPerX, columnPitch, rowPitch } = rinkDecalMetrics(field, W, H);
      const circle = (x, y, r) => ctx.ellipse(x, y, r, r * yPerX, 0, 0, Math.PI * 2);
      // Hairline edge gasket sits inside the painted court, not in the
      // collision mesh. It softens the perfectly white deck/bumper edge.
      ctx.strokeStyle = '#273d5680';
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, W - 6, H - 6);
      ctx.lineWidth = 6;
      for (const [home, ink] of [[false, '#1a5777'], [true, '#994e43']]) {
        const edge = home ? H : 0, direction = home ? -1 : 1;
        ctx.strokeStyle = ink;
        ctx.strokeRect(23, home ? H / 2 + 15 : 23, W - 46, H / 2 - 38);
        ctx.beginPath();
        ctx.ellipse(W / 2, edge, 174, 139, 0, 0, Math.PI * 2);
        ctx.stroke();
        for (const x of [W * .24, W * .76]) {
          ctx.beginPath();
          circle(x, edge + 292 * direction, 39);
          ctx.stroke();
          ctx.fillStyle = ink;
          ctx.fillRect(x - 4, edge + 292 * direction - 4, 8, 8);
        }
      }
      ctx.strokeStyle = '#275165';
      ctx.beginPath();
      ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
      ctx.fillStyle = '#e3ecec';
      ctx.beginPath(); circle(W / 2, H / 2, 119); ctx.fill(); ctx.stroke();
      ctx.beginPath(); circle(W / 2, H / 2, 109); ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = '#193d50';
      ctx.font = '800 58px sans-serif';
      ctx.fillText('TPG', W / 2, H / 2 + 7);
      ctx.font = '700 19px sans-serif';
      ctx.fillText('AIR HOCKEY', W / 2, H / 2 + 43);
      ctx.font = '800 26px sans-serif';
      ctx.fillText('TONPLAYGRAM ARENA', W / 2, 178);
      ctx.save(); ctx.translate(W / 2, H - 178); ctx.rotate(Math.PI);
      ctx.fillText('TONPLAYGRAM ARENA', 0, 0); ctx.restore();

      // A regular matrix of recessed air outlets across the full laminate,
      // including over the painted lines. Bake recessed rim + bore in the
      // existing decal (no added meshes, shaders, texture or runtime updates).
      for (const [ink, r, offset] of [
        ['#ffffff6b', 2.05, 0.35],
        ['#34536842', 1.55, -0.2],
        ['#20384962', 0.88, 0]
      ]) {
        ctx.fillStyle = ink;
        ctx.beginPath();
        for (let y = rowPitch / 2; y < H - 4; y += rowPitch) {
          for (let x = columnPitch / 2; x < W - 4; x += columnPitch) {
            ctx.moveTo(x + r, y + offset);
            circle(x, y + offset, r);
          }
        }
        ctx.fill();
      }
      decal = new THREE.CanvasTexture(canvas);
      decal.colorSpace = THREE.SRGBColorSpace;
      decal.anisotropy = 4;
      rink.map = decal;
    }
  }
  const deck = new THREE.Mesh(new THREE.PlaneGeometry(w, h), rink);
  deck.name = 'air-hockey-playing-plane';
  deck.rotation.x = -Math.PI / 2;
  group.add(deck);
  box('rounded main chassis', outerWidth, 6.4, outerLength, 1.45, 0, -3.32, 0, carbon);
  box('lower chassis', outerWidth - 1.6, 2.8, outerLength - 2.3, 1.15, 0, -7.15, 0, shadow);
  for (const side of [-1, 1]) {
    const x = side * (w / 2 + rail / 2);
    box('outer side rail', rail, 2.8, outerLength, 0.68, x, 1.12, 0, frame);
    box('inner side bumper', 0.42, 1.2, h, 0.04, side * (w / 2 + 0.21), 0.59, 0, bumper);
    box('side satin inlay', 0.26, 0.12, h * 0.88, 0.04, x, 2.56, 0, trim);
    for (const end of [-1, 1]) {
      const zone = end < 0 ? north : south;
      const stop = (outerWidth - goalW) / 2;
      const stopX = side * (goalW / 2 + stop / 2);
      const stopZ = end * (h / 2 + rail / 2);
      box('goal shoulder', stop, 2.8, rail, 0.63, stopX, 1.12, stopZ, frame);
      box('inner end bumper', (w - goalW) / 2, 1.2, 0.42, 0.04,
        side * (w + goalW) / 4, 0.59, end * (h / 2 + 0.21), bumper);
      box('color-coded end cap', stop * 0.78, 0.14, 0.62, 0.05, stopX, 2.56, stopZ, zone);
      box('goal collar', 0.85, 2.88, rail + 0.14, 0.34, side * (goalW / 2 + 0.425), 1.15, stopZ, trim);
      const legZ = end * h * 0.322;
      const legX = side * w * 0.33;
      const leg = box('angled cabinet support', w * 0.105, -floorY - 7.4, rail * 2.1, 1.1,
        legX, (floorY - 7.4) / 2 + 0.5, legZ, frame);
      leg.rotation.z = side * -0.09;
      box('rubber foot', w * 0.19, 1.5, rail * 2.9, 0.62, legX, floorY + 0.75, legZ, bumper);
      box('cabinet side light', 0.45, 0.54, h * 0.32, 0.19,
        side * (outerWidth / 2 - 0.06), -3.6, end * h * 0.25, zone);
    }
  }
  for (const end of [-1, 1]) {
    const zone = end < 0 ? north : south;
    box('dark goal return bed', goalW, 0.3, rail * 0.92, 0.09, 0, 0.06, end * (h / 2 + rail * .46), shadow);
    box('dark goal return back', goalW, 1.26, rail * 0.36, 0.16, 0, 0.28, end * (h / 2 + rail * .86), shadow);
    box('goal target strip', goalW * .87, 0.17, 0.47, 0.06, 0, 0.2, end * (h / 2 + rail * .61), goalMaterial);
    box('goal apron', goalW * 1.45, 1.8, 0.48, 0.16, 0, -3.24, end * (outerLength / 2 - .12), frame);
    box('goal apron light', goalW * 0.52, 0.24, 0.49, 0.08, 0, -3.24, end * (outerLength / 2 + .08), zone);
  }
  return {
    group, floorY, outerWidth, outerLength,
    dispose() {
      deck.geometry.dispose();
      for (const geometry of boxes.values()) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      decal?.dispose();
      group.removeFromParent();
    }
  };
}

export function buildAirHockeyArenaPieces(malletRadius, puckRadius, player, opponent, puckMaterial) {
  const gripHeight = malletRadius * 0.94;
  const knobRadius = malletRadius * 0.45;
  const r = malletRadius;
  const malletGeometry = new THREE.LatheGeometry([
    [0, 0], [r * .88, 0], [r, r * .052], [r, r * .115], [r * .91, r * .18],
    [r * .63, r * .20], [r * .46, r * .25], [r * .36, r * .38], [r * .34, r * .63],
    [knobRadius, r * .74], [knobRadius, r * .84], [r * .39, gripHeight], [0, gripHeight]
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const stripe = new THREE.MeshStandardMaterial({ color: 0xe0b982, roughness: 0.32, metalness: .45 });
  const ring = new THREE.TorusGeometry(r * .85, r * .021, 6, 32);
  for (const [group, material] of [[player[0], player[1]], [opponent[0], opponent[1]]]) {
    group.add(new THREE.Mesh(malletGeometry, material));
    const accent = new THREE.Mesh(ring, stripe);
    accent.rotation.x = -Math.PI / 2;
    accent.position.y = r * 0.19;
    group.add(accent);
  }
  const p = puckRadius;
  const puckGeometry = new THREE.LatheGeometry([
    [0, 0], [p * .86, 0], [p, p * .045], [p, p * .23], [p * .85, p * .29], [0, p * .29]
  ].map(([x, y]) => new THREE.Vector2(x, y)), 32);
  const puck = new THREE.Mesh(puckGeometry, puckMaterial);
  const top = new THREE.Mesh(new THREE.RingGeometry(p * .49, p * .59, 32), stripe);
  top.rotation.x = -Math.PI / 2;
  top.position.y = p * .296;
  const puckGroup = new THREE.Group();
  puckGroup.add(puck, top);
  return {
    puckGroup, knobRadius, gripHeight,
    dispose() { [malletGeometry, ring, puckGeometry, top.geometry, stripe].forEach((resource) => resource.dispose()); }
  };
}
