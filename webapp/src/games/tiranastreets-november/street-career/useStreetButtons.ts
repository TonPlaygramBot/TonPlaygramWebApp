import {useMemo, type PointerEvent} from 'react';
import {captureCityPointer} from '../captureCityPointer';
import type {StreetInput} from './StreetInput';

type Contact = PointerEvent<HTMLButtonElement>;

/** Each held control has a single button but can own several contacts.
 * React can remove the captured node when switching from walking to driving.
 * In this case the browser sends lostpointercapture to the document, so the
 * button's normal event handler won't see it. A stable ref ends its holds. */
export function useStreetButtons(input: StreetInput | undefined) {
  return useMemo(() => {
    const refs = new Map<string,(node: HTMLButtonElement | null) => void>();
    return (kind: string, enabled = true) => {
      let ref = refs.get(kind);
      if (!ref) {
        ref = node => {
          if (!node) input?.releaseButton(kind);
        };
        refs.set(kind,ref);
      }
      const cancel = (e:Contact) => input?.pointerUp(e.pointerId,kind,true);
      return {
        ref,
        onPointerDown(e:Contact) {
          if (!enabled || !input || (e.pointerType === 'mouse' && e.button !== 0)) return;
          e.preventDefault();
          if (input.pointerDown(e.pointerId,kind,e.clientX,e.clientY))
            captureCityPointer(e.currentTarget,e.pointerId,id=>input.pointerUp(id,kind,true));
        },
        onPointerMove: (e:Contact) =>
          input?.pointerMove(e.pointerId,e.clientX,e.clientY,false,kind),
        onPointerUp: (e:Contact)=>input?.pointerUp(e.pointerId,kind),
        onPointerCancel: cancel,
        onLostPointerCapture: cancel
      };
    };
  },[input]);
}
