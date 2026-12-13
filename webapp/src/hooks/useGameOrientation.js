import { useEffect } from 'react';

// A pending lock may resolve after the player has already opened another
// table. Only the most recent request may release the screen orientation.
let owner;

export default function useGameOrientation(mode) {
  useEffect(() => {
    const api = window.screen?.orientation;
    if (!api?.lock || !api.unlock) return;
    const request = {};
    let active = true;
    let acquired = false;

    function release() {
      if (owner !== request) return;
      owner = undefined;
      try { api.unlock(); } catch { /* A hidden WebView may refuse to unlock. */ }
    }

    let result;
    try {
      result = api.lock(mode);
    } catch {
      // Optional in embedded browsers. Keep the responsive layout.
      return;
    }
    owner = request;
    Promise.resolve(result).then(() => {
      acquired = true;
      if (!active) release();
    }, () => {
      if (owner === request) owner = undefined;
    });

    return () => {
      active = false;
      if (acquired) release();
    };
  }, [mode]);
}
