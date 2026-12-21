// Keep the free local match playable even if the preferred models are stalled.
export async function resolveLocalChessInitialSet(preferred, buildFallback, timeoutMs = 9000) {
  let timer;
  try {
    const deadline = new Promise((resolve) => {
      timer = setTimeout(() => resolve(null), timeoutMs);
    });
    const set = await Promise.race([Promise.resolve(preferred).catch(() => null), deadline]);
    return set ?? buildFallback();
  } finally {
    clearTimeout(timer);
  }
}
