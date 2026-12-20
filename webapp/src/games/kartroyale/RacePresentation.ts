export type Quality = 'auto' | 'high' | 'performance';

// Bound fragments, rather than relying on DPR alone. The same ratio that is
// crisp on a 390 px phone would oversample a large high-DPI desktop canvas.
const limits = {
  auto: { ratio: 2, pixels: 1_600_000 },
  high: { ratio: 2.5, pixels: 3_700_000 },
  performance: { ratio: 1, pixels: 1_050_000 }
};

/** Presentation budget only. Race simulation and input retain the native RAF. */
export class RacePresentation {
  ratio = 1;
  private ceiling = 1;
  private floor = 1;
  private quality: Quality = 'auto';
  private headroom = 0;
  private pressure = 0;
  private reducedDetail = false;
  private lastPaint = -Infinity;

  resize(width: number, height: number, dpr: number, quality: Quality) {
    const limit = limits[quality];
    const previous = this.ceiling;
    const native = Math.max(.5, dpr || 1);
    // A low-DPI display can still resolve thin rails via bounded supersampling.
    const requested=quality==='high'?Math.max(native,1.5):native;
    this.ceiling = Math.min(requested, limit.ratio,
      Math.max(.65, Math.sqrt(limit.pixels / Math.max(1, width * height))));
    this.floor = Math.min(this.ceiling, 1);
    // Keep the learned scale on rotation. New races start with a moderate
    // workload. Only sustained healthy frame rates pay for more resolution.
    const reset = this.quality !== quality || this.ceiling !== previous;
    if (reset) this.reducedDetail = false;
    this.quality = quality;
    if (quality !== 'auto') this.ratio = this.ceiling;
    else if (reset) this.ratio = Math.min(this.ceiling, 1.5);
    this.resetWindow();
    return this.ratio;
  }

  get battery() {
    return this.quality === 'performance' || this.reducedDetail;
  }

  resetWindow() {
    this.pressure = 0;
    this.headroom = 0;
    this.lastPaint = -Infinity;
  }

  /** Called at 1.5 second intervals, excluding hidden or static views. */
  sample(fps: number) {
    if (this.quality !== 'auto') return this.ratio;
    this.headroom = fps >= 56 ? this.headroom + 1 : 0;
    this.pressure = fps < 34 && this.ratio <= this.floor ? this.pressure + 1 : 0;
    if (this.pressure >= 2) this.reducedDetail = true;
    if (fps < 43) {
      this.ratio = Math.max(this.floor, this.ratio - (fps < 30 ? .25 : .125));
    } else if (this.headroom >= 3) {
      if (this.reducedDetail) this.reducedDetail = false;
      else this.ratio = Math.min(this.ceiling, this.ratio + .125);
      this.headroom = 0;
    }
    return this.ratio;
  }

  // Never gate a race frame, live network snapshots, or a replay. A slow
  // refresh on a static view still reveals newly decoded city textures.
  paint(now: number, resting: boolean, slowPan = false, preview = false) {
    // The next model, resize or restored context invalidates this preview
    // via resetWindow. A live race or completed garage always resumes.
    if (preview && this.lastPaint !== -Infinity) return false;
    const interval = resting ? 125 : slowPan ? 1000 / 30 - .5 : 0;
    if (now >= this.lastPaint && now - this.lastPaint < interval) return false;
    this.lastPaint = now;
    return true;
  }
}
