/**
 * Sound output must not block a turn on browsers that deny Web Audio.
 * Call without an effect during the accepted tap to unlock deferred SFX.
 */
export function runFourInRowAudio(ref, effect = () => {}, {
  runtime = globalThis, allowCreate = true
} = {}) {
  try {
    if (!ref.current && allowCreate) {
      const Context = runtime.AudioContext || runtime.webkitAudioContext;
      if (typeof Context !== 'function') return false;
      ref.current = new Context();
    }
    const ctx = ref.current;
    if (!ctx || ctx.state === 'closed') return false;
    if (ctx.state === 'suspended') void Promise.resolve(ctx.resume()).catch(() => {});
    effect(ctx);
    return true;
  } catch {
    return false;
  }
}
