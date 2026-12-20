// Offline only. Run with Node after installing the root and webapp dependencies.
// The shop, match and receipt can show the same sculptures without another GPU context.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const output = new URL('../public/assets/gifts/game/', import.meta.url);
const bundle = await build({
  stdin: {
    resolveDir: fileURLToPath(new URL('../src/components/gifts/', import.meta.url)),
    contents: `
      import * as T from 'three';
      import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
      import { buildGameSculpture } from './gameSculpture.ts';
      import { GAME_SETS } from './gameGear.js';
      import { GIFT_BY_ID } from '../../utils/nftGifts.js';
      window.renderShelf = (${renderShelf.toString()})(T, RoomEnvironment, buildGameSculpture, GAME_SETS, GIFT_BY_ID);
    `
  },
  bundle: true,
  write: false
});

function renderShelf(T, RoomEnvironment, sculpt, sets, catalog) {
  const size = 192;
  const renderer = new T.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true
  });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.setClearColor(0, 0);
  const scene = new T.Scene();
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
  const room = new RoomEnvironment();
  const pmrem = new T.PMREMGenerator(renderer);
  const env = pmrem.fromScene(room, 0.04);
  room.dispose();
  pmrem.dispose();
  scene.environment = env.texture;
  scene.add(new T.HemisphereLight('#ffffff', '#877892', 0.78));
  for (const [tint, strength, x, y, z] of [
    ['#fff3d9', 1.91, 3, 5, 4],
    ['#b3d9ff', 1.43, -4, 2, -2]
  ]) {
    const light = new T.DirectionalLight(tint, strength);
    light.position.set(x, y, z);
    scene.add(light);
  }
  return (family) => {
    const rows = {};
    // Keep the common shader resident between renders, including on software WebGL.
    const finishes = new Set();
    for (const [, model, ids] of Object.values(sets)) {
      if (family && family !== model) continue;
      const keys = ids.split(' ');
      renderer.setSize(keys.length * size, size);
      renderer.setScissorTest(true);
      keys.forEach((id, slot) => {
        const obj = sculpt(catalog[id]);
        scene.add(obj);
        // Fit each silhouette, including the tip of the dart and the far tyre edge.
        camera.position.set(
          model === 'die' ? 3.7 : 1.9,
          model === 'puck' ? 3.7 : model === 'die' ? 3.2 : 1.5,
          5.25
        );
        camera.lookAt(0, 0, 0);
        camera.updateMatrixWorld();
        obj.updateMatrixWorld(true);
        const box = new T.Box3();
        const point = new T.Vector3();
        obj.traverse((m) => {
          if (!m.isMesh) return;
          const positions = m.geometry.getAttribute('position');
          const matrix = new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse, m.matrixWorld);
          for (let i = 0; i < positions.count; i++)
            box.expandByPoint(point.fromBufferAttribute(positions, i).applyMatrix4(matrix));
        });
        const { x, y } = box.getCenter(new T.Vector3());
        const span = box.getSize(new T.Vector3());
        const h = 0.55 * Math.max(span.x, span.y);
        Object.assign(camera, {
          left: x - h,
          right: x + h,
          bottom: y - h,
          top: y + h
        });
        camera.updateProjectionMatrix();
        renderer.setViewport(slot * size, 0, size, size);
        renderer.setScissor(slot * size, 0, size, size);
        renderer.render(scene, camera);
        scene.remove(obj);
        obj.traverse((m) => {
          if (m.isMesh) {
            m.geometry.dispose();
            finishes.add(m.material);
          }
        });
      });
      rows[model] = renderer.domElement.toDataURL('image/webp', 0.91);
    }
    for (const material of finishes) material.dispose();
    env.dispose();
    renderer.dispose();
    return rows;
  };
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--disable-gpu-shader-disk-cache']
});
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const rows = await page.evaluate((family) => window.renderShelf(family), process.argv[2]);
  if (!Object.keys(rows).length) throw new Error('Unknown gift family');
  await mkdir(output, { recursive: true });
  for (const [model, data] of Object.entries(rows)) {
    if (!data.startsWith('data:image/webp;base64,')) throw new Error('Missing WebP for ' + model);
    const bytes = Buffer.from(data.split(',')[1], 'base64');
    await writeFile(new URL(model + '.webp', output), bytes);
    console.log(model, bytes.length);
  }
} finally {
  await browser.close();
}
