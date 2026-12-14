// Graph geometry stays fixed after buildMapGraph. Index by graph identity, so
// walking and driving never mix, and leaving the city frees both grids.
const indexes = new WeakMap();
const cell = value => Math.floor(value / 128);

function indexSegments(graph) {
  const columns = new Map(), long = [];
  for (let i = 0; i < graph.edges.length; i++) {
    const edge = graph.edges[i], a = graph.nodes[edge.a], b = graph.nodes[edge.b];
    const x = cell(Math.min(a.x, b.x)), z = cell(Math.min(a.z, b.z));
    const width = cell(Math.max(a.x, b.x)) - x, height = cell(Math.max(a.z, b.z)) - z;
    // Bound work even for a single unusually long or diagonal segment.
    if ((width + 1) * (height + 1) > 16) {
      long.push(i);
      continue;
    }
    for (let dx = 0; dx <= width; dx++) {
      let column = columns.get(x + dx);
      if (!column) columns.set(x + dx, column = new Map());
      for (let dz = 0; dz <= height; dz++) {
        let bucket = column.get(z + dz);
        if (!bucket) column.set(z + dz, bucket = []);
        bucket.push(i);
      }
    }
  }
  const index = {columns, long};
  indexes.set(graph, index);
  return index;
}

// The search square covers every segment within the allowed walking/driving
// gap. Project onto the full segment, including ones crossing a cell border.
export function nearestAccess(graph, p, limit) {
  const {columns, long} = indexes.get(graph) || indexSegments(graph);
  let best, radius = limit;
  function consider(bucket) {
    for (const i of bucket) {
      const edge = graph.edges[i], a = graph.nodes[edge.a], b = graph.nodes[edge.b];
      const dx = b.x - a.x, dz = b.z - a.z, lengthSquared = dx * dx + dz * dz;
      const t = lengthSquared ? Math.max(0, Math.min(1,
        ((p.x - a.x) * dx + (p.z - a.z) * dz) / lengthSquared)) : 0;
      const x = a.x + dx * t, z = a.z + dz * t;
      const distance = Math.hypot(x - p.x, z - p.z);
      // A crossing on two different levels must retain the original tie order.
      if (distance < radius || (distance === radius && (!best || i < best.edge))) {
        best = {x, z, t, distance, edge: i};
        radius = distance;
      }
    }
  }
  const left = cell(p.x - limit), top = cell(p.z - limit);
  const width = cell(p.x + limit) - left, height = cell(p.z + limit) - top;
  for (let dx = 0; dx <= width; dx++) {
    const column = columns.get(left + dx);
    if (!column) continue;
    for (let dz = 0; dz <= height; dz++) {
      const bucket = column.get(top + dz);
      if (bucket) consider(bucket);
    }
  }
  consider(long);
  return best;
}
