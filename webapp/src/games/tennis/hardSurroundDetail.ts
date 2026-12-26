import * as THREE from 'three';

// Native rerender of the authored hard-blue run-off only. The original
// 512px courtTexture remains the complete immediate fallback. Four times
// the original sample count at half logical grain size gives native 1K
// detail without recoloring the court, scaling up an old bitmap or loading
// an external texture. Each idle slice preserves the same RNG/draw order.
const GRAIN_COUNT = 26000 * 4;
const SLICE_OPERATIONS = 2048;
const SLICE_BUDGET_MS = 4;

export function createHardSurroundDetailJob(onReady: (texture: THREE.Texture | null) => void): () => void {
  let cancelled = false, complete = false, index = 0, seed = 8423;
  let canvas: HTMLCanvasElement | null = null;
  let ctx: CanvasRenderingContext2D | null = null;
  let cancelPending: (() => void) | undefined;
  const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  function finish(texture: THREE.Texture | null) {
    complete = true;
    canvas = null;
    ctx = null;
    if (!cancelled) onReady(texture);
  }
  function slice(deadline?: IdleDeadline) {
    cancelPending = undefined;
    if (cancelled || complete) return;
    const start = performance.now();
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.width = canvas.height = 1024;
      ctx = canvas.getContext('2d');
      if (!ctx) { finish(null); return; }
      ctx.scale(2, 2);
      ctx.fillStyle = '#123455';
      ctx.fillRect(0, 0, 512, 512);
    }
    let count = 0;
    while (index < GRAIN_COUNT && count < SLICE_OPERATIONS &&
      (count === 0 || (performance.now() - start < SLICE_BUDGET_MS &&
        (!deadline || deadline.didTimeout || deadline.timeRemaining() > .5)))) {
      ctx!.fillStyle = random() > .5 ? '#f3e4bd11' : '#15281d10';
      ctx!.fillRect(random() * 512, random() * 512, .5, .5);
      index++;
      count++;
    }
    if (index < GRAIN_COUNT) { schedule(); return; }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 5);
    texture.anisotropy = 4;
    finish(texture);
  }
  function schedule() {
    if (typeof window.requestIdleCallback === 'function' && typeof window.cancelIdleCallback === 'function') {
      const id = window.requestIdleCallback(slice, {timeout: 250});
      cancelPending = () => window.cancelIdleCallback(id);
    } else {
      // On engines without idle callbacks yield between the same bounded
      // work slices rather than building a full image in an input frame.
      const id = window.setTimeout(() => slice(), 16);
      cancelPending = () => window.clearTimeout(id);
    }
  }
  schedule();
  return () => {
    if (complete || cancelled) return;
    cancelled = true;
    cancelPending?.();
    cancelPending = undefined;
    if (canvas) canvas.width = canvas.height = 0;
    canvas = null;
    ctx = null;
  };
}
