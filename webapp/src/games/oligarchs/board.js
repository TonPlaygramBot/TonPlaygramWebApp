import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FIELDS, GROUPS, SEATS } from './fields.mjs';

const STEP = 0.15,
  TOP = 0.055;
export const STEP_MS = 180;
function grid(i) {
  const t = i % 8;
  return [
    [8 - t, 8],
    [0, 8 - t],
    [t, 0],
    [8, t]
  ][Math.floor(i / 8)];
}
// The map is north-up on every device. Only the seats rotate for online play.
export function tilePosition(i) {
  const [x, z] = grid(i);
  return new T.Vector3((x - 4) * STEP, TOP, (z - 4) * STEP);
}
const gold = '#efc577';
function emblem(c, key) {
  // Engraved pictograms, drawn once into the board's mipmapped print.
  const strokes = {
    flag: 'M-20 29V-29H23L11 -14L23 1H-20',
    paper: 'M-29 -21H26V22H-29Z M-17 -9H-4V5H-17Z M6 -9H16M6 2H16M-17 13H16',
    wave: 'M-30 3Q-21 -7 -10 3T10 3T30 3 M-30 18Q-21 8 -10 18T10 18T30 18 M-11 -11A13 13 0 1 1 13 -11',
    hammer: 'M-28 27H9M-21 18H2M-26 -7L-7 -27L10 -10L-9 10Z M-9 -10L25 24',
    scales: 'M-25 -17H25M0 -28V25M-16 25H16 M-20 -16L-30 6H-10ZM20 -16L10 6H30Z',
    bank: 'M-31 -11L0 -28L31 -11ZM-20 -2V16M0 -2V16M20 -2V16M-29 25H29',
    anchor: 'M0 -5A11 11 0 1 0 -1 -5M0 -5V25M-25 3Q-24 25 0 25T25 3M-11 -1H11',
    palm: 'M-25 24H25M-5 24Q4 10 0 -11Q-15 -29 -28 -5Q-14 -9 0 -11Q14 -30 27 -8L0 -11Q14 -7 16 5M0 -11Q-18 -6 -17 6',
    bus: 'M-23 -24H23V17H-23ZM-23 0H23M-11 9H-9M9 9H11M-15 17V25M15 17V25',
    bridge: 'M-31 10H31M-18 23V-20Q0 11 18 -20V23M-30 -2L-18 -20M18 -20L30 -2',
    fuel: 'M-26 23H10M-20 22V-25H3V22M-20 -4H3M3 4Q15 1 15 12T26 12V-12L16 -22',
    factory: 'M-29 24V-3L-9 -14V-3L8 -14V-3L14 -27H24L29 24ZM-18 9H-12M-2 9H4M14 9H20',
    store: 'M-22 0V25H22V0M-29 0H29L20 -22H-20ZM0 0V23M-11 -21L-14 -1M11 -21L14 -1',
    hotel: 'M-26 22V-22H26V22M0 22V9M-13 -11V0M0 -11V0M13 -11V0M-31 23H31',
    building: 'M-28 26V-9H-7V26M-6 26V-24H23V26M4 -11H12M4 0H12M4 11H12M-31 26H31',
    highrise: 'M-30 25H30M-26 25V-8H-10V24M-10 20V-26L12 -18V25M22 25V0H12M0 -9V15'
  };
  c.lineJoin = 'round';
  c.lineCap = 'round';
  c.lineWidth = 5;
  c.stroke(new Path2D(strokes[key]));
}
function printBoard(low) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = low ? 1536 : 2048;
  const c = canvas.getContext('2d');
  c.scale(canvas.width / 1800, canvas.height / 1800);
  const base = c.createRadialGradient(870, 720, 40, 900, 900, 1000);
  base.addColorStop(0, '#196359');
  base.addColorStop(0.72, '#063934');
  base.addColorStop(1, '#041b21');
  c.fillStyle = base;
  c.fillRect(0, 0, 1800, 1800);
  const line = (style, d, width = 3) => {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.stroke(new Path2D(d));
  };
  const label = (text, x, y, font, color, max = 1700) => {
    c.fillStyle = color;
    c.font = font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(text, x, y, max);
  };
  c.save();
  c.translate(900, 900);
  for (let n = 0; n < 144; n++) {
    line('#ffffff10', 'M0 250L0 665', 3);
    c.rotate(Math.PI / 72);
  }
  const ink = c.createLinearGradient(0, -150, 0, 57);
  ink.addColorStop(0, '#ffe9aa');
  ink.addColorStop(0.58, '#fff9db');
  ink.addColorStop(1, '#e7a749');
  // Original city skyline, rising sun, mountain ridges and guilloche borders.
  c.fillStyle = '#dba250';
  c.beginPath();
  c.arc(0, -212, 135, Math.PI, Math.PI * 2);
  c.fill();
  for (let y = -303; y < -190; y += 15) line('#142333', 'M-140 ' + y + 'h280', 3);
  for (const sign of [1, -1]) {
    c.save();
    c.scale(sign, 1);
    const peaks = new Path2D('M0 -190L115 -278L170 -238L244 -318L311 -267L350 -299L475 -190Z');
    c.fillStyle = '#182637';
    c.fill(peaks);
    c.strokeStyle = gold;
    c.stroke(peaks);
    line(gold, 'M244 -318L221 -253L256 -273L277 -248M0 -190H475', 4);
    c.restore();
  }
  for (let j = -7; j <= 7; j++) {
    const x = j * 46 - 18,
      h = 32 + Math.sin(j * 14) ** 2 * 76 + (j === 2 ? 45 : 0);
    c.fillStyle = '#101d27';
    c.fillRect(x, -190 - h, 36, h);
    c.strokeStyle = gold;
    c.lineWidth = 3;
    c.strokeRect(x, -190 - h, 36, h);
    c.fillStyle = gold;
    for (let y = 11; y < h - 6; y += 15) for (const n of [7, 21]) c.fillRect(x + n, -190 - y, 7, 6);
  }
  label('OLIGARCHS', 0, -63, 'bold 188px Georgia,serif', '#061e20', 976);
  label('OLIGARCHS', 0, -74, 'bold 188px Georgia,serif', ink, 976);
  label('S H Q I P Ë R I', 0, 56, 'bold 65px Georgia,serif', gold);
  line(gold, 'M-512 56H-251M251 56H512 M-520 56l12 -11l12 11l-12 11ZM520 56l-12 -11l-12 11l12 11Z', 4);
  // A gilt dice well and paired contract / news seals on the baize.
  for (const [x, icon, tint] of [[-345, 'paper', '#154468'], [345, 'hammer', '#942d3c']]) {
    c.save();
    c.translate(x, 270);
    c.rotate(x < 0 ? -0.1 : 0.1);
    c.fillStyle = '#031816';
    c.fillRect(-90, -115, 196, 261);
    c.fillStyle = '#f3dfaf';
    c.fillRect(-98, -125, 196, 258);
    c.fillStyle = tint;
    c.fillRect(-92, -119, 184, 232);
    c.strokeStyle = gold;
    c.lineWidth = 4;
    c.strokeRect(-81, -108, 162, 210);
    c.rotate(Math.PI / 4);
    c.strokeRect(-52, -52, 104, 104);
    c.rotate(-Math.PI / 4);
    c.scale(1.35, 1.35);
    emblem(c, icon);
    c.restore();
  }
  for (const r of [109, 122]) {
    c.beginPath();
    c.arc(0, 214, r, 0, 2 * Math.PI);
    c.lineWidth = 4;
    c.strokeStyle = '#efc57799';
    c.stroke();
  }
  for (let i = 0; i < 4; i++) {
    line('#c99954', 'M-680 -680H680M-658 -530V-658H-530M-635 -544L-544 -635', 5);
    line('#87643c', 'M-609 -600H-589V-580H-609Z', 6);
    // Link rolls from Astiri, Kontrolli, Qendra or Hetimi across two intermediate lots.
    line(gold, 'M400 700V601L345 546H188 M12 546H-145L-200 601V688M-224 651L-200 688L-176 651', 9);
    label('−40', 100, 550, 'bold 65px Arial', gold);
    c.rotate(Math.PI / 2);
  }
  c.restore();
  for (const f of FIELDS) {
    const [x, z] = grid(f.index);
    const civic = {
      start: ['#09604c', '+120'], event: ['#1d5079', 'KARTË'], audit: ['#942d3c', 'AUDIT'],
      tender: ['#643452', 'TENDER'], bank: ['#785020', 'BONUS']
    }[f.type];
    const color = f.group ? GROUPS[f.group][1] : gold;
    c.save();
    c.translate(x * 200 + 100, z * 200 + 100);
    const enamel = c.createLinearGradient(0, -98, 0, 98);
    enamel.addColorStop(0, civic ? civic[0] : '#fffdf2');
    enamel.addColorStop(0.85, civic ? civic[0] : '#f8e9c9');
    enamel.addColorStop(1, civic ? '#261e22' : '#ba9867');
    c.fillStyle = enamel;
    c.fillRect(-99, -99, 198, 198);
    c.strokeStyle = civic ? gold : '#97763f';
    c.lineWidth = 4;
    c.strokeRect(-91, -91, 182, 182);
    if (!civic) {
      c.fillStyle = color;
      c.fillRect(-89, -89, 178, 59);
    }
    c.save();
    c.translate(0, -58);
    c.scale(0.83, 0.83);
    c.strokeStyle = civic ? gold : '#112634';
    emblem(c, f.icon);
    c.restore();
    label(f.name, 0, 3, 'bold 50px Arial', civic ? '#fff9e7' : '#101f27', 169);
    label(f.price || civic[1], 0, 60, 'bold 52px Arial', civic ? gold : '#304451', 163);
    c.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = low ? 4 : 8;
  return texture;
}
function tokenAt(index, s) {
  const p = tilePosition(index);
  return p.add(new T.Vector3(s % 2 ? 0.034 : -0.034, 0.001, s > 1 ? 0.034 : -0.034));
}
// Map each bevelled tile to its own square of the common print. Batch the
// geometry once so 32 tiles and the central felt cost a single draw call.
function inlay() {
  const square = new RoundedBoxGeometry(0.146, 0.015, 0.146, 1, 0.004);
  const parts = FIELDS.map(({ index }) => {
    const p = tilePosition(index);
    return square.clone().translate(p.x, p.y - 0.0075, p.z);
  });
  parts.push(new T.PlaneGeometry(1.05, 1.05).toNonIndexed().rotateX(-Math.PI / 2).translate(0, 0.045, 0));
  const geometry = mergeGeometries(parts);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / 1.35, 0.5 - position.getZ(i) / 1.35);
  }
  return geometry;
}

export function buildBoard(scene, { low }) {
  const root = new T.Group();
  root.name = 'OLIGARCHS • Shqipëri';
  scene.add(root);
  const print = printBoard(low);
  const brass = new T.MeshStandardMaterial({ color: 0xe4ac54, metalness: 0.48, roughness: 0.27 });
  function put(geo, mat, y) {
    const object = new T.Mesh(geo, mat);
    object.position.y = y;
    root.add(object);
    return object;
  }
  const walnut = new T.MeshStandardMaterial({ color: 0x512818, roughness: 0.41 });
  put(new RoundedBoxGeometry(1.376, 0.011, 1.376, 1, 0.004), brass, 0.006);
  put(new RoundedBoxGeometry(1.38, 0.029, 1.38, 2, 0.008), walnut, 0.022);
  put(new RoundedBoxGeometry(1.378, 0.011, 1.378, 1, 0.004), brass, 0.037);
  put(inlay(), new T.MeshStandardMaterial({ map: print, roughness: 0.72 }), 0);
  // Bridge the narrow seams for touch without treating a side wall as a tap.
  const touchPlane = new T.Plane(new T.Vector3(0, 1, 0), -TOP);
  const touch = new T.Vector3();
  const geo = new T.LatheGeometry(
    [
      [0, 0],
      [0.025, 0],
      [0.027, 0.005],
      [0.025, 0.011],
      [0.018, 0.014],
      [0.012, 0.029],
      [0.011, 0.041],
      [0.017, 0.047],
      [0.017, 0.051],
      [0.012, 0.053],
      [0.019, 0.062],
      [0.019, 0.073],
      [0.012, 0.082],
      [0, 0.085]
    ].map((a) => new T.Vector2(...a)),
    low ? 12 : 24
  );
  const ring = new T.TorusGeometry(0.023, 0.003, 6, 20);
  const tokens = SEATS.map((color) => {
    const pawn = put(geo, new T.MeshStandardMaterial({ color, metalness: 0.18, roughness: 0.23 }), 0);
    const trim = new T.Mesh(ring, brass);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.012;
    pawn.add(trim);
    return pawn;
  });
  const flags = new T.InstancedMesh(
    new T.BoxGeometry(),
    new T.MeshStandardMaterial({ roughness: 0.5 }),
    96
  );
  flags.frustumCulled = false;
  root.add(flags);
  const outline = new T.RingGeometry(0.092, 0.106, 4, 1, Math.PI / 4);
  const selection = put(outline, new T.MeshBasicMaterial({ color: 0xffda55 }), 0);
  selection.rotation.x = -Math.PI / 2;
  const active = put(outline, new T.MeshBasicMaterial(), 0);
  active.rotation.x = -Math.PI / 2;
  const halo = put(new T.RingGeometry(0.028, 0.036, 24), active.material, 0);
  halo.rotation.x = -Math.PI / 2;
  let prev, choice, motion;
  function refresh(game, now) {
    const rolled = prev && prev.lastRoll?.id !== game.lastRoll?.id;
    if (rolled) motion = null;
    if (
      prev &&
      game.lastPath.length &&
      (rolled || !prev.lastPath.length) &&
      !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const s = game.lastRoll.seat;
      motion = {
        s,
        start: now + (rolled ? 900 : 0),
        path: [prev.players[s].pos, ...game.lastPath].map((i) => tokenAt(i, s))
      };
    }
    prev = game;
    active.position.copy(tilePosition(game.players[game.turn].pos));
    active.position.y += 0.001;
    active.material.color.set(SEATS[game.turn]);
    flags.count = 0;
    const stamp = (p, w, h, d, color) => {
      flags.setMatrixAt(flags.count, new T.Matrix4().makeScale(w, h, d).setPosition(p));
      flags.setColorAt(flags.count++, new T.Color(color));
    };
    for (const [i, lot] of game.lots.entries())
      if (lot.owner != null) {
        const p = tilePosition(i);
        p.z -= 0.061;
        p.y += 0.003;
        stamp(p, 0.127, 0.006, 0.013, SEATS[lot.owner]);
        p.x -= 0.046;
        p.y += 0.013;
        for (let n = 0; n < lot.level; n++) {
          stamp(p, 0.015, 0.025, 0.015, gold);
          p.x += 0.022;
        }
      }
    flags.instanceMatrix.needsUpdate = true;
    if (flags.instanceColor) flags.instanceColor.needsUpdate = true;
    tokens.forEach((t, s) => t.position.copy(tokenAt(game.players[s].pos, s)));
  }
  return {
    update(game, selected, now) {
      if (prev !== game) refresh(game, now);
      if (choice !== selected || choice === undefined) {
        selection.visible = selected != null;
        if (selection.visible) {
          selection.position.copy(tilePosition(selected));
          selection.position.y += 0.002;
        }
        choice = selected;
      }
      if (motion) {
        const { s, path, start } = motion;
        const t = Math.max(0, (now - start) / STEP_MS),
          k = Math.floor(t),
          f = t - k;
        if (k >= path.length - 1) {
          tokens[s].position.copy(path.at(-1));
          motion = null;
        } else {
          tokens[s].position.lerpVectors(path[k], path[k + 1], f * f * (3 - 2 * f));
          tokens[s].position.y += 0.036 * Math.sin(Math.PI * f);
          if (path[k].distanceTo(path[k + 1]) > 0.25) {
            const pos = tokens[s].position;
            if (Math.abs(pos.z) > 0.5) pos.z -= Math.sign(pos.z) * 0.19 * Math.sin(Math.PI * f);
            else pos.x -= Math.sign(pos.x) * 0.19 * Math.sin(Math.PI * f);
          }
        }
      }
      active.visible = !motion && game.phase !== 'finished' && selected !== game.players[game.turn].pos;
      halo.position.copy(tokens[game.turn].position);
      halo.visible = !motion && game.phase !== 'finished';
    },
    pick(raycaster) {
      if (!raycaster.ray.intersectPlane(touchPlane, touch)) return null;
      const x = Math.round(touch.x / STEP) + 4,
        z = Math.round(touch.z / STEP) + 4;
      const found = FIELDS.find((f) => {
        const [a, b] = grid(f.index);
        return a === x && b === z;
      });
      return found?.index ?? null;
    },
    dispose() {
      root.removeFromParent();
      const resources = new Set([print, flags]);
      root.traverse((o) => {
        if (o.isMesh) {
          resources.add(o.geometry);
          resources.add(o.material);
        }
      });
      for (const r of resources) r.dispose();
    }
  };
}
