import { useEffect, useMemo, useRef, type PointerEvent } from 'react';
import { captureCityPointer } from '../captureCityPointer';
import { isNewSample, useEarlySamples, type LastSample, type PointerSample } from '../pointerSamples';
import { turnCamera, zoomCamera, type SessionCamera } from './sessionCamera.mjs';
import './viewControls.css';

type Point = LastSample & { rebase:boolean };

// Both touch surfaces use the same standard response, including after a pinch.
export const dragScale = (zoom: number, span = Math.min(window.innerWidth, window.innerHeight)) =>
  2.5 / Math.max(320, span) / Math.max(1, zoom);

// Only contacts starting on the free surface enter this map. The stick and
// action buttons can keep ownership of their fingers throughout a pinch.
export function SessionLook({ camera }: { camera: SessionCamera }) {
  const surface = useRef<HTMLDivElement>(null);
  const contacts = useMemo(() => new Map<number, Point>(), [camera, camera.kind]);
  const screen = useRef({span:0, portrait:false, calm:false});

  function measure() {
    // The actual portrait panel can be narrower than the host window.
    const box = surface.current!.getBoundingClientRect();
    const w = box.width || window.innerWidth, h = box.height || window.innerHeight;
    screen.current.span = Math.min(w,h);
    screen.current.portrait = h > w;
    screen.current.calm = !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  }

  useEffect(() => {
    const el = surface.current!;
    function clear() {
      for (const id of contacts.keys()) {
        if (el.hasPointerCapture?.(id)) el.releasePointerCapture(id);
      }
      contacts.clear();
    }
    function resize() {
      if (!contacts.size) return;
      measure();
      // Rotation changes the coordinate system mid-gesture. Wait for a fresh
      // position from every finger before measuring a pinch again.
      for (const point of contacts.values()) point.rebase=true;
    }
    function wheel(event: WheelEvent) {
      event.preventDefault();
      const units = event.deltaMode === 0 ? 1 : event.deltaMode === 1 ? 16 : el.clientHeight;
      zoomCamera(camera, Math.exp(-event.deltaY * units * .0015));
    }
    el.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('resize', resize);
    window.addEventListener('blur', clear);
    window.addEventListener('pagehide', clear);
    document.addEventListener('visibilitychange', clear);
    return () => {
      clear();
      el.removeEventListener('wheel', wheel);
      window.removeEventListener('resize', resize);
      window.removeEventListener('blur', clear);
      window.removeEventListener('pagehide', clear);
      document.removeEventListener('visibilitychange', clear);
    };
  }, [camera, contacts]);

  function move(event:PointerSample) {
    const point = contacts.get(event.pointerId);
    if (!point || !isNewSample(point,event)) return;
    const x = event.clientX, y = event.clientY;
    if (!point.rebase && contacts.size===1) {
      const {span,portrait,calm}=screen.current;
      const scale = dragScale(camera.zoom,span);
      // A quarter turn fits one portrait thumb sweep. No acceleration or
      // inertia, so reversing and lifting stop immediately at every refresh rate.
      const gain = portrait && !calm && camera.kind==='first' && !camera.arcade ? 1.5 : 1;
      turnCamera(camera,(x-point.x)*scale*gain,(point.y-y)*scale*.7);
    } else if (!point.rebase) {
      for (const other of contacts.values()) {
        if (other===point || other.rebase) continue;
        const before = Math.hypot(point.x-other.x,point.y-other.y);
        const after = Math.hypot(x-other.x,y-other.y);
        if (Math.min(before,after)>8) zoomCamera(camera,after/before);
      }
    }
    point.x=x;
    point.y=y;
    point.rebase=false;
  }
  useEarlySamples(surface,true,move);

  function release(event:PointerEvent<HTMLDivElement>) {
    // A fast single swipe may finish between the browser's move events.
    if (event.type==='pointerup') move(event);
    contacts.delete(event.pointerId);
  }

  return <div ref={surface} className="rv-view-drag" aria-hidden="true"
    onContextMenu={event => event.preventDefault()}
    onPointerDown={event => {
      if (event.button !== 0 || contacts.size >= 2) return;
      event.preventDefault();
      if (captureCityPointer(event.currentTarget, event.pointerId, id => contacts.delete(id))) {
        if (!contacts.size) measure();
        contacts.set(event.pointerId, { x:event.clientX, y:event.clientY, stamp:event.timeStamp, rebase:false });
      }
    }}
    onPointerMove={move} onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />;
}
