// Opt-in notification only: pack lookup is not actual transfer progress.
// Weak ownership prevents retained entries after an abandoned request.
const starts = new WeakMap();
let enabled = false;
export function enablePackTransferStart() { enabled = true; }
export function watchPackTransferStart(signal, onStart) {
  if (!enabled) return false;
  starts.set(signal, onStart);
  return true;
}
export function hasPackTransferStart(signal) { return starts.has(signal); }
export function forgetPackTransferStart(signal) { starts.delete(signal); }
export function notifyPackTransferStart(signal) {
  const onStart = starts.get(signal);
  starts.delete(signal);
  onStart?.();
}
// CacheStorage promises cannot be canceled. Release the application caller
// promptly on abort, while consuming a later cache success/rejection safely.
export function waitForPackLookup(lookup, signal) {
  return new Promise((resolve,reject) => {
    const stop=()=>reject(signal.reason);
    if (signal.aborted) stop();
    else signal.addEventListener('abort',stop,{once:true});
    Promise.resolve(lookup).then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
  });
}
