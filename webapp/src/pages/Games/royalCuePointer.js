import { spinFromScreenPoint } from './poolRoyaleSpinUtils.js';

// A single contact owns a cue control until release. Some mobile WebViews
// reject pointer capture, so fall back to the window for that gesture only.
export function trackCuePointer(target, pointerId, move, end) {
  const doc = target.ownerDocument;
  const view = doc?.defaultView;
  let events = target;
  try {
    target.setPointerCapture(pointerId);
    if (target.hasPointerCapture?.(pointerId) === false) events = view || target;
  } catch {
    events = view || target;
  }

  let active = true;
  function detach() {
    if (!active) return;
    active = false;
    events.removeEventListener('pointermove', onMove);
    events.removeEventListener('pointerup', onRelease);
    events.removeEventListener('pointercancel', onCancel);
    target.removeEventListener('lostpointercapture', onCancel);
    view?.removeEventListener('blur', cancel);
    view?.removeEventListener('pagehide', cancel);
    doc?.removeEventListener('visibilitychange', onVisibility);
    try { target.releasePointerCapture(pointerId); } catch { /* capture already lost */ }
  }
  function cancel() {
    if (!active) return;
    detach();
    end(null);
  }
  function onVisibility() {
    if (doc.hidden) cancel();
  }
  function onCancel(event) {
    if (event.pointerId === pointerId) cancel();
  }
  function onMove(event) {
    if (!active || event.pointerId !== pointerId) return;
    if (event.pointerType === 'mouse' && event.buttons === 0) return cancel();
    move(event);
  }
  function onRelease(event) {
    if (!active || event.pointerId !== pointerId) return;
    detach();
    end(event);
  }
  events.addEventListener('pointermove', onMove);
  events.addEventListener('pointerup', onRelease);
  events.addEventListener('pointercancel', onCancel);
  target.addEventListener('lostpointercapture', onCancel);
  view?.addEventListener('blur', cancel);
  view?.addEventListener('pagehide', cancel);
  doc?.addEventListener('visibilitychange', onVisibility);
  return detach;
}

export function bindRoyalSpinDial(box, busy, applySpin) {
  let detach;
  const sample = (event) => {
    if (!event || busy()) return;
    const { clientX, clientY } = event;
    if (!Number.isFinite(clientX) || !Number.isFinite(clientY)) return;
    const rect = box.getBoundingClientRect();
    if (!(rect.width > 0 && rect.height > 0)) return;
    applySpin(spinFromScreenPoint(clientX, clientY, rect));
  };
  function down(event) {
    if (detach || busy() || (event.button != null && event.button !== 0)) return;
    event.preventDefault();
    event.stopPropagation();
    detach = trackCuePointer(box, event.pointerId, sample, (release) => {
      detach = null;
      // Use the actual release point, even if the last move was coalesced.
      // Cancellation keeps the previous sample and ignores synthetic (0,0).
      sample(release);
    });
    sample(event);
  }
  box.addEventListener('pointerdown', down);
  return () => {
    detach?.();
    box.removeEventListener('pointerdown', down);
  };
}

// The aiming loop also renders the opponent's dial. Only dirty the HUD when
// its actual display changes, and let detached replay/turn nodes be collected.
const painted = new WeakMap();
export function paintRoyalSpinDot(dot, x, y, hasSpin, blocked) {
  let last = painted.get(dot);
  if (!last) {
    last = {};
    painted.set(dot, last);
  }
  if (last.x !== x) dot.style.left = `${50 + x * 50}%`;
  if (last.y !== y) dot.style.top = `${50 + y * 50}%`;
  if (last.hasSpin !== hasSpin) dot.style.backgroundColor = hasSpin ? '#facc15' : '#dc2626';
  if (last.blocked !== blocked) dot.dataset.blocked = blocked ? '1' : '0';
  last.x = x;
  last.y = y;
  last.hasSpin = hasSpin;
  last.blocked = blocked;
}
