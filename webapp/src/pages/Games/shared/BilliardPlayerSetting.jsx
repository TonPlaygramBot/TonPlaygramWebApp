import { useRef, useState } from 'react';

// Missing hardware hints (including many WebViews) keep the lighter table.
function initialPreference(search, storageKey) {
  const override = new URLSearchParams(search).get('humans');
  if (override === '0' || override === '1') return override === '1';
  try {
    const stored = window.localStorage.getItem(storageKey);
    if (stored === '0' || stored === '1') return stored === '1';
  } catch { /* Private WebViews may deny storage. */ }
  const device = globalThis.navigator;
  const connection = device?.connection;
  return device?.deviceMemory >= 8 && device.hardwareConcurrency >= 8 &&
    !connection?.saveData && !['slow-2g', '2g', '3g'].includes(connection?.effectiveType);
}

export function isFreeBilliardTable(search, eligible) {
  const params = new URLSearchParams(search);
  return eligible && (!params.has('mode') || params.get('mode') === 'ai') &&
    !['amount', 'stake', 'career', 'competition', 'tournament'].some(key => params.has(key));
}

export function useBilliardPlayers(search, free, game) {
  const storageKey = 'tpg.billiards.players.v1.' + game;
  const [requested, setRequested] = useState(() => initialPreference(search, storageKey));
  function toggle() {
    setRequested(!requested);
    try {
      window.localStorage.setItem(storageKey, requested ? '0' : '1');
    } catch { /* Keep the switch useful for this visit. */ }
  }
  const enabled = useRef(false);
  enabled.current = free && requested;
  const button = free ? (
    <button type="button" role="switch" aria-checked={requested}
      onClick={toggle}
      className="mt-2 flex w-full justify-between rounded-xl border border-white/20 px-3 py-2 text-sm text-white">
      <span>3D players</span><span className="text-emerald-200">{requested ? 'On' : 'Off'}</span>
    </button>
  ) : null;
  return { enabled, button };
}
