// A camera drag and a tap share one canvas. Touch devices can synthesize a
// click after touchend, so only commit through the owning pointer's release.
export function bindBoardPointer(canvas, { start, move, end, tap }) {
  let gesture = null;
  const moved = event => Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > gesture.slop;

  function finish(event) {
    const { id, dragged, ownsCapture } = gesture;
    const isTap = event && !dragged && !moved(event);
    gesture = null;
    if (ownsCapture && canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
    end(event);
    if (isTap) tap(event);
  }

  function cancel() {
    if (gesture) finish(null);
  }
  function down(event) {
    if (gesture) {
      // Leave the pinch itself to OrbitControls.
      if (gesture.id !== event.pointerId) cancel();
      return;
    }
    if (event.isPrimary === false || event.button !== 0) return;
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      slop: event.pointerType === 'touch' ? 10 : 5, dragged: false,
      ownsCapture: !canvas.hasPointerCapture?.(event.pointerId)
    };
    if (gesture.ownsCapture) canvas.setPointerCapture?.(event.pointerId);
    start(event);
  }
  function drag(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (!gesture.dragged && !moved(event)) return;
    gesture.dragged = true;
    move(event);
  }
  function up(event) {
    if (gesture && event.pointerId === gesture.id) finish(event);
  }
  function interrupted(event) {
    if (gesture && event.pointerId === gesture.id) cancel();
  }
  const visibility = () => { if (document.hidden) cancel(); };

  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('lostpointercapture', interrupted);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', interrupted);
  window.addEventListener('blur', cancel);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    cancel();
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', drag);
    canvas.removeEventListener('lostpointercapture', interrupted);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', interrupted);
    window.removeEventListener('blur', cancel);
    document.removeEventListener('visibilitychange', visibility);
  };
}
