import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import games from '../config/gamesCatalog.js';
import { hasFinishedPractice } from '../hooks/useQuickPractice.js';

const text = { fontFamily: 'system-ui, sans-serif', WebkitTextStroke: 0, textShadow: 'none' };

function supportsBackgammon() {
  if (!window.WebGL2RenderingContext || !window.ResizeObserver || !window.matchMedia) return false;
  try {
    const context = document.createElement('canvas').getContext('webgl2');
    if (!context || context.isContextLost()) return false;
    context.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

export default function QuickPractice({ appReady, packRequired, scope }) {
  const [offline, setOffline] = useState(() => navigator.onLine === false);
  const unavailable = packRequired || (offline && !appReady);
  const [canUse3D, setCanUse3D] = useState(false);

  useEffect(() => {
    const refresh = () => setOffline(navigator.onLine === false);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    return () => {
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
    };
  }, []);
  useEffect(() => {
    if (!unavailable) setCanUse3D(supportsBackgammon());
  }, [unavailable]);

  if (unavailable) {
    return (
      <div className="rounded-2xl border border-border bg-surface p-4" style={text}>
        {offline ? <p role="status">Reconnect to open free practice.</p> : (
          <Link className="block py-3 font-semibold text-primary" to="/#app-download">
            Download the app to unlock free practice
          </Link>
        )}
      </div>
    );
  }

  // 4 in a Row has a fully playable HTML board when WebGL is unavailable.
  const choices = games.filter(({ slug }) => slug === 'fourinrowroyale' || (canUse3D && slug === 'backgammon'));
  return (
    <section aria-label="Free practice" className="space-y-3" style={text}>
      <p className="text-sm leading-5 text-subtext">Play against the computer for free. No sign-in or notifications required.</p>
      {choices.map(game => (
        <Link key={game.slug} to={`/games/${game.slug}?mode=ai&practice=quick`}
          state={{ practiceScope: scope }}
          className="flex items-center gap-3 rounded-2xl border border-border bg-surface p-3 hover:border-primary focus-visible:ring-2 focus-visible:ring-primary">
          <img src={game.image} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-5">{game.name}</span>
            <span className="mt-1 block text-xs leading-4 text-subtext">
              {game.slug === 'fourinrowroyale' ? 'Connect four chips in a line.' : 'Move all 15 pieces off the board.'}
            </span>
          </span>
          <span className="inline-flex min-h-11 items-center rounded-xl bg-cyan-200 px-3 text-sm font-bold text-slate-950" style={text}>
            Luaj tani
          </span>
        </Link>
      ))}
      {hasFinishedPractice(scope) && (
        <p className="text-sm text-primary">First practice match complete on this device.</p>
      )}
    </section>
  );
}
