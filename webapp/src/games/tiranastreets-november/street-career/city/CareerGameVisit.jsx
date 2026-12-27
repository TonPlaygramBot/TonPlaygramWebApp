import { createContext, useContext, useLayoutEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import useAppDownload from '../../../../hooks/useAppDownload.js';
import { mallGameFor } from '../../../tirana-mall/mallCatalog.mjs';
import { CITY_VENUES, careerLaunchRoute, careerReturnRoute } from './venues.mjs';

const ReturnRoute = createContext(null);
const VISIT_KEY = 'tpg:tirana:career:visiting';

export function useCareerReturnRoute() {
  return useContext(ReturnRoute);
}

// Some tables navigate to their lobby with location.assign(). Retain only
// the game and hall IDs in the tab so a reload can finish the same trip.
function readVisit() {
  try { return JSON.parse(sessionStorage.getItem(VISIT_KEY)); }
  catch { return null; }
}

// Native Lite requires the same app download as Games and Home. Check on
// departure only, never while a table is running or on normal game visits.
function DownloadGate({ game, venueId, entry, onReady }) {
  const { loading, status } = useAppDownload();
  const ready = status === 'installed' || status === 'update-available';
  useLayoutEffect(() => {
    if (ready) onReady(entry);
  }, [ready, entry, onReady]);
  if (loading || ready) return <p role="status">Checking game files…</p>;
  const to = '/?returnTo=' + encodeURIComponent(careerLaunchRoute(game)) + '#app-download';
  return <Navigate to={to} state={{ careerGame: game.slug, careerVenue: venueId }} replace />;
}

export function CareerGameVisit({ children }) {
  const { key, pathname, state, search, hash } = useLocation();
  const [previous, setPrevious] = useState(readVisit);
  const [approvedEntry, approve] = useState(null);
  const visit = state?.careerGame ? state : previous;
  const game = mallGameFor(visit?.careerGame);
  // A social invitation may not originate in a hall. In that case use the
  // catalog's home venue. Never use an unverified ID as a return target.
  const origin = visit?.careerVenue ?? game?.careerVenue;
  const hall = game && CITY_VENUES.find(place => place.id === origin && place.games.includes(game));
  const poker = game?.slug === 'texasholdem';
  const pendingDownload = hall && pathname === '/' && hash === '#app-download' &&
    new URLSearchParams(search).get('returnTo') === careerLaunchRoute(game);
  const inGame = hall && pathname.split('/')[2] === game.slug && pathname.startsWith('/games/') &&
    (!poker || new URLSearchParams(search).get('practice') === 'career');
  const slug = inGame || pendingDownload ? game.slug : null;
  const venueId = slug ? hall.id : null;
  const route = venueId ? careerReturnRoute(venueId, slug) : null;
  const checkDownload = import.meta.env.VITE_REQUIRE_GAME_PACKS === 'true' &&
    inGame && state?.careerGame === slug && game.offlinePack !== false && key !== approvedEntry;

  useLayoutEffect(() => {
    if (slug === (previous?.careerGame ?? null) && venueId === (previous?.careerVenue ?? null)) return;
    const current = slug ? { careerGame: slug, careerVenue: venueId } : null;
    setPrevious(current);
    try {
      if (current) sessionStorage.setItem(VISIT_KEY, JSON.stringify(current));
      else sessionStorage.removeItem(VISIT_KEY);
    } catch { /* In-memory navigation still works in a restricted webview. */ }
  }, [slug, venueId, previous]);

  // Leave live matches untouched. Kart handles its own garage exit and the
  // local points table goes straight into play without visiting a lobby.
  const showReturn = pendingDownload || (route && !['kartroyale', 'snow-sled'].includes(slug) &&
    (pathname === game.route || poker || pathname.endsWith('/results')));
  return (
    <ReturnRoute.Provider value={route}>
      {showReturn && (
        <Link replace to={route}
          className="fixed z-[75] inline-flex min-h-11 items-center gap-2 rounded-full border border-teal-300/60 bg-slate-950 px-4 py-2 text-sm font-semibold text-teal-100 shadow-lg [-webkit-text-stroke:0]"
          style={{
            top: 'calc(10px + max(env(safe-area-inset-top, 0px), var(--app-viewport-offset-top, 0px)))',
            right: 'calc(10px + env(safe-area-inset-right, 0px))',
            fontFamily: 'system-ui, sans-serif'
          }}>
          <ArrowLeft aria-hidden size={17} /> Back to Tirana 27
        </Link>
      )}
      {checkDownload ? <DownloadGate game={game} venueId={venueId} entry={key} onReady={approve} /> : children}
    </ReturnRoute.Provider>
  );
}
