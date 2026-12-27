import * as T from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildAirHockeyArenaPieces } from './arenaTable.mjs';
import { MALLET_RADIUS, PUCK_RADIUS, tableEdges } from './elimination.mjs';

export const SEAT_COLORS = ['#35d8ff', '#ff526e', '#8fe847', '#b490ff', '#ffac3d', '#ff77c9'];
const TAU = 2 * Math.PI;
const lip = 0.126;

// In the two-seat game there are two uninterrupted boards between the goals.
function perimeter(count, goals) {
  if (count !== 2) return goals;
  const railX = goals[0].half;
  const side = (x) => ({ x, z: 0, nx: Math.sign(x), nz: 0, half: 1, goal: 0 });
  return [goals[0], side(railX), goals[1], side(-railX)];
}

function corners(edges, width) {
  const rectangular = edges.some((e) => !e.goal);
  return edges.map((e) => {
    const along = e.half + width * (rectangular ? 1 : e.half);
    return [e.x + width * e.nx + along * e.nz, e.z + width * e.nz - along * e.nx];
  });
}

function atlas(side, draw) {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, side);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  return texture;
}

function circle(ctx, r, color, width) {
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, TAU);
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.stroke();
}

// Print the perforated playing surface once at a constant world-space pitch.
// All goal arcs and sector boundaries come from the physics, including the two-seat format.
function rinkPrint(ctx, side, span, goals, vertices, local) {
  ctx.translate(side / 2, side / 2);
  ctx.scale(side / span, side / span);
  const wash = ctx.createRadialGradient(0, 0, 0.05, 0, 0, span * 0.59);
  wash.addColorStop(0, '#284966');
  wash.addColorStop(0.65, '#112a42');
  wash.addColorStop(1, '#07182d');
  ctx.fillStyle = wash;
  ctx.fillRect(-span / 2, -span / 2, span, span);
  const spokes =
    goals.length === 2
      ? [
          [-goals[0].half, 0],
          [goals[0].half, 0]
        ]
      : vertices;
  spokes.forEach(([x, z]) => {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(x, z);
    ctx.strokeStyle = '#bad6ef49';
    ctx.lineWidth = 0.005;
    ctx.stroke();
  });
  goals.forEach((e, i) => {
    const color = SEAT_COLORS[i];
    ctx.save();
    ctx.translate(e.x, e.z);
    ctx.rotate(-Math.atan2(e.nx, e.nz));
    ctx.beginPath();
    ctx.moveTo(-e.half, 0);
    ctx.lineTo(0, -1);
    ctx.lineTo(e.half, 0);
    ctx.clip();
    const glow = ctx.createLinearGradient(0, 0, 0, -0.85);
    glow.addColorStop(0, color + '7a');
    glow.addColorStop(0.39, color + '24');
    glow.addColorStop(1, color + '00');
    ctx.fillStyle = glow;
    ctx.fillRect(-e.half, -0.9, 2 * e.half, 0.9);
    ctx.fillStyle = color;
    ctx.fillRect(-e.half, -0.033, 2 * e.half, 0.009);
    circle(ctx, e.goal + 0.065, color, 0.01);
    circle(ctx, e.goal + 0.095, '#f0faff75', 0.004);
    for (let k = -8; k <= 8; k++) {
      ctx.save();
      ctx.rotate(k * 0.15);
      ctx.fillRect(-0.003, -e.goal - 0.12, 0.006, k % 4 ? 0.012 : 0.026);
      ctx.restore();
    }
    ctx.restore();
  });
  ctx.fillStyle = '#000c1c73';
  for (let z = -span / 2; z < span / 2; z += 0.04) {
    for (let x = -span / 2; x < span / 2; x += 0.04) {
      ctx.beginPath();
      ctx.arc(x, z, 0.0034, 0, TAU);
      ctx.fill();
    }
  }
  ctx.rotate(-Math.atan2(local.nx, local.nz));
  ctx.beginPath();
  ctx.arc(0, 0, 0.239, 0, TAU);
  ctx.fillStyle = '#13283f';
  ctx.fill();
  circle(ctx, 0.24, '#91bbd8', 0.008);
  circle(ctx, 0.214, '#5f89a8', 0.0035);
  ctx.textAlign = 'center';
  ctx.font = 'italic 900 100px sans-serif';
  ctx.scale(0.00132, 0.00132);
  ctx.fillStyle = '#96b7ce';
  ctx.fillText('TPG', 0, 34, 240);
}

function floorPrint(ctx, size, edges) {
  ctx.translate(size / 2, size / 2);
  ctx.scale(size / 8, size / 8);
  const glow = ctx.createRadialGradient(0, 0, 1, 0, 0, 3.9);
  glow.addColorStop(0, '#223744');
  glow.addColorStop(1, '#050b14');
  ctx.fillStyle = glow;
  ctx.fillRect(-4, -4, 8, 8);
  ctx.lineWidth = 0.009;
  ctx.strokeStyle = '#02091470';
  for (let i = -4; i < 4; i += 0.56) {
    for (let j = -4; j < 4; j += 0.56) ctx.strokeRect(i, j, 0.56, 0.56);
  }
  // Reflected LED strips are baked into the floor rather than using a
  // per-seat shadow light or rendering a second view of the table.
  edges
    .filter((e) => e.goal)
    .forEach((e, i) => {
      ctx.save();
      ctx.translate(e.x * 1.38, e.z * 1.38);
      ctx.rotate(-Math.atan2(e.nx, e.nz));
      ctx.scale(e.half, 0.61);
      const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
      light.addColorStop(0, SEAT_COLORS[i] + '49');
      light.addColorStop(1, SEAT_COLORS[i] + '00');
      ctx.fillStyle = light;
      ctx.fillRect(-1, -1, 2, 2);
      ctx.fillStyle = SEAT_COLORS[i] + 'aa';
      ctx.fillRect(-0.37, 0.1, 0.74, 0.023);
      ctx.restore();
    });
  for (const distance of [1.18, 0.87, 0.35, 0.3, 0.24, 0.19, 0.14]) {
    ctx.beginPath();
    corners(edges, distance).forEach(([x, z]) => ctx.lineTo(x, z));
    ctx.closePath();
    if (distance > 0.29) {
      ctx.lineWidth = distance > 0.34 ? 0.016 : 0.006;
      ctx.strokeStyle = distance > 0.34 ? '#335571' : '#4996ba';
      ctx.stroke();
    } else {
      ctx.fillStyle = '#02071380';
      ctx.fill();
    }
  }
}

function solid(points, y, height, bevel = 0.004) {
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  return new T.ExtrudeGeometry(shape, {
    depth: height - 2 * bevel,
    bevelSegments: 1,
    bevelSize: bevel,
    bevelThickness: bevel
  })
    .rotateX(-Math.PI / 2)
    .translate(0, y + bevel, 0);
}

// Keep the scene independent of the WebGL context, including for geometry tests.
export function buildEliminationArena(count, localSeat = 0) {
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 24);
  const goals = tableEdges(count);
  const edges = perimeter(count, goals);
  const vertices = corners(edges, 0);
  const outside = corners(edges, lip);
  const local = goals[localSeat] || goals[0];
  scene.background = new T.Color(0x050b14);
  const key = new T.DirectionalLight(0xfff4e9, 2.35);
  key.position.set(-3, 5, -2);
  const rim = new T.DirectionalLight(0xc3e5ff, 1.35);
  rim.position.set(3, 2, 4);
  scene.add(new T.HemisphereLight(0xcbe6ff, 0x506195, 1.65), key, rim);

  function add(parent, geometry, material, y = 0) {
    const mesh = new T.Mesh(geometry, material);
    mesh.position.y = y;
    parent.add(mesh);
    return mesh;
  }
  const finish = (color, roughness, metalness) =>
    new T.MeshStandardMaterial({ color, roughness, metalness });
  const steel = finish(0x7394ac, 0.31, 0.52);
  const carbon = finish(0x172536, 0.34, 0.35);
  const black = finish(0x030810, 0.7, 0.1);
  const floor = new T.MeshBasicMaterial({ map: atlas(768, (ctx, s) => floorPrint(ctx, s, edges)) });
  add(scene, new T.PlaneGeometry(8, 8).rotateX(-Math.PI / 2), floor, -0.34);
  add(scene, solid(corners(edges, 0.105), -0.265, 0.245, 0.018), carbon);
  add(scene, solid(corners(edges, 0.114), -0.207, 0.018), steel);
  add(scene, solid(outside, -0.023, 0.02), black);

  const span = count === 3 ? 4.04 : 2.62;
  const rink = new T.ShapeGeometry(new T.Shape(vertices.map(([x, z]) => new T.Vector2(x, -z))));
  const { position, uv } = rink.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, 0.5 + position.getX(i) / span, 0.5 + position.getY(i) / span);
  }
  const print = atlas(1024, (ctx, s) => rinkPrint(ctx, s, span, goals, vertices, local));
  add(
    scene,
    rink.rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({ map: print, color: print ? 0xffffff : 0x18364e })
  );

  const lights = goals.map((_, i) => new T.MeshBasicMaterial({ color: SEAT_COLORS[i] }));
  const gates = [];
  // Batch fixed trim by finish. Only the two shutter leaves per goal move.
  const batches = new Map();
  function railPart(edge, material, from, to, inner, outer, y, h, bevel = 0.002) {
    const slope = count === 2 ? 1 : edge.half;
    function corner(a, d) {
      const t = Math.abs(a) === edge.half ? a + Math.sign(a) * slope * d : a;
      return [edge.x + t * edge.nz + d * edge.nx, edge.z - t * edge.nx + d * edge.nz];
    }
    const geometry = solid(
      [corner(from, inner), corner(to, inner), corner(to, outer), corner(from, outer)],
      y,
      h,
      bevel
    );
    if (!batches.has(material)) batches.set(material, []);
    batches.get(material).push(geometry);
  }
  const shutter = new T.BoxGeometry(1, 0.052, 0.069);
  const gateMaterial = finish(0xadc6d7, 0.38, 0.41);
  gateMaterial.map = atlas(128, (ctx, side) => {
    const bevel = ctx.createLinearGradient(0, 0, 0, side);
    bevel.addColorStop(0, '#607688');
    bevel.addColorStop(0.19, '#ffffff');
    bevel.addColorStop(0.9, '#b5cbda');
    bevel.addColorStop(1, '#435b69');
    ctx.fillStyle = bevel;
    ctx.fillRect(0, 0, side, side);
    for (let i = 0; i < side; i += 16) {
      ctx.fillStyle = '#182938';
      ctx.fillRect(i, 0, 2, side);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(i + 2, 0, 1, side);
    }
  });
  for (const e of edges) {
    const i = goals.indexOf(e);
    railPart(e, carbon, -e.half, e.half, 0.089, lip, 0, 0.072);
    railPart(e, lights[i] || steel, -e.half, e.half, 0.098, 0.114, 0.072, 0.006);
    const sections = e.goal
      ? [
          [-e.half, -e.goal],
          [e.goal, e.half]
        ]
      : [[-e.half, e.half]];
    for (const [a, b] of sections) {
      railPart(e, steel, a, b, 0.003, 0.089, 0, 0.066, 0.003);
      railPart(e, carbon, a, b, 0.023, 0.076, 0.065, 0.006);
      railPart(e, lights[i] || steel, a, b, 0.009, 0.015, 0.066, 0.005, 0.001);
    }
    if (!e.goal) continue;
    const leaves = [];
    for (const sign of [-1, 1]) {
      const leaf = add(scene, shutter, gateMaterial, 0.03);
      leaf.rotation.y = Math.atan2(e.nx, e.nz);
      leaf.name = 'Goal shutter ' + i;
      leaves.push(leaf);
      const end = sign * e.goal;
      railPart(e, lights[i], end - 0.01, end + 0.01, 0.003, 0.088, 0.066, 0.011);
    }
    gates.push({ edge: e, leaves, closed: 0 });
  }
  for (const [material, parts] of batches) {
    add(scene, mergeGeometries(parts), material);
    parts.forEach((g) => g.dispose());
  }

  const mallets = goals.map(() => new T.Group());
  const colors = goals.map((_, i) => finish(SEAT_COLORS[i], 0.26, 0.12));
  const pieces = buildAirHockeyArenaPieces(
    MALLET_RADIUS,
    PUCK_RADIUS,
    [mallets[0], colors[0]],
    [mallets[1], colors[1]],
    finish(0xfff3c6, 0.24, 0.06)
  );
  for (let i = 2; i < count; i++) {
    mallets[i].copy(mallets[0]);
    mallets[i].children[0].material = colors[i];
  }
  const shade = atlas(64, (ctx, s) => {
    const gradient = ctx.createRadialGradient(s / 2, s / 2, 7, s / 2, s / 2, s / 2);
    gradient.addColorStop(0, '#00050adb');
    gradient.addColorStop(1, '#00040b00');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, s, s);
  });
  const shadow = new T.MeshBasicMaterial({ map: shade, transparent: true, depthWrite: false });
  const quad = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const puck = pieces.puckGroup;
  puck.name = 'Match puck';
  mallets.forEach((m, i) => {
    m.name = 'Seat mallet ' + i;
  });
  for (const actor of [...mallets, puck]) {
    const r = actor === puck ? PUCK_RADIUS : MALLET_RADIUS;
    const contact = add(actor, quad, shadow, -0.0008);
    contact.scale.setScalar(r * 3.35);
    contact.position.x = r * 0.1;
    contact.position.z = r * 0.12;
    scene.add(actor);
  }

  // Fit the actual extremities, not a unit circle (especially for the triangle).
  camera.position.set(local.nx * 3, 10, local.nz * 3);
  camera.lookAt(0, 0, 0);
  camera.updateMatrixWorld();
  const bounds = new T.Box3();
  for (const [x, z] of outside)
    for (const y of [-0.28, 0.1]) {
      bounds.expandByPoint(new T.Vector3(x, y, z).applyMatrix4(camera.matrixWorldInverse));
    }
  const size = bounds.getSize(new T.Vector3());
  const center = bounds.getCenter(new T.Vector3());
  const ray = new T.Raycaster();
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
  const hit = new T.Vector3();
  function resize(width, height) {
    const aspect = width / height;
    const halfHeight = Math.max(size.y, size.x / aspect) * 0.527;
    camera.left = center.x - halfHeight * aspect;
    camera.right = center.x + halfHeight * aspect;
    camera.top = center.y + halfHeight;
    camera.bottom = center.y - halfHeight;
    camera.updateProjectionMatrix();
  }
  function point(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    ray.setFromCamera({ x, y }, camera);
    return ray.ray.intersectPlane(plane, hit) ? { x: hit.x, z: hit.z } : null;
  }
  function update(state, dt = 0) {
    puck.position.set(state.puck.x, 0.002, state.puck.z);
    for (let i = 0; i < count; i++) {
      const seat = state.seats[i];
      const active = seat.remaining > 0;
      mallets[i].visible = active;
      mallets[i].position.set(seat.x, 0.002, seat.z);
      const gate = gates[i];
      const e = gate.edge;
      gate.closed = active ? 0 : Math.min(1, gate.closed + dt * 3.8);
      const width = e.goal * (gate.closed * gate.closed * (3 - 2 * gate.closed));
      for (let j = 0; j < 2; j++) {
        const leaf = gate.leaves[j];
        leaf.visible = width > 0;
        leaf.scale.x = width;
        const t = (j ? 1 : -1) * (e.goal - width / 2);
        leaf.position.x = e.x + e.nz * t + e.nx * 0.039;
        leaf.position.z = e.z - e.nx * t + e.nz * 0.039;
      }
      lights[i].color.set(active ? SEAT_COLORS[i] : '#425566');
      if (state.lastGoal === i && state.cooldown > 0) {
        lights[i].color.lerp(white, Math.min(1, state.cooldown * 1.8));
      }
    }
  }
  const white = new T.Color(0xffffff);
  function dispose() {
    const resources = new Set();
    scene.traverse((o) => {
      if (o.geometry) resources.add(o.geometry);
      if (o.material) resources.add(o.material);
      if (o.material?.map) resources.add(o.material.map);
    });
    resources.forEach((resource) => resource.dispose());
    scene.clear();
  }
  return { scene, camera, resize, point, update, dispose };
}

export function createEliminationTable(canvas, count, localSeat = 0) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: false });
  let arena;
  try {
    arena = buildEliminationArena(count, localSeat);
  } catch (error) {
    renderer.dispose();
    throw error;
  }
  return {
    resize(width, height) {
      if (!(width > 0 && height > 0)) return;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, 1440 / Math.max(width, height)));
      renderer.setSize(width, height, false);
      arena.resize(width, height);
    },
    render(state, dtSeconds) {
      arena.update(state, dtSeconds);
      renderer.render(arena.scene, arena.camera);
    },
    point: arena.point,
    dispose() {
      arena.dispose();
      renderer.dispose();
    }
  };
}
