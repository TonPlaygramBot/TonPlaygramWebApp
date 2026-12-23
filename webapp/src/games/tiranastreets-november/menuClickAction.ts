import type {PointerEvent, MouseEvent} from 'react';

/** Ordinary menu buttons activate on native click, not the initial touch. */
export function menuClickAction(run: () => void, enabled = true) {
  return {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      e.stopPropagation();
    },
    onClick(e: MouseEvent<HTMLElement>) {
      e.stopPropagation();
      if (enabled && e.button === 0) run();
    }
  };
}
