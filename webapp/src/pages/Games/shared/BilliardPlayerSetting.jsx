import { useRef, useState } from 'react';

// Local visual preference only. Never let the URL opt another match type in.
export function useBilliardPlayers(search, eligible) {
  const params = new URLSearchParams(search);
  const free = eligible && (!params.has('mode') || params.get('mode') === 'ai') &&
    !['amount', 'stake', 'career', 'competition', 'tournament'].some(key => params.has(key));
  const [requested, setRequested] = useState(() => params.get('humans') === '1');
  const enabled = useRef(false);
  enabled.current = free && requested;
  const button = free ? (
    <button type="button" role="switch" aria-checked={requested}
      onClick={() => setRequested(previous => !previous)}
      className="mt-2 flex w-full justify-between rounded-xl border border-white/20 px-3 py-2 text-sm text-white">
      <span>3D players</span><span className="text-emerald-200">{requested ? 'On' : 'Off'}</span>
    </button>
  ) : null;
  return { enabled, button };
}
