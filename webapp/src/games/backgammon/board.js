import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { createMoldedTokenGeometry } from '../fourinrow/boardVisuals.mjs';
import { applyWoodTextures, WOOD_FINISH_PRESETS } from '../../utils/woodMaterials.js';
import { BAR, OFF, STEP, BED, fileX, checkerPosition, FINISHES } from './layout.mjs';

function print(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// One bounded atlas for both leaves. The printed point origins use the
// exact pitch of the checker stacks and touch regions, even across the hinge.
function inlay(palette, small) {
  const n = small ? 1024 : 1536;
  return print(n, Math.round((n * 0.99) / 1.26), (ctx, w, h) => {
    ctx.fillStyle = palette.felt;
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(w / 1.26, h / 0.99);
    for (const side of [-1, 1]) {
      for (let col = 0; col < 12; col++) {
        const x = fileX(col);
        ctx.fillStyle = palette.points[(col + (side > 0 ? 1 : 0)) % 2];
        ctx.beginPath();
        ctx.moveTo(x - STEP * 0.47, side * 0.49);
        ctx.lineTo(x + STEP * 0.47, side * 0.49);
        ctx.lineTo(x, side * 0.076);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = '#f3ce85';
        ctx.lineWidth = 0.0019;
        ctx.stroke();
        ctx.strokeStyle = 'rgba(251,232,189,.45)';
        ctx.lineWidth = 0.0012;
        ctx.beginPath();
        ctx.moveTo(x, side * 0.131);
        ctx.lineTo(x, side * 0.481);
        ctx.stroke();
      }
      const shade = ctx.createLinearGradient(0, side * 0.433, 0, side * 0.495);
      shade.addColorStop(0, '#04151400');
      shade.addColorStop(1, '#000707a6');
      ctx.fillStyle = shade;
      ctx.fillRect(-0.63, side * 0.433, 1.26, side * 0.062);
      for (const edge of [0.052, 0.63]) {
        const end = side * (edge === 0.052 ? 0.094 : 0.585);
        const g = ctx.createLinearGradient(side * edge, 0, end, 0);
        g.addColorStop(0, '#0000008a');
        g.addColorStop(1, '#00000000');
        ctx.fillStyle = g;
        ctx.fillRect(side * edge, -0.5, end - side * edge, 1);
      }
    }
    ctx.restore();
    const pixels = ctx.getImageData(0, 0, w, h),
      data = pixels.data;
    let seed = 73;
    for (let i = 0; i < data.length; i += 4) {
      seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
      const d = (seed >>> 28) - 8;
      data[i] += d;
      data[i + 1] += d;
      data[i + 2] += d;
    }
    ctx.putImageData(pixels, 0, 0);
  });
}

function labelStrip(top) {
  return print(1536, 70, (c, w, h) => {
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#ffedbe';
    c.font = 'bold 41px system-ui';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    for (let i = 0; i < 12; i++) {
      const x = (0.5 + fileX(i) / 1.26) * w;
      c.fillText(String(top ? 13 + i : 12 - i), x, h / 2);
    }
  });
}
function mesh(root, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, mat);
  m.position.set(x, y, z);
  root.add(m);
  return m;
}

export function buildCase(root, palette, low = false) {
  const timber = new T.MeshStandardMaterial({ color: palette.wood, roughness: 0.38 });
  const brass = new T.MeshStandardMaterial({ color: '#dba959', metalness: 0.62, roughness: 0.32 });
  applyWoodTextures(timber, {
    ...WOOD_FINISH_PRESETS.find((p) => p.id === 'cherry'),
    textureSize: low ? 256 : 512,
    roughnessSize: 128,
    sharedKey: 'backgammon-case',
    repeat: { x: 1.3, y: 0.75 }
  });
  timber.color.set(palette.wood).lerp(new T.Color('#fff0d8'), 0.58);
  const batches = new Map();
  function trim(material, w, h, d, x, y, z, r = 0.003) {
    const geo = new RoundedBoxGeometry(w, h, d, 1, r).translate(x, y, z);
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geo);
  }
  trim(timber, 1.4, 0.034, 1.12, 0, 0.017, 0, 0.012);
  trim(timber, 0.101, 0.035, 1, 0, 0.047, 0);
  for (const s of [-1, 1]) {
    trim(timber, 1.4, 0.044, 0.064, 0, 0.054, s * 0.528, 0.006);
    trim(brass, 1.37, 0.002, 0.003, 0, 0.076, s * 0.502);
    trim(brass, 1.37, 0.002, 0.002, 0, 0.076, s * 0.553);
    trim(timber, 0.014, 0.041, 0.993, s * 0.693, 0.05, 0);
    trim(timber, 0.012, 0.041, 0.993, s * 0.634, 0.05, 0);
    trim(brass, 0.003, 0.003, 0.99, s * 0.046, 0.064, 0);
    trim(brass, 0.004, 0.002, 0.99, s * 0.634, 0.071, 0);
    trim(brass, 0.011, 0.003, 0.048, 0, 0.077, s * 0.527);
    for (const t of [-1, 1]) {
      trim(brass, 0.037, 0.003, 0.049, t * 0.672, 0.076, s * 0.528);
      trim(brass, 0.034, 0.004, 0.012, t * 0.02, 0.065, s * 0.4);
    }
    const strip = new T.MeshBasicMaterial({
      map: labelStrip(s < 0),
      transparent: true,
      depthWrite: false
    });
    mesh(root, new T.PlaneGeometry(1.26, 0.056).rotateX(-Math.PI / 2), strip, 0, 0.077, s * 0.528);
  }
  for (const [mat, geos] of batches) {
    mesh(root, mergeGeometries(geos), mat);
    geos.forEach((g) => g.dispose());
  }
  const surface = new T.MeshStandardMaterial({ map: inlay(palette, low), roughness: 0.86 });
  mesh(root, new T.PlaneGeometry(1.26, 0.99).rotateX(-Math.PI / 2), surface, 0, BED, 0);
  const clasp = mesh(root, new T.OctahedronGeometry(0.032), brass, 0, 0.065);
  clasp.scale.y = 0.14;
}

export function buildBoard(scene, seat, finish, low) {
  const root = new T.Group();
  root.name = 'Backgammon • folding table';
  scene.add(root);
  const palette = FINISHES[finish];
  buildCase(root, palette, low);
  const geo = createMoldedTokenGeometry(0.044, 0.0198, 1, low ? 20 : 36);
  const chips = palette.piece.map((color) => {
    const mat = new T.MeshPhysicalMaterial({
      color,
      vertexColors: true,
      roughness: 0.29,
      clearcoat: 0.72,
      clearcoatRoughness: 0.23
    });
    const group = new T.InstancedMesh(geo, mat, 15);
    group.frustumCulled = false;
    root.add(group);
    return group;
  });
  const shade = print(96, 96, (c) => {
    const g = c.createRadialGradient(48, 48, 18, 48, 48, 48);
    g.addColorStop(0, '#010405b0');
    g.addColorStop(0.64, '#01040599');
    g.addColorStop(1, '#01040500');
    c.fillStyle = g;
    c.fillRect(0, 0, 96, 96);
  });
  const shadow = new T.InstancedMesh(
    new T.PlaneGeometry(0.115, 0.115).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false }),
    30
  );
  shadow.frustumCulled = false;
  root.add(shadow);
  const marks = new T.InstancedMesh(
    new T.RingGeometry(0.039, 0.046, 36).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ depthWrite: false }),
    26
  );
  marks.frustumCulled = false;
  marks.count = 0;
  root.add(marks);
  // On a phone, the second layer can hide a whole row of checkers.
  // With 15 per player at most four stacks can have six or more.
  const totals = new T.Group();
  root.add(totals);
  function numberStack(owner, point, count) {
    if (count <= 5 || point === OFF) return;
    let badge = totals.children.find((child) => !child.visible);
    if (!badge) {
      const material = new T.SpriteMaterial({
        map: print(64, 64, () => {}),
        depthTest: false,
        depthWrite: false
      });
      badge = new T.Sprite(material);
      badge.renderOrder = 3;
      badge.scale.setScalar(0.067);
      totals.add(badge);
    }
    badge.visible = true;
    badge.position.set(...checkerPosition(seat, owner, point, count - 1));
    badge.position.y += 0.012;
    if (badge.userData.total === count) return;
    badge.userData.total = count;
    const tex = badge.material.map;
    const ctx = tex.image.getContext('2d');
    ctx.clearRect(0, 0, 64, 64);
    ctx.beginPath();
    ctx.arc(32, 32, 30, 0, 2 * Math.PI);
    ctx.fillStyle = '#09212c';
    ctx.fill();
    ctx.font = 'bold 37px system-ui';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff5dc';
    ctx.fillText(String(count), 32, 31);
    tex.needsUpdate = true;
  }
  const ptr = new T.Object3D();
  const entries = [];
  let path = null;
  function place(owner, point, index, pos) {
    const idx = chips[owner].count++;
    entries.push({ owner, point, index, pos, idx, shadowIndex: entries.length });
  }
  function render(progress = 1) {
    totals.visible = progress >= 1;
    for (const item of entries) {
      const { owner, point, pos, idx, shadowIndex } = item;
      const off = point === OFF;
      const f = item.start ? progress : 1;
      ptr.position.copy(pos);
      if (f < 1) {
        ptr.position.lerpVectors(item.start, pos, f * f * (3 - 2 * f));
        ptr.position.y += Math.sin(Math.PI * f) * 0.115;
      }
      ptr.scale.setScalar(off ? 1 - 0.35 * f : 1);
      ptr.rotation.set(off ? (Math.PI / 2) * f : 0, 0, 0);
      ptr.updateMatrix();
      chips[owner].setMatrixAt(idx, ptr.matrix);
      ptr.position.y = BED + (point === BAR ? 0.03 : 0.001);
      ptr.position.x += 0.004;
      ptr.position.z += 0.005;
      ptr.rotation.set(0, 0, 0);
      ptr.scale.setScalar(off ? 0.45 : 0.98);
      ptr.updateMatrix();
      shadow.setMatrixAt(shadowIndex, ptr.matrix);
    }
    for (const m of [...chips, shadow]) m.instanceMatrix.needsUpdate = true;
    if (progress >= 1) path = null;
  }
  function setGame(game, previous) {
    entries.length = 0;
    chips.forEach((m) => (m.count = 0));
    totals.children.forEach((b) => {
      b.visible = false;
    });
    const addStack = (p, owner, n) => {
      numberStack(owner, p, n);
      for (let i = 0; i < n; i++)
        place(owner, p, i, new T.Vector3(...checkerPosition(seat, owner, p, i)));
    };
    game.points.forEach((n, p) => addStack(p, n > 0 ? 0 : 1, Math.abs(n)));
    for (const owner of [0, 1]) {
      addStack(BAR, owner, game.bar[owner]);
      addStack(OFF, owner, game.off[owner]);
    }
    shadow.count = entries.length;
    path = null;
    if (previous && game.lastMove) {
      const { from, to } = game.lastMove,
        mover = previous.turn;
      const origin = (p, owner, i) => new T.Vector3(...checkerPosition(seat, owner, p, i));
      const first = from === BAR ? previous.bar[mover] : Math.abs(previous.points[from]);
      const moving = entries.filter((e) => e.owner === mover && e.point === to).at(-1);
      if (moving && first) {
        moving.start = origin(from, mover, first - 1);
        path = moving;
        if (game.bar[1 - mover] > previous.bar[1 - mover]) {
          const knocked = entries.filter((e) => e.owner !== mover && e.point === BAR).at(-1);
          if (knocked) knocked.start = origin(to, 1 - mover, 0);
        }
      }
    }
    render(path ? 0 : 1);
    return path?.pos;
  }

  function guide(game, choices, selected, hints) {
    const items = new Map();
    if (selected != null) items.set(selected, '#ffd36c');
    if (hints)
      for (const m of choices) {
        if (selected == null) items.set(m.from, '#9cdeff');
        else if (m.from === selected) items.set(m.to, '#77ffb0');
      }
    marks.count = 0;
    for (const [p, color] of items) {
      const idx = p === BAR ? game.bar[seat] : p === OFF ? game.off[seat] : Math.abs(game.points[p]);
      const xyz = checkerPosition(seat, seat, p, Math.max(0, idx - 1));
      ptr.position.set(...xyz);
      ptr.position.y += p === OFF ? 0.032 : 0.013;
      ptr.scale.setScalar(1);
      ptr.rotation.set(0, 0, 0);
      ptr.updateMatrix();
      marks.setMatrixAt(marks.count, ptr.matrix);
      marks.setColorAt(marks.count++, new T.Color(color));
    }
    marks.instanceMatrix.needsUpdate = true;
    if (marks.instanceColor) marks.instanceColor.needsUpdate = true;
  }
  return {
    setGame,
    guide,
    animate(progress) {
      if (path) render(progress);
    },
    dispose() {
      const resources = new Set();
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        if (o.geometry && !o.isSprite) resources.add(o.geometry);
        if (o.material) {
          resources.add(o.material);
          for (const tex of Object.values(o.material)) if (tex?.isTexture) resources.add(tex);
        }
      });
      resources.forEach((r) => r.dispose());
      root.removeFromParent();
    }
  };
}
