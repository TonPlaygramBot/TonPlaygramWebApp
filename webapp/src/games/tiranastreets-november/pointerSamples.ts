import { useEffect, useRef, type RefObject } from 'react';

export type PointerSample = Pick<PointerEvent,'pointerId'|'clientX'|'clientY'|'timeStamp'>;
export type LastSample = { x:number; y:number; stamp:number };

// Some touch browsers deliver a raw position before the frame-aligned
// pointermove. Take absolute coordinates, never sum both event streams.
// Timestamps can be rounded, so two *different* points at one time are valid.
export function isNewSample(last:LastSample, e:PointerSample) {
  if (e.timeStamp < last.stamp || !Number.isFinite(e.clientX) || !Number.isFinite(e.clientY)) return false;
  last.stamp = e.timeStamp;
  return e.clientX !== last.x || e.clientY !== last.y;
}

// Ordinary pointermove stays available on WebViews without raw updates.
// Subscribe only on the owning element, leaving every other finger alone.
export function useEarlySamples(surface:RefObject<HTMLElement | null>, enabled:boolean, receive:(e:PointerSample)=>void) {
  const latest=useRef(receive);
  latest.current=receive;
  useEffect(()=>{
    const node=surface.current;
    if (!enabled || !node) return;
    const raw=(event:Event)=>latest.current(event as PointerEvent);
    node.addEventListener('pointerrawupdate',raw,{passive:true});
    return ()=>node.removeEventListener('pointerrawupdate',raw);
  },[enabled,surface]);
}
