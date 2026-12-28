type TimerExtension = { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number };

/** Optional Career diagnostics. Sample at most four draws per second, reusing
 * one query only after its previous result is available. Never wait for GPU
 * completion or feed these sparse samples into the quality controller. */
export class CareerGpuTimer {
  private gl?: WebGL2RenderingContext;
  private ext?: TimerExtension;
  private query?: WebGLQuery;
  private recording = false;
  private pollAt = 0;
  private sampledAt = 0;
  ms?: number;

  constructor(context: WebGLRenderingContext | WebGL2RenderingContext) {
    if (!('createQuery' in context) || context.isContextLost()) return;
    try {
      this.ext = context.getExtension('EXT_disjoint_timer_query_webgl2') ?? undefined;
      if (this.ext) this.gl = context;
    } catch { /* Some WebViews block the extension. Keep CPU frame statistics. */ }
  }

  begin(now: number) {
    const {gl, ext} = this;
    if (!gl || !ext || this.recording || now < this.pollAt) return;
    this.pollAt = now + 250;
    if (now - this.sampledAt > 2000) this.ms = undefined;
    try {
      if (gl.isContextLost()) return this.dispose();
      // Leave a different profiler's active query and its disjoint flag alone.
      if (gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY)) return;
      if (this.query) {
        if (!gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) return;
        if (gl.getParameter(ext.GPU_DISJOINT_EXT)) {
          this.ms = undefined;
        } else {
          const ns = gl.getQueryParameter(this.query, gl.QUERY_RESULT);
          this.ms = Number.isFinite(ns) && ns > 0 ? ns / 1e6 : undefined;
          this.sampledAt = now;
        }
      } else {
        gl.getParameter(ext.GPU_DISJOINT_EXT); // Clear a prior discontinuity before the first draw.
        this.query = gl.createQuery() ?? undefined;
        if (!this.query) return this.dispose();
      }
      gl.beginQuery(ext.TIME_ELAPSED_EXT, this.query);
      this.recording = true;
    } catch { this.dispose(); }
  }

  end() {
    if (!this.recording || !this.gl || !this.ext) return;
    this.recording = false;
    try {
      const target = this.ext.TIME_ELAPSED_EXT;
      if (this.gl.isContextLost() || this.gl.getQuery(target, this.gl.CURRENT_QUERY) !== this.query) {
        return this.dispose();
      }
      this.gl.endQuery(target);
    } catch { this.dispose(); }
  }

  dispose() {
    const {gl, ext, query} = this;
    try {
      if (gl && ext && query && !gl.isContextLost()) {
        if (this.recording && gl.getQuery(ext.TIME_ELAPSED_EXT, gl.CURRENT_QUERY) === query) {
          gl.endQuery(ext.TIME_ELAPSED_EXT);
        }
        gl.deleteQuery(query);
      }
    } catch { /* A context may be torn down between the guard and deletion. */ }
    this.recording = false;
    this.gl = this.ext = this.query = this.ms = undefined;
  }
}
