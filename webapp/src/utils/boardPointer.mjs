// A camera drag and a tap share one canvas. Touch devices can synthesize a
// click after touchend. Select squares on release by default. Ludo already
// acts on press, so it must keep that contact until release even on multi-touch.
export function bindBoardPointer(canvas, { start, move, end, tap, claimOnPress = false }) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const capture = {capture: claimOnPress, passive: false};
  let gesture = null;
  const moved = event => Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) > gesture.slop;

  function finish(event) {
    const { id, dragged, ownsCapture } = gesture;
    const isTap = !claimOnPress && event && !dragged && !moved(event);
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
      if (!claimOnPress && gesture.id !== event.pointerId) cancel();
      return;
    }
    if (event.isPrimary === false || event.button !== 0) return;
    // A custom drag can disable OrbitControls in the capture phase. Let
    // unclaimed presses through without ever acquiring pointer capture.
    if (claimOnPress && !start(event)) return;
    gesture = {
      id: event.pointerId, x: event.clientX, y: event.clientY,
      slop: event.pointerType === 'touch' ? 10 : 5, dragged: false,
      ownsCapture: !canvas.hasPointerCapture?.(event.pointerId)
    };
    if (gesture.ownsCapture) {
      try {
        canvas.setPointerCapture?.(event.pointerId);
      } catch {
        // A WebView switching focus can already have dropped this touch.
        // Window release and cancellation handlers still close the gesture.
        gesture.ownsCapture = false;
      }
    }
    if (!claimOnPress) start(event);
  }
  function drag(event) {
    if (!gesture || event.pointerId !== gesture.id) return;
    if (!claimOnPress && !gesture.dragged && !moved(event)) return;
    gesture.dragged = true;
    move(event);
  }
  function up(event) {
    if (gesture && event.pointerId === gesture.id) finish(event);
  }
  function interrupted(event) {
    if (gesture && event.pointerId === gesture.id) cancel();
  }
  const visibility = () => { if (doc.hidden) cancel(); };

  canvas.addEventListener('pointerdown', down, capture);
  canvas.addEventListener('pointermove', drag);
  canvas.addEventListener('lostpointercapture', interrupted);
  win.addEventListener('pointerup', up, capture);
  win.addEventListener('pointercancel', interrupted, capture);
  win.addEventListener('blur', cancel);
  win.addEventListener('pagehide', cancel);
  doc.addEventListener('visibilitychange', visibility);
  return () => {
    cancel();
    canvas.removeEventListener('pointerdown', down, capture);
    canvas.removeEventListener('pointermove', drag);
    canvas.removeEventListener('lostpointercapture', interrupted);
    win.removeEventListener('pointerup', up, capture);
    win.removeEventListener('pointercancel', interrupted, capture);
    win.removeEventListener('blur', cancel);
    win.removeEventListener('pagehide', cancel);
    doc.removeEventListener('visibilitychange', visibility);
  };
}
