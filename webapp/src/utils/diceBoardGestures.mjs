// Snake and Ludo have two views of a single Three.js scene. The seated view
// takes one-finger look, the overhead view takes pinch and wheel zoom.
// Ludo additionally opts into seated zoom. A tap in either view commits
// on release, after any camera gesture has been ruled out.
export function bindDiceBoardGestures(canvas, {
  overhead, tap, look, endLook, zoom, tapContext = () => true, seatedZoom = false
}) {
  const doc = canvas.ownerDocument;
  const win = doc.defaultView;
  const contacts = new Map();
  let press = null;
  let looking = false;
  const layoutBounds = () => {
    const { left, top, right, bottom } = canvas.getBoundingClientRect();
    return [left, top, right, bottom];
  };

  function stopLook() {
    if (looking) endLook();
    looking = false;
  }

  function release(id) {
    contacts.delete(id);
    // The native WebView may already have dropped capture during a focus change.
    if (canvas.hasPointerCapture?.(id)) canvas.releasePointerCapture(id);
  }

  function cancel() {
    press = null;
    stopLook();
    for (const id of contacts.keys()) release(id);
  }

  function down(event) {
    const { pointerId: id, pointerType, clientX: x, clientY: y } = event;
    if (event.button !== 0 || contacts.has(id)) return;
    if (!contacts.size) {
      if (event.isPrimary === false) return;
      press = {
        x, y, time: event.timeStamp, overhead: overhead(), context: tapContext(),
        bounds: layoutBounds(),
        slop: pointerType === 'touch' ? 12 : 5
      };
    } else {
      // Never turn the last finger of a pinch into a click or a sudden look.
      press = null;
      stopLook();
    }
    contacts.set(id, { x, y, touch: pointerType === 'touch' });
    try {
      canvas.setPointerCapture?.(id);
    } catch {
      // The window handlers still see releases outside the board.
    }
  }

  function move(event) {
    const point = contacts.get(event.pointerId);
    if (!point) return;
    const { clientX: x, clientY: y } = event;
    const dx = x - point.x, dy = y - point.y;
    if (contacts.size === 2 && point.touch && (seatedZoom || overhead())) {
      const [a, b] = contacts.values();
      const other = point === a ? b : a;
      if (other.touch) {
        const before = Math.hypot(point.x - other.x, point.y - other.y);
        const after = Math.hypot(x - other.x, y - other.y);
        if (before > 8 && after > 8) zoom(before / after);
      }
    }
    point.x = x;
    point.y = y;
    if (!press) return;
    if (press.overhead !== overhead()) return cancel();
    if (!looking && Math.hypot(x - press.x, y - press.y) <= press.slop) return;
    if (press.overhead) {
      press = null;
      return;
    }
    looking = true;
    look(dx, dy);
  }

  function up(event) {
    if (!contacts.has(event.pointerId)) return;
    const candidate = press;
    press = null;
    release(event.pointerId);
    const dragged = looking;
    stopLook();
    if (!candidate || dragged || candidate.overhead !== overhead() ||
        candidate.context == null || candidate.context !== tapContext() ||
        event.timeStamp - candidate.time > 420 ||
        Math.hypot(event.clientX - candidate.x, event.clientY - candidate.y) > candidate.slop) return;
    // Rotation or a WebView inset change can reproject a different die/token
    // beneath the same finger before the browser emits a resize event.
    if (layoutBounds().some((value, index) => Math.abs(value - candidate.bounds[index]) > 0.5)) return;
    const rect = canvas.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX >= rect.right ||
        event.clientY < rect.top || event.clientY >= rect.bottom) return;
    tap(event);
  }

  function interrupt(event) {
    if (contacts.has(event.pointerId)) cancel();
  }
  function visibility() {
    if (doc.hidden) cancel();
  }
  function wheel(event) {
    if (!seatedZoom && !overhead()) return;
    event.preventDefault();
    const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 160 : 1);
    zoom(Math.exp(Math.max(-0.2, Math.min(0.2, delta * 0.0014))));
  }

  const capture = { capture: true };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('lostpointercapture', interrupt);
  canvas.addEventListener('wheel', wheel, { passive: false });
  canvas.addEventListener('webglcontextlost', cancel);
  win.addEventListener('pointerup', up, capture);
  win.addEventListener('pointercancel', interrupt, capture);
  win.addEventListener('blur', cancel);
  win.addEventListener('resize', cancel);
  win.addEventListener('pagehide', cancel);
  doc.addEventListener('visibilitychange', visibility);

  return {
    cancel,
    dispose() {
      cancel();
      canvas.removeEventListener('pointerdown', down);
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('lostpointercapture', interrupt);
      canvas.removeEventListener('wheel', wheel);
      canvas.removeEventListener('webglcontextlost', cancel);
      win.removeEventListener('pointerup', up, capture);
      win.removeEventListener('pointercancel', interrupt, capture);
      win.removeEventListener('blur', cancel);
      win.removeEventListener('resize', cancel);
      win.removeEventListener('pagehide', cancel);
      doc.removeEventListener('visibilitychange', visibility);
    }
  };
}

// Zoom about the live orbit target, including its height and the active camera
// direction. Re-aiming at the seated look target would shift the board on pinch.
export function zoomDiceBoard(camera, controls, scale) {
  if (!(scale > 0) || !Number.isFinite(scale)) return;
  const { target, minDistance, maxDistance } = controls;
  const radius = camera.position.distanceTo(target);
  const next = Math.min(maxDistance, Math.max(minDistance, radius * scale));
  camera.position.sub(target).setLength(next).add(target);
  controls.update();
}

// Preserve the previous 60 Hz response even at battery-saving frame rates.
export function recenterDiceBoardYaw(yaw, seconds) {
  const next = yaw * Math.pow(1 - 0.055, Math.max(0, seconds) * 60);
  return Math.abs(next) < 1e-4 ? 0 : next;
}
