import { deflateRawSync } from 'node:zlib';

// Recover the strips of quads around pocket holders, cushions and bevels.
// A rail can reuse a corner or step by a different amount along each edge.
// Use the exact original winding, including isolated end-cap triangles.
function measureSweeps(index) {
  const spans = [];
  const isQuad = i => i + 5 < index.length &&
    index[i] === index[i + 3] && index[i + 2] === index[i + 4];
  for (let i = 0; i < index.length;) {
    const quad = isQuad(i);
    const width = quad ? 6 : 3;
    const corners = quad ? [0, 1, 2, 5] : [0, 1, 2];
    const steps = corners.map(j => index[i + width + j] - index[i + j]);
    let count = 1;
    while (i + width * (count + 1) <= index.length && count < 32767) {
      const next = i + width * count;
      if (isQuad(next) !== quad ||
          !corners.every((j, k) => index[next + j] === index[i + j] + steps[k] * count)) break;
      count++;
    }
    // Two sections alone do not establish a regular sweep.
    if (count < 3) count = 1;
    spans.push(count * 2 + Number(quad), ...corners.map(j => index[i + j]));
    if (count > 1) spans.push(...steps);
    i += count * width;
  }
  return new index.constructor(spans);
}

// Export a separate sampled profile per axis. Many vertices on a swept or
// bevelled rail share the same height, UV line or face normal. Comparing raw
// words preserves even signed zero. Store a direct axis when it is cheaper.
export function encodeGeometry(geometry, { sweepFaces = false } = {}) {
  const chunks = [];
  function append(array) {
    const bytes = Buffer.from(array.buffer, array.byteOffset, array.byteLength);
    chunks.push(bytes, Buffer.alloc((-bytes.length) & 3));
  }

  const attributes = Object.entries(geometry.attributes).map(([name, input]) => {
    const attribute = input.isInterleavedBufferAttribute ? input.clone() : input;
    const { array, count, itemSize } = attribute;
    if (!(array instanceof Float32Array)) throw new Error('Expected float table attribute: ' + name);
    const bits = new Uint32Array(array.buffer, array.byteOffset, array.length);
    const axes = [];
    for (let axis = 0; axis < itemSize; axis++) {
      const samples = new Map();
      const steps = new Uint32Array(count);
      let previous = 0;
      for (let i = 0; i < count; i++) {
        const value = bits[i * itemSize + axis];
        if (!samples.has(value)) samples.set(value, samples.size);
        const current = samples.get(value);
        steps[i] = current - previous;
        previous = current;
      }
      const width = samples.size <= 256 ? 1 : 2;
      if (samples.size > 65536 || samples.size * 4 + count * width >= count * 4) {
        axes.push(0);
        append(Uint32Array.from(steps, (_, i) => bits[i * itemSize + axis]));
      } else {
        axes.push(samples.size);
        append(Uint32Array.from(samples.keys()));
        append(width === 1 ? new Uint8Array(steps) : new Uint16Array(steps));
      }
    }
    return { name, count, axes, normalized: attribute.normalized };
  });

  const index = geometry.index?.array;
  let spanLength;
  if (index) {
    if (!(index instanceof Uint16Array || index instanceof Uint32Array)) throw new Error('Unsupported table index');
    if (sweepFaces) {
      const spans = measureSweeps(index);
      spanLength = spans.length;
      append(spans);
    } else {
      append(index.map((value, i) => i ? value - index[i - 1] : value));
    }
  }
  const header = Buffer.from(JSON.stringify({
    attributes, spanLength, indexCount: index?.length || 0, indexWidth: index?.BYTES_PER_ELEMENT
  }));
  const size = Buffer.alloc(4);
  size.writeUInt32LE(header.length);
  return deflateRawSync(Buffer.concat([size, header, Buffer.alloc((-header.length) & 3), ...chunks]), { level: 9 });
}
