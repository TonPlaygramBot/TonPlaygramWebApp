import { useRef, type PointerEvent } from 'react';
import { Camera, Hand } from 'lucide-react';
import { captureCityPointer } from '../captureCityPointer';
import './viewControls.css';

type Props = {
  firstPerson: boolean;
  active: boolean;
  holding: boolean;
  surface?: 'plastic' | 'metal';
  toggle: () => void;
  drag: (dx: number, dy: number) => void;
};

// This surface sits behind the HUD buttons. Track a single free pointer so
// another finger can keep the stick or a display button held during a drag.
function LookSurface({ drag }: Pick<Props, 'drag'>) {
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  function release(event: PointerEvent<HTMLDivElement>) {
    if (pointer.current?.id === event.pointerId) pointer.current = null;
  }

  return <div className="rv-view-drag" aria-hidden="true"
    onPointerDown={event => {
      if (pointer.current || event.button !== 0) return;
      event.preventDefault();
      if (captureCityPointer(event.currentTarget, event.pointerId, () => release(event))) {
        pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
      }
    }}
    onPointerMove={event => {
      const p = pointer.current;
      if (!p || p.id !== event.pointerId) return;
      const dx = event.clientX - p.x, dy = event.clientY - p.y;
      p.x = event.clientX;
      p.y = event.clientY;
      if (dx || dy) drag(dx, dy);
    }}
    onPointerUp={release} onPointerCancel={release} onLostPointerCapture={release} />;
}

export function ViewControls({ firstPerson, active, holding, surface, toggle, drag }: Props) {
  const label = firstPerson ? 'Switch to third person' : 'Switch to first person';
  const looking = firstPerson && active;
  return <>
    {looking && <LookSurface drag={drag} />}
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
