import { Component, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import gamesCatalog from '../config/gamesCatalog.js';

function GameLoadScreen({ failed = false }) {
  const { pathname } = useLocation();
  const slug = pathname.split('/')[2]?.toLowerCase();
  const game = gamesCatalog.find((entry) => entry.slug === slug);
  const title = game?.name || (!slug ? 'Games Lobby' : slug === 'transactions' ? 'Game transactions' : 'Game');
  const [slow, setSlow] = useState(false);
  const [offline, setOffline] = useState(() => navigator.onLine === false);

  useEffect(() => {
    // Slow downloads may still complete. Never restart a game automatically.
    const timer = failed ? undefined : window.setTimeout(() => setSlow(true), 8000);
    const update = () => setOffline(navigator.onLine === false);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, [failed]);

  const message = offline
    ? 'You’re offline. Reconnect if this page needs a download.'
    : failed ? 'This page couldn’t open. Reload to try again.'
    : slow ? 'Still loading. You can keep waiting or reload the page.'
    : 'Loading…';
  return (
    <div
      className="fixed inset-0 z-[70] flex overflow-y-auto bg-slate-950 px-5 text-center text-slate-50"
      style={{
        paddingTop: 'calc(24px + max(env(safe-area-inset-top), var(--app-viewport-offset-top, 0px)))',
        paddingBottom: 'calc(24px + env(safe-area-inset-bottom))',
        fontFamily: 'system-ui, sans-serif'
      }}
    >
      <section className="m-auto w-full max-w-sm">
        {failed
          ? <CircleAlert aria-hidden="true" className="mx-auto text-amber-300" size={40} />
          : <LoaderCircle aria-hidden="true" className="mx-auto text-cyan-300 motion-safe:animate-spin" size={40} />}
        <h1 className="mt-4 text-2xl font-bold">{title}</h1>
        <p className="mt-2 font-normal text-sm text-slate-300" role={failed ? 'alert' : 'status'}>{message}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3 text-sm font-semibold">
          {(slow || failed) && (
            // A rejected React.lazy import is cached until the document reloads.
            <button type="button" className="min-h-12 rounded-xl bg-cyan-300 px-5 text-slate-950 [-webkit-text-stroke:0]"
              onClick={() => window.location.reload()}>
              Reload page
            </button>
          )}
          <Link className="inline-flex min-h-12 items-center rounded-xl border border-slate-500 px-5"
            replace to={slug ? '/games' : '/'}>
            {slug ? 'Back to games' : 'Back to Home'}
          </Link>
        </div>
      </section>
    </div>
  );
}

class GameErrorBoundary extends Component {
  state = { failed: false, entry: this.props.entry };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  // Clear a failed route on navigation without re-mounting running games
  // that update their search parameters or share a component with the lobby.
  static getDerivedStateFromProps({ entry }, state) {
    return entry !== state.entry ? { entry, failed: false } : null;
  }

  render() {
    return this.state.failed ? <GameLoadScreen failed /> : this.props.children;
  }
}

export default function GameRouteBoundary({ children }) {
  const { pathname, key } = useLocation();
  if (!/^\/games(?:\/|$)/i.test(pathname)) {
    return (
      <Suspense fallback={<div className="p-4 text-center">Loading TonPlaygram…</div>}>
        {children}
      </Suspense>
    );
  }
  return (
    <GameErrorBoundary entry={key}>
      <Suspense fallback={<GameLoadScreen key={key} />}>{children}</Suspense>
    </GameErrorBoundary>
  );
}
