/**
 * Start the optional visual transfer while the required model is in flight.
 * The owner's cancellation unsubscribes this consumer from the shared byte
 * cache; another scene using the URL keeps its own subscription. No GLTF
 * parse or GPU resources are created here. Optional failure is settled early.
 */
export function stageOptionalVisualBytes(owner, read) {
  const controller = new AbortController();
  const detach = () => owner.removeEventListener('abort', cancel);
  const cancel = () => { controller.abort(); detach(); };
  if (owner.aborted) cancel();
  else owner.addEventListener('abort', cancel, {once: true});
  const bytes = Promise.resolve().then(() => {
    if (controller.signal.aborted) return undefined;
    return read(controller.signal);
  }).then(
    result => controller.signal.aborted ? undefined : result,
    () => undefined
  ).finally(detach);
  return {bytes, cancel};
}
