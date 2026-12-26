import { gearFor } from './gameGear.js';

const svgNS = 'http://www.w3.org/2000/svg';
const node = (name, attrs) => {
  const el = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};

// The live overlay stays passive. The try-out pad uses its own local coordinates
// and may capture touches that start inside it. Neither sees a game world target.
export function attachGameTool(host, gift, { preview = false } = {}) {
  const { tool } = gearFor(gift.id);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const root = node('svg', { 'aria-hidden': 'true', width: '100%', height: '100%' });
  Object.assign(root.style, {
    position: preview ? 'absolute' : 'fixed',
    inset: 0,
    zIndex: preview ? 1 : 9990,
    pointerEvents: 'none',
    overflow: 'hidden'
  });
  host.appendChild(root);
  const pointers = new Map(),
    fading = new Map();
  let timer;
  const updateClock = (p) => {
    const elapsed = Math.max(0, performance.now() - p.start);
    p.text.textContent = (elapsed / 1000).toFixed(1) + 's';
    p.dial.setAttribute('stroke-dashoffset', String(100 - (elapsed % 1000) / 10));
  };
  const update = () => {
    for (const p of pointers.values()) updateClock(p);
  };
  const clear = () => {
    clearInterval(timer);
    if (preview) {
      for (const id of pointers.keys()) if (host.hasPointerCapture?.(id)) host.releasePointerCapture(id);
    }
    pointers.clear();
    for (const t of fading.values()) clearTimeout(t);
    fading.clear();
    root.replaceChildren();
  };
  const move = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const x = e.clientX - p.left,
      y = e.clientY - p.top;
    p.mark.setAttribute('transform', `translate(${x} ${y})`);
    if (p.trail) {
      // Discard subpixel repeats instead of shortening the line on high-rate
      // touchscreens. Keep the live end connected even between samples.
      if (!p.points.length || Math.hypot(x - p.lastX, y - p.lastY) >= 4) {
        if (p.points.length >= 36) p.points.shift();
        p.points.push(x + ',' + y);
        p.lastX = x;
        p.lastY = y;
      }
      const path = p.points.join(' ') + ' ' + x + ',' + y;
      p.trail.setAttribute('points', path);
      p.shadow.setAttribute('points', path);
    }
    if (p.text) {
      p.text.setAttribute('x', Math.round(Math.max(30 - x, Math.min(0, p.width - 30 - x))));
      p.text.setAttribute('y', y < 61 ? 50 : -42);
    }
  };
  const down = (e) => {
    if (e.button !== 0 || pointers.size >= 5 || pointers.has(e.pointerId)) return;
    if (
      !preview &&
      (!(e.target instanceof Element) ||
        e.target.closest('input,textarea,select,a,[contenteditable=true],[role=dialog],.gift-overlay') ||
        document.querySelector('.gift-overlay'))
    )
      return;
    if (preview) host.setPointerCapture?.(e.pointerId);
    const { left, top, width } = preview
      ? host.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth };
    const group = node('g', {}),
      mark = node('g', {});
    const p = { group, mark, start: performance.now(), points: [], left, top, width };
    if (tool === 'drag') {
      p.trail = node('polyline', {
        fill: 'none',
        stroke: gift.color,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity: 0.85
      });
      p.shadow = p.trail.cloneNode();
      p.shadow.setAttribute('stroke', '#08101b');
      p.shadow.setAttribute('stroke-width', '6');
      p.shadow.setAttribute('opacity', '.68');
      group.append(p.shadow, p.trail);
    }
    const radius = tool === 'drag' ? 17 : 23;
    for (const [stroke, width] of [
      ['#08101b', 4],
      [tool === 'hold' ? '#66758c' : gift.accent, 2]
    ]) {
      mark.appendChild(
        node('circle', { r: radius, fill: 'none', stroke, 'stroke-width': width, opacity: 0.9 })
      );
    }
    mark.appendChild(node('circle', { r: 3, stroke: '#08101b', 'stroke-width': 1.5, fill: gift.accent }));
    if (tool === 'hold') {
      p.dial = node('circle', {
        r: radius,
        fill: 'none',
        stroke: gift.accent,
        'stroke-width': 3.5,
        pathLength: 100,
        'stroke-dasharray': '100 100',
        'stroke-linecap': 'round',
        transform: 'rotate(-90)'
      });
      mark.appendChild(p.dial);
      p.text = node('text', {
        'text-anchor': 'middle',
        'font-size': 14,
        'font-weight': 700,
        'paint-order': 'stroke',
        stroke: '#071220',
        'stroke-width': 4,
        fill: gift.accent
      });
      mark.appendChild(p.text);
    }
    group.appendChild(mark);
    root.appendChild(group);
    pointers.set(e.pointerId, p);
    move(e);
    if (p.text) {
      update();
      if (pointers.size === 1) timer = setInterval(update, 100);
    }
  };
  const end = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    pointers.delete(e.pointerId);
    if (!pointers.size) clearInterval(timer);
    if (e.type !== 'pointerup') {
      p.group.remove();
      return;
    }
    if (p.text) updateClock(p);
    if (fading.size >= 5) {
      const oldest = fading.keys().next().value;
      clearTimeout(fading.get(oldest));
      oldest.remove();
      fading.delete(oldest);
    }
    if (!reduced)
      p.group.animate?.([{ opacity: 1 }, { opacity: 0 }], {
        duration: preview ? 450 : 270,
        fill: 'forwards',
        delay: preview ? 550 : 0
      });
    fading.set(
      p.group,
      setTimeout(
        () => {
          p.group.remove();
          fading.delete(p.group);
        },
        preview ? 1010 : reduced ? 100 : 275
      )
    );
  };
  const listeners = {
    pointerdown: down,
    pointermove: move,
    pointercancel: end,
    pointerup: end
  };
  const target = preview ? host : window;
  if (preview) listeners.lostpointercapture = end;
  for (const [key, fn] of Object.entries(listeners))
    target.addEventListener(key, fn, { capture: true, passive: true });
  // Capture pointer events even over a canvas, but ignore focus changes between controls.
  window.addEventListener('blur', clear);
  window.addEventListener('pagehide', clear);
  window.addEventListener('resize', clear);
  document.addEventListener('visibilitychange', clear);
  return () => {
    for (const [key, fn] of Object.entries(listeners)) target.removeEventListener(key, fn, true);
    window.removeEventListener('blur', clear);
    window.removeEventListener('pagehide', clear);
    window.removeEventListener('resize', clear);
    document.removeEventListener('visibilitychange', clear);
    clear();
    root.remove();
  };
}
