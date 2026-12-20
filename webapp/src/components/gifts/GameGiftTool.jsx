import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getAccountInfo } from '../../utils/api.js';
import { getPlayerId } from '../../utils/telegram.js';
import { GIFT_BY_ID } from '../../utils/nftGifts.js';
import { gameAt, gearFor } from './gameGear.js';
import { equipGear, selectedGear } from './gearSelection.js';

const svgNS = 'http://www.w3.org/2000/svg';
const node = (name, attrs) => {
  const el = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, value);
  return el;
};

// Only equipped accounts mount a tool. The overlay never owns a game gesture
// and never receives a target, world transform or hidden match information.
export function attachGameTool(host, gift) {
  const { tool } = gearFor(gift.id);
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  const root = node('svg', { 'aria-hidden': 'true', width: '100%', height: '100%' });
  Object.assign(root.style, {
    position: 'fixed',
    inset: 0,
    zIndex: 9990,
    pointerEvents: 'none',
    overflow: 'hidden'
  });
  host.appendChild(root);
  const pointers = new Map(),
    fading = new Map();
  let timer;
  const update = () => {
    for (const p of pointers.values())
      if (p.text) {
        p.text.textContent = ((performance.now() - p.start) / 1000).toFixed(1) + 's';
      }
  };
  const clear = () => {
    clearInterval(timer);
    pointers.clear();
    for (const t of fading.values()) clearTimeout(t);
    fading.clear();
    root.replaceChildren();
  };
  const move = (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const x = e.clientX,
      y = e.clientY;
    p.mark.setAttribute('transform', `translate(${x} ${y})`);
    if (p.trail) {
      if (p.points.length >= 18) p.points.shift();
      p.points.push(x + ',' + y);
      p.trail.setAttribute('points', p.points.join(' '));
    }
    if (p.text) {
      p.text.setAttribute('x', Math.round(Math.max(24 - x, Math.min(0, window.innerWidth - 24 - x))));
      p.text.setAttribute('y', y < 58 ? 50 : -37);
    }
  };
  const down = (e) => {
    if (e.button !== 0 || pointers.size >= 5 || pointers.has(e.pointerId)) return;
    if (
      !(e.target instanceof Element) ||
      e.target.closest('input,textarea,select,a,[contenteditable=true],[role=dialog],.gift-overlay')
    )
      return;
    if (document.querySelector('.gift-overlay')) return;
    const group = node('g', {}),
      mark = node('g', {});
    const p = { group, mark, start: performance.now(), points: [] };
    if (tool === 'drag') {
      p.trail = node('polyline', {
        fill: 'none',
        stroke: gift.color,
        'stroke-width': 3,
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
        opacity: 0.85
      });
      group.appendChild(p.trail);
    }
    const radius = tool === 'tap' ? 23 : 17;
    for (const [stroke, width] of [
      ['#08101b', 4],
      [gift.accent, 2]
    ]) {
      mark.appendChild(
        node('circle', { r: radius, fill: 'none', stroke, 'stroke-width': width, opacity: 0.9 })
      );
    }
    if (tool === 'hold') {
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
    if (e.type === 'pointercancel') {
      p.group.remove();
      return;
    }
    if (fading.size >= 5) {
      const oldest = fading.keys().next().value;
      clearTimeout(fading.get(oldest));
      oldest.remove();
      fading.delete(oldest);
    }
    if (!reduced)
      p.group.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: 270, fill: 'forwards' });
    fading.set(
      p.group,
      setTimeout(
        () => {
          p.group.remove();
          fading.delete(p.group);
        },
        reduced ? 100 : 275
      )
    );
  };
  const listeners = {
    pointerdown: down,
    pointermove: move,
    pointercancel: end,
    pointerup: end,
    pagehide: clear
  };
  for (const [key, fn] of Object.entries(listeners))
    window.addEventListener(key, fn, { capture: true, passive: true });
  // Capture pointer events even over a canvas, but ignore focus changes between controls.
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  return () => {
    for (const [key, fn] of Object.entries(listeners)) window.removeEventListener(key, fn, true);
    window.removeEventListener('blur', clear);
    document.removeEventListener('visibilitychange', clear);
    clear();
    root.remove();
  };
}

export default function GameGiftTool() {
  const { pathname } = useLocation(),
    slug = gameAt(pathname);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const changed = (event) => {
      if (
        event.type === 'storage' &&
        event.key &&
        !event.key.startsWith('accountId') &&
        !event.key.startsWith('tpg.gameTool.v1.')
      )
        return;
      refresh((n) => n + 1);
    };
    const events = [
      'tpg:gear',
      'tpg:gifts-updated',
      'storage',
      'telegramAuthUpdated',
      'googleProfileUpdated'
    ];
    for (const name of events) window.addEventListener(name, changed);
    return () => {
      for (const name of events) window.removeEventListener(name, changed);
    };
  }, []);
  useEffect(() => {
    if (!slug) return;
    let disposed = false,
      detach;
    let account, selected;
    try {
      // Don't create a game identity just to look for optional preferences.
      account = localStorage.getItem('accountId');
      selected = selectedGear(account);
      if (!selected || getPlayerId() !== account) return;
    } catch {
      return;
    }
    getAccountInfo(account)
      .then((info) => {
        if (disposed || info?.error || info?.accountId !== account || !Array.isArray(info.gifts)) return;
        const owned = info.gifts.find((item) => item._id === selected);
        if (!owned) {
          equipGear(account, null);
          return;
        }
        if (gearFor(owned.gift)) detach = attachGameTool(document.body, GIFT_BY_ID[owned.gift]);
      })
      .catch(() => {
        /* Optional feedback never blocks a game launch. */
      });
    return () => {
      disposed = true;
      detach?.();
    };
  }, [slug, revision]);
  return null;
}
