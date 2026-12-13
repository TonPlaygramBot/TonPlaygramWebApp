import { BufferAttribute, BufferGeometry } from 'three';
import { inflateSync } from 'three/examples/jsm/libs/fflate.module.js';

// Triangulate each swept band once from its initial section and its
// per-corner strides. Fixed corners form fans, moving corners form strips.
function buildFaces(spans, indexCount) {
  const indices = new spans.constructor(indexCount);
  let cursor = 0;
  let out = 0;
  while (cursor < spans.length) {
    const command = spans[cursor++];
    const quad = command & 1;
    const count = command >>> 1;
    const start = cursor;
    cursor += 3 + quad;
    const steps = cursor;
    if (count > 1) cursor += 3 + quad;
    for (let i = 0; i < count; i++) {
      const a = spans[start] + (i ? i * spans[steps] : 0);
      const b = spans[start + 1] + (i ? i * spans[steps + 1] : 0);
      const c = spans[start + 2] + (i ? i * spans[steps + 2] : 0);
      indices[out++] = a;
      indices[out++] = b;
      indices[out++] = c;
      if (quad) {
        indices[out++] = a;
        indices[out++] = c;
        indices[out++] = spans[start + 3] + (i ? i * spans[steps + 3] : 0);
      }
    }
  }
  if (out !== indexCount) throw new Error('Incomplete cue table surface');
  return indices;
}

// Reconstruct measured cue-table surfaces without loading an entire glTF
// scene. Each delta path walks one axis of a profile. All blocks are aligned
// to four bytes by scripts/cueTableProfile.mjs, including short index runs.
export function decodeGeometry(bytes) {
  const data = inflateSync(bytes);
  let offset = data.byteOffset;
  function take(Type, length) {
    const values = new Type(data.buffer, offset, length);
    offset += (values.byteLength + 3) & ~3;
    return values;
  }

  const header = new TextDecoder().decode(take(Uint8Array, take(Uint32Array, 1)[0]));
  const { attributes, spanLength, indexCount, indexWidth } = JSON.parse(header);
  const geometry = new BufferGeometry();
  for (const { name, count, axes, normalized } of attributes) {
    const stride = axes.length;
    const output = new Float32Array(count * stride);
    const bits = new Uint32Array(output.buffer);
    for (let axis = 0; axis < stride; axis++) {
      const size = axes[axis];
      const samples = take(Uint32Array, size || count);
      if (!size) {
        for (let i = 0; i < count; i++) bits[i * stride + axis] = samples[i];
        continue;
      }
      const steps = take(size <= 256 ? Uint8Array : Uint16Array, count);
      const mask = size <= 256 ? 255 : 65535;
      let sample = 0;
      for (let i = 0; i < count; i++) {
        sample = (sample + steps[i]) & mask;
        bits[i * stride + axis] = samples[sample];
      }
    }
    geometry.setAttribute(name, new BufferAttribute(output, stride, normalized));
  }
  if (spanLength) {
    const spans = take(indexWidth === 2 ? Uint16Array : Uint32Array, spanLength);
    geometry.setIndex(new BufferAttribute(buildFaces(spans, indexCount), 1));
  } else if (indexCount) {
    // Own the index separately so the inflated profiles can be collected.
    const indices = take(indexWidth === 2 ? Uint16Array : Uint32Array, indexCount).slice();
    for (let i = 1; i < indices.length; i++) indices[i] += indices[i - 1];
    geometry.setIndex(new BufferAttribute(indices, 1));
  }
  return geometry;
}
