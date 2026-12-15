import {useLayoutEffect, useRef, type PointerEvent, type MouseEvent} from 'react';
import {captureCityPointer} from '../captureCityPointer';

type Contact = {id: number; target: HTMLButtonElement};

// Each hold owns just the finger that started it. A HUD transition can
// remove the node before Android sends pointerup/lostpointercapture.
export function useHeldControl(change: (down: boolean, cancelled: boolean) => void) {
  const owner = useRef<Contact | null>(null);
  const current = useRef(change);
  current.current = change;
  useLayoutEffect(() => () => {
    const p = owner.current;
    if (!p) return;
    owner.current = null;
    current.current(false, true);
    try {
      if (p.target.hasPointerCapture?.(p.id)) p.target.releasePointerCapture(p.id);
    } catch { /* The WebView has discarded the pointer. */ }
  }, []);

  function finish(e: PointerEvent<HTMLButtonElement>) {
    if (owner.current?.id !== e.pointerId) return;
    owner.current = null;
    change(false, e.type !== 'pointerup');
  }

  return {
    onPointerDown(e: PointerEvent<HTMLButtonElement>) {
      if (owner.current || e.button !== 0) return;
      e.preventDefault();
      // Only publish a hold after capture succeeds. A failed new press
      // must not clear a previous tap waiting for its simulation tick.
      if (!captureCityPointer(e.currentTarget, e.pointerId, () => {})) return;
      owner.current = {id:e.pointerId, target:e.currentTarget};
      change(true, false);
    },
    onPointerUp:finish,
    onPointerCancel:finish,
    onLostPointerCapture:finish,
    onContextMenu:(e: MouseEvent<HTMLButtonElement>) => e.preventDefault()
  };
}
