import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from '../webapp/node_modules/three/build/three.module.js';
import { applyWoodTextures } from '../webapp/src/utils/woodMaterials.js';

function woodFixture(t) {
  const images = [];
  const requests = [];
  const saved = globalThis.document;
  t.after(() => { if (saved) globalThis.document = saved; else delete globalThis.document; });
  globalThis.document = {
    createElement() {
      const canvas = { getContext: () => ({
        createLinearGradient: () => ({ addColorStop() {} }),
        getImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) }),
        createImageData: () => ({ data: new Uint8ClampedArray(canvas.width * canvas.height * 4) }),
        putImageData() {}, fillRect() {}, beginPath() {}, ellipse() {}, fill() {}
      }) };
      images.push(canvas);
      return canvas;
    }
  };
  t.mock.method(THREE.TextureLoader.prototype, 'load', (url, complete, progress, fail) => {
    const texture = new THREE.Texture();
    requests.push({ texture, complete, fail });
    return texture;
  });
  return { images, requests };
}

const options = { textureSize: 16, roughnessSize: 8, hue: 25, sat: 0.4, light: 0.5, contrast: 0.3 };
test('shared table wood synthesizes one reusable pair, retaining separate per-rail UV transforms', t => {
  const { images } = woodFixture(t);
  const a = new THREE.MeshStandardMaterial();
  const b = new THREE.MeshStandardMaterial();
  const shared = { ...options, sharedKey: 'table-wood-test' };
  applyWoodTextures(a, shared);
  applyWoodTextures(b, { ...shared, repeat: { x: 2, y: 3 } });
  assert.deepEqual(images.map(c => c.width), [16, 8]);
  assert.equal(a.map.image, b.map.image);
  assert.deepEqual(a.map.repeat.toArray(), [1, 1]);
  assert.deepEqual(b.map.repeat.toArray(), [2, 3]);
});

test('online wood avoids unused fallbacks and delivers late images to every clone', t => {
  const { images, requests } = woodFixture(t);
  const surfaces = Array.from({ length: 4 }, () => new THREE.MeshStandardMaterial());
  for (const material of surfaces) applyWoodTextures(material, { ...options, mapUrl: 'online_diff.jpg' });
  assert.equal(requests.length, 3);
  assert.equal(images.length, 0);
  const versions = surfaces.map(m => m.map.version);
  for (const { texture, complete } of requests) {
    texture.image = { width: 2048 };
    complete(texture);
  }
  for (const [i, material] of surfaces.entries()) {
    assert.equal(material.map.image.width, 2048);
    assert.ok(material.map.version > versions[i]);
  }
  assert.equal(images.length, 0);
});

test('failed wood image requests synthesize the original-resolution maps only once', t => {
  const { images, requests } = woodFixture(t);
  t.mock.method(console, 'warn', () => {});
  const wood = { ...options, mapUrl: 'offline_diff.jpg' };
  const a = new THREE.MeshStandardMaterial();
  applyWoodTextures(a, wood);
  requests[0].fail(new Error('offline'));
  assert.equal(a.map.image.width, 16);
  assert.equal(images.length, 1);
  requests[1].fail(new Error('offline'));
  const b = new THREE.MeshStandardMaterial();
  applyWoodTextures(b, wood);
  assert.equal(b.roughnessMap.image.width, 8);
  assert.equal(a.map.image, b.map.image);
  assert.equal(images.length, 2);
});

test('pending shared maps render a finish tint and flat normal until WebGL can reallocate', t => {
  const { images, requests } = woodFixture(t);
  t.mock.method(console, 'warn', () => {});
  const saved = globalThis.ImageData;
  globalThis.ImageData = class {
    constructor(data, width, height) { Object.assign(this, { data, width, height }); }
  };
  t.after(() => { if (saved) globalThis.ImageData = saved; else delete globalThis.ImageData; });
  const wood = { ...options, mapUrl: 'delayed_diff.jpg' };
  const a = new THREE.MeshStandardMaterial();
  const b = new THREE.MeshStandardMaterial();
  applyWoodTextures(a, wood);
  applyWoodTextures(b, { ...wood, repeat: { x: 2, y: 3 }, rotation: .73 });
  assert.equal(requests.length, 3);
  assert.equal(images.length, 0);
  assert.equal(a.map.image, b.map.image);
  assert.equal(a.map.image.width, 1);
  assert.ok(a.map.image.data[0] > a.map.image.data[2] && a.map.image.data[2] > 0);
  assert.deepEqual([...a.roughnessMap.image.data], [46, 46, 46, 255]);
  assert.deepEqual([...a.normalMap.image.data], [128, 128, 255, 255]);
  const released = [];
  const uv = b.map;
  for (const map of [a.map, b.map]) map.addEventListener('dispose', () => released.push(map));
  const fullSize = { width: 2048, height: 1024 };
  requests[0].texture.image = fullSize;
  requests[0].complete(requests[0].texture);
  requests[1].fail(new Error('offline roughness'));
  requests[2].fail(new Error('offline normal'));
  assert.equal(released.length, 2);
  assert.equal(a.map.image, fullSize);
  assert.equal(b.map.image, fullSize);
  assert.equal(b.map, uv);
  assert.deepEqual(b.map.repeat.toArray(), [2, 3]);
  assert.equal(b.map.rotation, .73);
  assert.equal(b.roughnessMap.image.width, 8);
  assert.deepEqual([...b.normalMap.image.data], [128, 128, 255, 255]);
  assert.equal(images.length, 1);
});
