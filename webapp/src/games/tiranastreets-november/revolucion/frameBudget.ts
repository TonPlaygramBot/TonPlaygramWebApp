import { Vector2, type WebGLRenderer } from 'three';
import { DynamicResolution, GRAPHICS_PROFILES } from '../graphicsQuality';
import { renderPixelRatio } from '../renderSettings';

// Revolucion runs CityRenderer in scenery-only mode. Its normal career
// governor requires a full world state, so sample the same resolution policy
// here without changing the shared renderer, assets, or shadow preset.
export function streetResolution(renderer: Pick<WebGLRenderer, 'getSize' | 'getPixelRatio' | 'setDrawingBufferSize'>) {
  const size = new Vector2();
  const governor = new DynamicResolution();
  let seconds = 0, frames = 0;
  return (dt: number, active: boolean, deviceRatio: number) => {
    if (!active) {
      seconds = frames = 0;
      if (governor.scale === 1) return;
      governor.reset();
    } else if (dt > 0) {
      frames++;
      seconds += dt;
      if (seconds >= 2) {
        governor.sample(frames / seconds, 30);
        frames = seconds = 0;
      } else if (governor.scale === 1) return;
    } else return;
    // A resize may have restored the renderer's original ratio. Recompute
    // from logical dimensions instead of compounding the previous scale.
    renderer.getSize(size);
    const ratio = renderPixelRatio(size.x, size.y, deviceRatio, GRAPHICS_PROFILES.battery.pixelRatio) * governor.scale;
    if (Math.abs(ratio - renderer.getPixelRatio()) > .001) renderer.setDrawingBufferSize(size.x, size.y, ratio);
  };
}
