// Career-only local setting; historic story/racing and shared render targets stay untouched.
export const CAREER_FRAME_RATES = Object.freeze([50, 60]);
export const CAREER_FRAME_RATE_KEY = 'tirana-streets:career-target-fps:v1';
export function careerTargetFps(value) { return value === 50 ? 50 : 60; }
export function readCareerTargetFps(storage, fallback) {
  try {
    const stored = storage?.getItem(CAREER_FRAME_RATE_KEY);
    return careerTargetFps(stored === null || stored === undefined ? fallback : Number(stored));
  } catch { return careerTargetFps(fallback); }
}

const DURATION = 60000;
const BUDGET = 1000 / 60;
// Optional on-device measurement, not an adaptive quality input. A snapshot
// measures continuous completed-frame wall time, not simulation dt.
// One sort per completed minute; only one small progress receipt per second.
export class CareerFrameBenchmark {
  #intervals;
  #last;
  #key;
  #count = 0;
  #elapsed = 0;
  #overBudget = 0;
  #receipt;
  #publishedSecond = -1;
  #callbackLast;
  #callbackCount = 0;
  #callbackElapsed = 0;

  suspend() {
    this.#last = this.#key = this.#receipt = undefined;
    this.#count = this.#elapsed = this.#overBudget = 0;
    this.#publishedSecond = -1;
    this.#callbackLast = undefined;
    this.#callbackCount = this.#callbackElapsed = 0;
  }

  // Observed rAF callbacks may be throttled by long frames. Count them
  // independently of completed-render intervals; this is not panel Hz.
  recordCallback(now) {
    if (this.#last === undefined || this.#receipt?.phase === 'complete' || !Number.isFinite(now)) return;
    const previous = this.#callbackLast;
    if (previous !== undefined && now <= previous) return;
    this.#callbackLast = now;
    if (previous === undefined) return;
    this.#callbackElapsed += now - previous;
    this.#callbackCount++;
  }

  record(now, active, key) {
    if (!active || !Number.isFinite(now)) { this.suspend(); return undefined; }
    if (this.#key !== key || (this.#last !== undefined && now < this.#last)) {
      this.suspend();
      this.#key = key;
    }
    if (this.#receipt?.phase === 'complete') return this.#receipt;
    const previous = this.#last;
    this.#last = now;
    if (previous === undefined) {
      this.#intervals ??= new Float64Array(7201);
      this.#publishedSecond = 0;
      return this.#receipt = {phase: 'progress', seconds: 0};
    }
    const elapsed = now - previous;
    if (elapsed <= 0) return this.#receipt;
    // A 60 FPS capped Career cannot exceed this capacity during one minute.
    // Fail closed on invalid/unsupported clocks, never discard slow intervals.
    if (this.#count === this.#intervals.length) { this.suspend(); return undefined; }
    this.#intervals[this.#count++] = elapsed;
    this.#elapsed += elapsed;
    if (elapsed > BUDGET + 1e-7) this.#overBudget++;
    if (this.#elapsed + 1e-7 >= DURATION) {
      const sorted = this.#intervals.subarray(0, this.#count).sort();
      const percentile = fraction => sorted[Math.ceil(this.#count * fraction) - 1];
      return this.#receipt = {
        phase: 'complete', durationMs: this.#elapsed, samples: this.#count,
        fps: this.#count * 1000 / this.#elapsed,
        p50: percentile(.5), p95: percentile(.95), p99: percentile(.99),
        longestMs: sorted[this.#count - 1], overBudget: this.#overBudget,
        callbackHz: this.#callbackElapsed > 0 ? this.#callbackCount * 1000 / this.#callbackElapsed : undefined,
        callbackIntervals: this.#callbackCount, callbackDurationMs: this.#callbackElapsed
      };
    }
    const second = Math.floor(this.#elapsed / 1000);
    if (second !== this.#publishedSecond) {
      this.#publishedSecond = second;
      this.#receipt = {phase: 'progress', seconds: second};
    }
    return this.#receipt;
  }
}
