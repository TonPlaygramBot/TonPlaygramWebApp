import { useEffect, useMemo, useRef, type PointerEvent } from 'react';
import { captureCityPointer } from '../captureCityPointer';
import { turnCamera, zoomCamera, type SessionCamera } from './sessionCamera.mjs';
import './viewControls.css';

type Point = { x: number; y: number };

// Both touch surfaces use the same camera response, including after a pinch.
export const dragScale = (zoom: number) =>
  2.5 / Math.max(320, Math.min(window.innerWidth, window.innerHeight)) / Math.max(1, zoom);

// Only contacts starting on the free surface enter this map. The stick and
// action buttons can keep ownership of their fingers throughout a pinch.
export function SessionLook({ camera }: { camera: SessionCamera }) {
  const surface = useRef<HTMLDivElement>(null);
  const contacts = useMemo(() => new Map<number, Point>(), [camera]);

  useEffect(() => {
    const el = surface.current!;
    function clear() {
      for (const id of contacts.keys()) {
        if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
      }
      contacts.clear();
    }
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const units = event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : el.clientHeight;
      zoomCamera(camera, Math.exp(-event.deltaY * units * .0015));
    }
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      clear();
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [camera, contacts]);

  function release(event: PointerEvent<HTMLDivElement>) {
    contacts.delete(event.pointerId);
  }

  return <div ref={surface} className="rv-view-drag" aria-hidden="true"
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (event.button !== 0 || contacts.size >= 2) return;
      event.preventDefault();
      if (captureCityPointer(event.currentTarget, event.pointerId, id => contacts.delete(id))) {
        contacts.set(event.pointerId, { x: event.clientX, y: event.clientY });
      }
    }}
    onPointerMove={event => {
      const point = contacts.get(event.pointerId);
      if (!point) return;
      const x = event.clientX, y = event.clientY;
      if (contacts.size === 1) {
        const scale = dragScale(camera.zoom);
        turnCamera(camera, (x - point.x) * scale, (point.y - y) * scale * .7);
      } else {
        for (const other of contacts.values()) {
          if (other === point) continue;
          const before = Math.hypot(point.x - other.x, point.y - other.y);
          const after = Math.hypot(x - other.x, y - other.y);
          if (Math.min(before, after) > 8) zoomCamera(camera, after / before);
        }
      }
      point.x = x;
      point.y = y;
    }}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />;
}
