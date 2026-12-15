// QA entry only. Use the production city renderer without a match, HUD or
// player. All camera positions are fixed in shared world coordinates.
import { CityRenderer } from '../../src/games/tiranastreets-november/renderer';
import { environmentAt } from '../../src/games/tirana-environment/weatherCore.mjs';
import { groundHeight } from '../../src/games/tirana-east/terrainCore.mjs';
import * as T from 'three';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const start = performance.now();
const day = 3960;
const cameras: Record<string, number[]> = {
  dhjetori: [-1181.66, 158.76, 1.66, -1275.95, 198.05, 2.6, day],
  kavaja: [-726.1, -41.5, 1.66, -731.1, -53.7, 7.6, day],
  blloku: [-347, 624.4, 1.66, -350.7, 607.1, 6.3, day],
  astir: [-3010.17, -774.6, 1.37, -3009.54, -729.24, 2.35, day],
  frontage: [-730.4, -47.25, 1.66, -728.85, -53.7, 3.95, day],
  night: [-347, 624.4, 1.66, -350.7, 607.1, 6.3, 3600]
};
async function boot() {
  const city = new CityRenderer(document.querySelector('main')!, { sceneryOnly: true });
  const c = city as any;
  c.setQuality('high');
  c.renderer.setPixelRatio(1);
  c.camera.far = 205;
  c.atmosphere.setPresentation(() => environmentAt(day, 1));
  const setup = performance.now();
  console.log('qa setup', Math.round(setup - start));
  await city.load();
  const loaded = performance.now();
  console.log('qa loaded', Math.round(loaded - start));
  const gl = c.renderer.getContext();
  const draw = c.renderer.render.bind(c.renderer);
  const readPixel = new Uint8Array(4);
  function flush() {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, readPixel);
  }
  const renderer = gl.getExtension('WEBGL_debug_renderer_info');
  console.log('qa graphics', renderer && gl.getParameter(renderer.UNMASKED_RENDERER_WEBGL));
  let clock = 0;
  window.capture = async (name: string, override?: number[]) => {
    const [x, z, h, tx, tz, th, env] = override ?? cameras[name];
    c.atmosphere.setPresentation(() => environmentAt(env, 1));
    const base = groundHeight(x, z);
    const target = new T.Vector3(tx, th + base, tz);
    c.camera.position.set(x, base + h, z);
    c.camera.fov = 62;
    c.camera.updateProjectionMatrix();
    c.camera.lookAt(target);
    c.camera.updateMatrixWorld();
    function tick() {
      clock += 1 / 30;
      city.render(null, '', 1 / 30, false, { elapsed: clock, target });
    }
    if (!clock) {
      tick();
      flush();
      console.log('qa first', Math.round(performance.now() - start));
    }
    // Settle streaming in both revisions without drawing hidden update steps.
    c.renderer.render = () => {};
    for (let i = 0; i < 80; i++) {
      tick();
      if (i % 4 === 0) await sleep(30);
    }
    let k = 0;
    const nearby = () =>
      [...c.urbanRoads.cache].some(
        (p) => p.root?.visible && !p.paving && Math.hypot(p.x - x, p.z - z) < 218
      );
    while (k++ < 1800 && nearby()) {
      c.urbanRoads.update(c.clock, c.camera.position, false);
      if (k % 20 === 0) await sleep(10);
    }
    await sleep(900);
    for (let i = 0; i < 8; i++) {
      tick();
      await sleep(48);
    }
    c.renderer.render = draw;
    tick();
    flush();
    const frame = [];
    for (let i = 0; i < 4; i++) {
      const t = performance.now();
      tick();
      flush();
      frame.push(+(performance.now() - t).toFixed(1));
    }
    const info = c.renderer.info;
    return {
      image: c.renderer.domElement.toDataURL('image/jpeg', 0.96).split(',')[1],
      name,
      clock: c.atmosphere.current.clock,
      sky: c.atmosphere.current.name,
      position: c.camera.position.toArray(),
      frame,
      render: { ...info.render },
      memory: { ...info.memory },
      error: gl.getError()
    };
  };
  window.ready = Object.keys(cameras);
}
boot().catch((error) => {
  console.error(error.stack);
  window.failed = true;
});
