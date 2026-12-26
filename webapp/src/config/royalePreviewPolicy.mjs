// No active public preview games. Retired implementations and saved records
// are retained for history, but stale deployment flags must not relaunch them.
export const ROYALE_PREVIEW_GAMES = Object.freeze([]);

export function resolveRoyalePreview(gates = {}, isNative = false) {
  return isNative ? [] : ROYALE_PREVIEW_GAMES.filter(({ id }) => gates[id] === 'true');
}
