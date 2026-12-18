import { useEffect } from 'react';

export default function useSocialViewport(rootRef) {
  useEffect(() => {
    const root = rootRef.current;
    const viewport = window.visualViewport;
    if (!root || !viewport || !window.matchMedia) return;
    const portrait = window.matchMedia('(max-width: 700px) and (orientation: portrait)');
    const reset = () => root.style.removeProperty('--hub-keyboard-height');
    const sync = () => {
      const editor = document.activeElement;
      const bottom = viewport.height + viewport.offsetTop;
      const editing = root.contains(editor) &&
        editor?.matches('.hub-conversation textarea, .hub-thread-search input');
      const engaged = root.style.getPropertyValue('--hub-keyboard-height');
      // Keep a pressed control in place between pointerdown and click. The
      // viewport, not loss of editor focus, tells us when the keyboard closed.
      if (!portrait.matches || viewport.scale !== 1 ||
          (!editing && !engaged) || window.innerHeight - bottom < 100) {
        reset();
        return;
      }
      const height = Math.floor(bottom - root.getBoundingClientRect().top);
      if (height > 0) root.style.setProperty('--hub-keyboard-height', `${height}px`);
    };
    // Focusout fires before the replacement input takes focus.
    const syncFocus = () => Promise.resolve().then(() => { if (root.isConnected) sync(); });
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    portrait.addEventListener?.('change', sync);
    root.addEventListener('focusin', syncFocus);
    root.addEventListener('focusout', syncFocus);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      portrait.removeEventListener?.('change', sync);
      root.removeEventListener('focusin', syncFocus);
      root.removeEventListener('focusout', syncFocus);
      reset();
    };
  }, [rootRef]);
}
