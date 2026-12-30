// Imported streets are normally already in centimetres. For higher precision
// inputs keep the same rounding as the original toFixed(2) coordinate keys,
// including decimal ties where Math.round(value * 100) alone differs.
function centimetres(value) {
  const cm = Math.round(value * 100);
  return cm / 100 === value ? cm : Math.round(Number(value.toFixed(2)) * 100);
}

// Pack two signed 21-bit coordinates into one exact JS integer. Preserve the
// old keys for outlying roads and for "-0.00", which is distinct from "0.00".
const span = 2 ** 21;
export function roadPointKey(x, z) {
  const a = centimetres(x), b = centimetres(z);
  if (a >= -span / 2 && a < span / 2 && b >= -span / 2 && b < span / 2 &&
      !(x < 0 && a === 0) && !(z < 0 && b === 0)) return a * span + b;
  return `${x.toFixed(2)},${z.toFixed(2)}`;
}

// Avoid building a temporary array of entries and formatting strings for
// every node, road endpoint and edge when a scene first requests traffic.
export function buildTrafficRoadGraph(world) {
  const {nodes, edges: segments, directions} = world.graph;
  const at = new Map();
  for (let i = 0; i < nodes.length; i++) {
    at.set(roadPointKey(nodes[i][0], nodes[i][1]), i);
  }

  const widths = new Map(), corridors = new Set();
  const pair = (a, b) => a < b ? a * nodes.length + b : b * nodes.length + a;
  for (const r of world.roads) {
    if (r.walk) continue;
    const a = at.get(roadPointKey(r.a[0], r.a[1])), b = at.get(roadPointKey(r.b[0], r.b[1]));
    if (a == null || b == null) continue;
    const key = pair(a, b);
    widths.set(key, r.w);
    if (r.w >= 6.2 && r.w < 6.5 && !r.bridge && !r.tunnel && /^(primary|secondary|tertiary)$/.test(r.highway)) {
      corridors.add(key);
    }
  }

  const links = nodes.map(() => []), edges = [], degree = new Uint8Array(nodes.length);
  segments.forEach(([a, b], i) => {
    const key = pair(a, b), w = widths.get(key) || 5.5;
    const len = Math.hypot(nodes[b][0] - nodes[a][0], nodes[b][1] - nodes[a][1]);
    if (len < .01) return;
    // Include incoming one-way streets, which do not appear in the exits.
    degree[a]++;
    degree[b]++;
    const direction = directions?.[i] || 0;
    const busLane = w >= 6.5 || (w >= 6.2 && corridors.has(key));
    const lane = direction ? 0 : Math.min(1.65, Math.max(.5, w * .24));
    const add = (from, to) => {
      const edge = {from, to, w, len, busLane, lane};
      links[from].push(edge);
      if (len > 18 && w >= 5.5) edges.push(edge);
    };
    if (direction !== -1) add(a, b);
    if (direction !== 1) add(b, a);
  });
  return {nodes, links, edges, at, degree};
}
