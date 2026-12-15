import { Component, Suspense, useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CircleAlert, LoaderCircle } from 'lucide-react';
import gamesCatalog from '../config/gamesCatalog.js';

function isGamePath(pathname) {
  return /^\/games(?:\/|$)/i.test(pathname);
}

export function MissingPage() {
  const { pathname } = useLocation();
  const games = isGamePath(pathname);
  return (
    <section className="mx-auto max-w-sm px-5 py-12 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="my-4 text-sm">This link may be out of date.</p>
      <Link replace to={games ? '/games' : '/'} className="inline-flex min-h-12 items-center rounded-xl bg-cyan-300 px-5 font-semibold text-slate-950 [-webkit-text-stroke:0]">
        {games ? 'Back to games' : 'Back to Home'}
      </Link>
    </section>
  );
}

function RouteLoadScreen({ failed = false }) {
  const { pathname } = useLocation();
  const isGame = isGamePath(pathname);
  const slug = isGame && pathname.split('/')[2]?.toLowerCase();
  const game = gamesCatalog.find((entry) => entry.slug === slug);
  const title = !isGame ? 'TonPlayGram' : game?.name || (!slug ? 'Games Lobby' : slug === 'transactions' ? 'Game transactions' : 'Game');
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

  // Keep the compact inline placeholder for normal non-game navigation.
  if (!isGame && !slow && !failed && !offline) {
    return <div role="status" className="p-4 text-center">Loading TonPlayGram…</div>;
  }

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
          {pathname !== '/' && <Link className="inline-flex min-h-12 items-center rounded-xl border border-slate-500 px-5"
            replace to={slug ? '/games' : '/'}>
            {slug ? 'Back to games' : 'Back to Home'}
          </Link>}
        </div>
      </section>
    </div>
  );
}

class RouteErrorBoundary extends Component {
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
    return this.state.failed ? <RouteLoadScreen failed /> : this.props.children;
  }
}

export default function GameRouteBoundary({ children }) {
  const { key } = useLocation();
  return (
    <RouteErrorBoundary entry={key}>
      <Suspense fallback={<RouteLoadScreen key={key} />}>{children}</Suspense>
    </RouteErrorBoundary>
  );
}
