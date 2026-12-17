// A touch/pen drag starts only on the player's half, keeps ownership while
// crossing the projected half, and releases immediately on interruption.
export function bindAirHockeyPointer(surface, { canStart, onMove, onStop }) {
  let owner = null;
  const onDown = (event) => {
    if (owner !== null || event.isPrimary === false || event.button !== 0 || !canStart(event)) return;
    owner = event.pointerId;
    try { surface.setPointerCapture(event.pointerId); } catch {}
    onMove(event);
  };
  const onDrag = (event) => {
    if (event.pointerId === owner || (owner === null && event.pointerType === 'mouse'
      && event.buttons === 0 && canStart(event))) onMove(event);
  };
  const stop = (event) => {
    if (owner === null || (event?.pointerId != null && event.pointerId !== owner)) return;
    const pointer = owner;
    owner = null;
    if (surface.hasPointerCapture?.(pointer)) surface.releasePointerCapture(pointer);
    if (event?.type !== 'pointerup') onStop();
  };
  const onLeave = (event) => {
    if (owner !== null) return;
    if (event.pointerType === 'mouse') onStop();
  };
  const events = [
    ['pointerdown', onDown], ['pointermove', onDrag], ['pointerup', stop],
    ['pointercancel', stop], ['lostpointercapture', stop], ['pointerleave', onLeave]
  ];
  for (const [type, handler] of events) surface.addEventListener(type, handler);
  return {
    cancel() {
      if (owner !== null) stop();
      else onStop();
    },
    dispose() {
      stop();
      for (const [type, handler] of events) surface.removeEventListener(type, handler);
    }
  };
}
