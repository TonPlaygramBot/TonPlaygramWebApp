import { Vector2, type WebGLRenderer } from 'three';
import { currentDevicePreset, DynamicResolution, GRAPHICS_PROFILES, type GraphicsPreset } from '../graphicsQuality';
import { renderPixelRatio } from '../renderSettings';

export type StreetQuality = 'auto' | 'sharp';
const qualityKey = 'tirana27.revolucion.quality.v1';

export function readStreetQuality(): StreetQuality {
  try {
    return localStorage.getItem(qualityKey) === 'sharp' ? 'sharp' : 'auto';
  } catch {
    return 'auto';
  }
}

export function saveStreetQuality(quality: StreetQuality): StreetQuality {
  try {
    localStorage.setItem(qualityKey, quality);
  } catch {
    // A private WebView can still apply the user's choice for this play session.
  }
  return quality;
}

// Keep the mobile geometry and lighting budgets independent of the framebuffer.
// The shared renderer limits native DPR and caps the actual buffer at 2 MP.
const autoRatio = { battery: 1, balanced: 1.5, high: GRAPHICS_PROFILES.high.pixelRatio };

export function streetResolution(
  renderer: Pick<WebGLRenderer, 'getSize' | 'getPixelRatio' | 'setDrawingBufferSize'>,
  device: GraphicsPreset = typeof window === 'undefined' ? 'balanced' : currentDevicePreset()
) {
  const size = new Vector2();
  const governor = new DynamicResolution();
  let seconds = 0, frames = 0;
  let mode: StreetQuality | undefined;
  let width = 0, height = 0, dpr = 0, target = 0;

  return (dt: number, active: boolean, deviceRatio: number, quality?: StreetQuality) => {
    const next = active ? quality : undefined;
    if (!active || mode !== next) {
      seconds = frames = 0;
      if (!active && !mode && governor.scale === 1) return;
      governor.reset();
      mode = next;
      target = 0;
    }
    // Only Free Protest opts in. A paused resize or settings change can redraw
    // immediately without adding a zero-duration frame to the governor.
    if (active && dt > 0 && dt <= .5 && (typeof document === 'undefined' || !document.hidden)) {
      frames++;
      seconds += dt;
      // Shorten the window only during severe sustained load. Two consecutive
      // slow samples are still required, and recovery uses normal windows.
      if (seconds >= 2 || (mode && seconds >= 1 && frames < 20 * seconds)) {
        if (governor.sample(frames / seconds, 30)) target = 0;
        frames = seconds = 0;
      }
    } else {
      seconds = frames = 0;
    }

    renderer.getSize(size);
    if (!target || width !== size.x || height !== size.y || dpr !== deviceRatio) {
      width = size.x;
      height = size.y;
      dpr = deviceRatio;
      const requested = mode === 'sharp' ? 2.5 : mode ? autoRatio[device] : GRAPHICS_PROFILES.battery.pixelRatio;
      const ceiling = renderPixelRatio(width, height, dpr, requested);
      // A wide native-to-mobile range lets Sharp step down far enough during
      // dense gatherings. Other sessions retain the shared scale exactly.
      const floor = Math.min(ceiling * governor.minimum, .72);
      const load = (1 - governor.scale) / (1 - governor.minimum);
      target = mode ? ceiling - (ceiling - floor) * load : ceiling * governor.scale;
    }
    // CityRenderer's resize observer may also restore its original ratio.
    if (Math.abs(target - renderer.getPixelRatio()) > .001) renderer.setDrawingBufferSize(width, height, target);
  };
}
