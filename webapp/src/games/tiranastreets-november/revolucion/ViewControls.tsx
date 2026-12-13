import { useEffect, useRef, type PointerEvent } from 'react';
import { Camera, Hand } from 'lucide-react';
import { captureCityPointer } from '../captureCityPointer';
import { isNewSample, useEarlySamples, type LastSample, type PointerSample } from '../pointerSamples';
import './viewControls.css';

type Props = {
  firstPerson: boolean;
  active: boolean;
  kit?: boolean;
  holding: boolean;
  surface?: 'plastic' | 'metal';
  toggle: () => void;
  drag: (dx: number, dy: number) => void;
};

const centerTicks = 'M-15 0H-8 M8 0H15 M0 -15V-8 M0 8V15';

// This surface sits behind the HUD buttons. Track a single free pointer so
// another finger can keep the stick or a display button held during a drag.
function LookSurface({ drag, holding }: Pick<Props, 'drag' | 'holding'>) {
  const surface = useRef<HTMLDivElement>(null);
  const pointer = useRef<(LastSample & { id:number }) | null>(null);
  function move(event:PointerSample) {
    const p = pointer.current;
    if (!p || p.id !== event.pointerId || !isNewSample(p,event)) return;
    const dx = event.clientX - p.x, dy = event.clientY - p.y;
    p.x = event.clientX;
    p.y = event.clientY;
    drag(dx,dy);
  }
  useEarlySamples(surface,true,move);
  useEffect(()=>{
    const el=surface.current!;
    function clear() {
      const p=pointer.current;
      pointer.current=null;
      if (p && el.hasPointerCapture?.(p.id)) el.releasePointerCapture(p.id);
    }
    window.addEventListener('blur',clear);
    window.addEventListener('pagehide',clear);
    document.addEventListener('visibilitychange',clear);
    return ()=>{
      clear();
      window.removeEventListener('blur',clear);
      window.removeEventListener('pagehide',clear);
      document.removeEventListener('visibilitychange',clear);
    };
  },[]);
  function release(event: PointerEvent<HTMLDivElement>) {
    if (event.type==='pointerup') move(event);
    if (pointer.current?.id === event.pointerId) pointer.current = null;
  }

  return <div ref={surface} className="rv-view-drag" aria-hidden="true"
    onPointerDown={event => {
      if (pointer.current || event.button !== 0) return;
      event.preventDefault();
      if (captureCityPointer(event.currentTarget, event.pointerId, () => release(event))) {
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY, stamp:event.timeStamp };
      }
    }}
    onPointerMove={move}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release}>
    <svg className="rv-view-center" data-holding={holding} viewBox="-18 -18 36 36"
      aria-hidden="true" focusable="false" stroke="var(--ink)" strokeLinecap="round">
      <path d={centerTicks} strokeWidth="4.5" />
      <path d={centerTicks} strokeWidth="2.25" stroke="white" />
      <circle r="3.25" strokeWidth="1.75" fill="currentColor" />
    </svg>
  </div>;
}

export function ViewControls({ firstPerson, active, kit, holding, surface, toggle, drag }: Props) {
  const label = firstPerson ? 'Switch to third person' : 'Switch to first person';
  const looking = firstPerson && active;
  return <>
    {(looking || kit) && <LookSurface drag={drag} holding={holding} />}
    <button type="button" className="rv-view-toggle" data-first={firstPerson}
      title={label + ' (V)'} aria-label={label} aria-keyshortcuts="V" onClick={toggle}>
      <Camera size={18} aria-hidden="true" />
      <span>{firstPerson ? '1P' : '3P'}</span>
      <kbd>V</kbd>
    </button>
    {looking && <div className="rv-view-hint" data-holding={holding} role="status">
      <Hand size={15} aria-hidden="true" />
      <span>{holding ? 'Drag, then release' : 'Drag to look'}</span>
      {surface && <b>{surface}</b>}
      <kbd>I J K L</kbd>
    </div>}
  </>;
}
