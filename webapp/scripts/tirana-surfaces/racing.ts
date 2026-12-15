// Use the game's own camera and driver in the local free-roam scene.
// Advance RAF on a fixed clock so asset download time cannot move the kart.
import { KartRenderer } from '../../src/games/kartroyale/renderer';
import { makeTrack } from '../../src/games/kartroyale/simulation.mjs';

async function boot() {
  const start = performance.now();
  const game = new KartRenderer(
    document.querySelector('main')!,
    () => {},
    () => {},
    (message) => {
      if (message) throw new Error(message);
    }
  );
  const c = game as any;
  cancelAnimationFrame(c.raf);
  game.setQuality('high');
  await game.load();
  console.log('qa loaded', Math.round(performance.now() - start));
  game.setCameraMode('driver');
  game.startLocal(makeTrack().id, 'normal', true);
  console.log('qa course', c.track.name);
  let now = c.last;
  const r = c.renderer,
    gl = r.getContext(),
    pixel = new Uint8Array(4);
  function tick() {
    now += 1000 / 30;
    c.animate(now);
    cancelAnimationFrame(c.raf);
  }
  function flush() {
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
  }
  window.capture = async (name) => {
    const draw = c.relief.draw;
    c.relief.draw = () => {};
    for (let i = 0; i < 120; i++) {
      tick();
      if (i % 3 === 0) await new Promise((resolve) => setTimeout(resolve, 60));
    }
    c.relief.draw = draw;
    game.setCameraMode('driver');
    tick();
    flush();
    console.log('qa first', Math.round(performance.now() - start));
    const frame = [];
    for (let i = 0; i < 4; i++) {
      const t = performance.now();
      tick();
      flush();
      frame.push(+(performance.now() - t).toFixed(1));
    }
    return {
      image: r.domElement.toDataURL('image/jpeg', 0.96).split(',')[1],
      name,
      clock: 'day',
      sky: c.track.name,
      position: c.camera.position.toArray(),
      direction: c.camera.quaternion.toArray(),
      fov: c.camera.fov,
      frame,
      render: { ...r.info.render },
      memory: { ...r.info.memory },
      error: gl.getError()
    };
  };
  window.ready = ['racing'];
}
boot().catch((error) => {
  console.error(error.stack);
  window.failed = true;
});
