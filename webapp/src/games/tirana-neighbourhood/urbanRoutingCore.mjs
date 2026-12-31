/** Keep only nodes with a legal trip from the city centre and back.
 * This filters traffic spawn candidates without changing the road drawing. */
export function urbanTrafficGraph({nodes, edges, directions}) {
  // Each edge owns two links, one for each endpoint. A single incident-edge
  // index serves both traversals instead of allocating two lists per node.
  const first = new Int32Array(nodes.length).fill(-1);
  const next = new Int32Array(edges.length * 2);
  for (let i = 0; i < edges.length; i++) {
    for (let side = 0; side < 2; side++) {
      const node = edges[i][side], link = 2 * i + side;
      next[link] = first[node];
      first[node] = link;
    }
  }

  const seen = new Uint8Array(nodes.length);
  const queue = new Uint32Array(nodes.length);
  function visit(flag, blockedFromStart) {
    if (!nodes.length) return;
    queue[0] = 0;
    seen[0] |= flag;
    let count = 1;
    for (let i = 0; i < count; i++) {
      for (let link = first[queue[i]]; link >= 0; link = next[link]) {
        const edge = link >>> 1, side = link & 1;
        const target = edges[edge][1 - side];
        if (seen[target] & flag) continue;
        // Traversal from the second endpoint reverses the one-way test.
        if (directions?.[edge] === (side ? -blockedFromStart : blockedFromStart)) continue;
        seen[target] |= flag;
        queue[count++] = target;
      }
    }
  }
  visit(1, -1); // Outward on legal edges.
  visit(2, 1);  // Reach the centre by following those edges in reverse.

  // Reuse the traversal queue as the old-to-new index. Preserve the source
  // order and the sign of every retained edge, including parallel edges.
  const remap = queue;
  const result = {nodes: [], edges: [], directions: []};
  for (let i = 0; i < nodes.length; i++) {
    if (seen[i] !== 3) continue;
    remap[i] = result.nodes.length;
    result.nodes.push(nodes[i]);
  }
  for (let i = 0; i < edges.length; i++) {
    const a = edges[i][0], b = edges[i][1];
    if (seen[a] !== 3 || seen[b] !== 3) continue;
    result.edges.push([remap[a], remap[b]]);
    result.directions.push(directions?.[i] ?? 0);
  }
  return result;
}
