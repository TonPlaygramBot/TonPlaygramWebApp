import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import useTelegramBackButton from '../hooks/useTelegramBackButton.js';
import GameClub from '../components/GameClub.jsx';
import GameTransactionsCard from '../components/GameTransactionsCard.jsx';
import LeaderboardCard from '../components/LeaderboardCard.jsx';
import useAppDownload from '../hooks/useAppDownload.js';
import useFavouriteGames from '../hooks/useFavouriteGames.js';
import '../components/favouriteGames.css';
import gamesCatalog from '../config/gamesCatalog.js';
import { getGameThumbnail } from '../config/gameAssets.js';
import {
  getOnlineReadiness,
  fetchOnlineReadinessMap,
  ONLINE_READINESS_BY_GAME
} from '../config/onlineContract.js';

const REQUIRE_GAME_PACKS = import.meta.env.VITE_REQUIRE_GAME_PACKS === 'true';

// Keep dense card labels legible without the global display font and neon text outlines.
const catalogText = { fontFamily: 'system-ui, sans-serif', WebkitTextStroke: 0, textShadow: 'none' };

const BADGE_STYLES = {
  'Online Ready': 'bg-emerald-500/20 text-emerald-300 border-emerald-400/40',
  'Single Player': 'bg-cyan-500/20 text-cyan-200 border-cyan-300/40',
  Beta: 'bg-amber-500/20 text-amber-200 border-amber-300/40',
  Alpha: 'bg-lime-500/20 text-lime-200 border-lime-300/40',
  'Coming Soon': 'bg-slate-500/20 text-slate-200 border-slate-300/30'
};

function searchText(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
}

const categories = [...new Set(gamesCatalog.map(game => game.category))].sort();
const searchIndex = new Map(gamesCatalog.map(game => [game, searchText(
  [game.name, game.slug, game.category, game.keywords, ...(game.modes || []), game.description].join(' ')
)]));

// Only remember the catalogue entry the player just left. The query never
// goes into a shared link, account history or the next visit from Home.
let lastLaunch;

function returningTo(key, scope) {
  return lastLaunch && lastLaunch.key === key && lastLaunch.scope === scope ? lastLaunch : null;
}

function rememberLaunch(event, filters) {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
  lastLaunch = filters;
}

export default function Games() {
  useTelegramBackButton();
  const { key } = useLocation();
  const { favourites, toggle, sessionOnly, scope } = useFavouriteGames();
  const [previous] = useState(() => returningTo(key, scope));
  const [query, setQuery] = useState(previous?.query ?? '');
  const [category, setCategory] = useState(previous?.category ?? '');
  const [onlyFavourites, setOnlyFavourites] = useState(previous?.onlyFavourites ?? false);
  const input = useRef(null);
  const grid = useRef(null);
  const terms = searchText(query).split(' ');
  const results = gamesCatalog.filter(game =>
    (!category || game.category === category) &&
    (!onlyFavourites || favourites.includes(game)) &&
    terms.every(term => searchIndex.get(game).includes(term))
  );

  useLayoutEffect(() => {
    // Suspense can reveal the old grid without remounting it if the user
    // goes back while the next game is still downloading.
    const restored = returningTo(key, scope);
    lastLaunch = undefined;
    if (!restored) return;
    const card = grid.current.querySelector('[data-game="' + restored.slug + '"]');
    card?.focus({ preventScroll: true });
    card?.scrollIntoView?.({ block: 'nearest' });
  }, [key, scope]);

  const [readinessMap, setReadinessMap] = useState(ONLINE_READINESS_BY_GAME);
  const { status: downloadStatus } = useAppDownload();
  const appReady = ['installed', 'update-available'].includes(downloadStatus);

  useEffect(() => {
    let active = true;
    fetchOnlineReadinessMap().then((map) => {
      if (active && map) setReadinessMap(map);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="games-page app-theme-page relative space-y-4 text-text">
      <h2 className="text-2xl font-bold text-center mt-4">Games Lobby</h2>
      <Link to="/#app-download" style={catalogText} className="block rounded-2xl border border-primary/30 bg-primary/10 p-4 text-sm font-normal leading-5 text-subtext">
        <span style={catalogText} className="block font-semibold text-primary">{appReady ? 'TonPlayGram downloaded · Manage on Home' : 'Download TonPlayGram on Home'}</span>
        <span>One download includes all bundled games and app assets.</span>
      </Link>
      <GameClub key={JSON.stringify([scope, key])} {...{ favourites, scope, appReady }} packRequired={REQUIRE_GAME_PACKS && !appReady} />
      <form
        role="search"
        className="mx-auto flex max-w-xl items-center gap-3 rounded-2xl border border-slate-600 bg-slate-950/70 pl-4 pr-2 text-slate-100 focus-within:ring-2 focus-within:ring-cyan-300"
        style={catalogText}
        onSubmit={(event) => {
          event.preventDefault();
          grid.current.querySelector('a')?.focus();
        }}
      >
        <Search aria-hidden="true" size={19} className="shrink-0 text-cyan-300" />
        <input
          ref={input}
          className="h-12 min-w-0 flex-1 bg-transparent text-base font-normal text-slate-50 placeholder:text-slate-400 !shadow-none [&::-webkit-search-cancel-button]:hidden"
          type="search"
          placeholder="Search games or modes"
          aria-label="Search games or modes"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <span role="status" className="text-xs font-semibold tabular-nums text-slate-300">
          {results.length}<span className="sr-only"> games found</span>
        </span>
        {query && (
          <button
            type="button"
            aria-label="Clear search"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-transparent text-slate-100 hover:bg-slate-800"
            onClick={() => {
              setQuery('');
              input.current.focus();
            }}
          >
            <X aria-hidden="true" size={20} />
          </button>
        )}
      </form>
      <div className="tpg-catalog-controls">
        <div className="tpg-filters" role="group" aria-label="Game filters">
          <button type="button" aria-pressed={!onlyFavourites} onClick={() => setOnlyFavourites(false)}>All games</button>
          <button type="button" aria-pressed={onlyFavourites} onClick={() => setOnlyFavourites(true)}>
            <Star size={16} aria-hidden="true" fill={onlyFavourites ? 'currentColor' : 'none'} />
            Favourites ({favourites.length})
          </button>
        </div>
        <select style={catalogText} aria-label="Game type" value={category} onChange={e => setCategory(e.target.value)}>
          <option value="">All types</option>
          {categories.map(type => <option key={type}>{type}</option>)}
        </select>
      </div>
      {sessionOnly && <p role="status" style={catalogText} className="text-sm">Favourites are available for this session only.</p>}
      {onlyFavourites && !favourites.length ? (
        <p style={catalogText} className="py-5 text-center text-subtext">Tap the star on a game to add a shortcut on Home.</p>
      ) : !results.length && (
        <div style={catalogText} className="py-5 text-center font-normal text-subtext">
          <p>No games found. Try a different name or mode.</p>
          <button type="button" className="mt-2 min-h-11 rounded-xl border border-slate-500 px-4" onClick={() => {
            setQuery('');
            setCategory('');
            setOnlyFavourites(false);
          }}>Show all games</button>
        </div>
      )}
      <div ref={grid} style={catalogText} className="grid grid-cols-2 gap-3 font-normal sm:grid-cols-3">
        {results.map((game) => {
          const thumbnail = getGameThumbnail(game.slug);
          const readiness = game.badge
            ? { label: game.badge }
            : getOnlineReadiness(game.slug, readinessMap);
          const badgeTone =
            BADGE_STYLES[readiness.label] || BADGE_STYLES['Coming Soon'];
          const packRequired = REQUIRE_GAME_PACKS && game.offlinePack !== false && !appReady;
          const pinned = favourites.includes(game);
          const cardClass = `group relative flex h-full w-full flex-col overflow-hidden rounded-2xl border bg-surface/90 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-primary/60 ${game.featured ? 'border-lime-400/40' : 'border-border'}`;
          const cardContent = (
            <>
              <div
                className={`relative overflow-hidden ${game.featured ? 'h-44 sm:h-32' : 'h-24'}`}
              >
                <img
                  src={thumbnail || game.image}
                  alt=""
                  decoding="async"
                  loading={game.featured ? 'eager' : 'lazy'}
                  className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  onError={(event) => {
                    const cover = event.currentTarget;
                    // An unavailable fallback must not cause an endless request loop.
                    if (!cover.dataset.retried && cover.getAttribute('src') !== game.image) {
                      cover.dataset.retried = '1';
                      cover.src = game.image;
                    } else {
                      cover.hidden = true;
                    }
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/20 to-transparent" />
                {game.attribution && <span className="absolute top-1 right-1 rounded bg-black/60 px-1 text-[9px] text-white">{game.attribution}</span>}
                <span style={catalogText} className="absolute bottom-1.5 left-1 right-1 text-center text-sm font-semibold leading-4 text-white">
                  {game.name}
                </span>
              </div>
              <div className="flex flex-1 flex-col items-center px-2 pb-3 pt-2 text-center">
                <p className="text-xs text-slate-200">
                  {game.description}
                </p>
                {game.modes && (
                  <p className="mt-1 text-[11px] font-semibold leading-4 text-lime-200">
                    {game.modes.join(' · ')}
                  </p>
                )}
                <div className="mt-auto pt-2">
                  <span
                    className={`mb-2 inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${badgeTone}`}
                  >
                    {readiness.label}
                  </span>
                </div>
                <span style={catalogText} className="inline-flex items-center rounded-full bg-primary/15 px-2 py-1 text-xs font-semibold text-primary">
                  {packRequired ? 'Download app on Home' : game.launchLabel || 'Enter Lobby'}
                </span>
              </div>
            </>
          );

          return (
            <div key={game.slug} className={game.featured ? 'relative col-span-2 sm:col-span-1' : 'relative'}>
              <Link
                to={packRequired ? `/?returnTo=${encodeURIComponent(game.route)}#app-download` : game.route}
                reloadDocument={!packRequired && Boolean(game.standalone)}
                data-game={game.slug}
                onClick={event => rememberLaunch(event, { key, scope, category, onlyFavourites, query, slug: game.slug })}
                className={cardClass}
              >
                {cardContent}
              </Link>
              <button type="button" className="tpg-pin" aria-label={`Favourite ${game.name}`}
                aria-pressed={pinned} onClick={() => toggle(game.slug)}>
                <Star size={19} aria-hidden="true" fill={pinned ? 'currentColor' : 'none'} />
              </button>
            </div>
          );
        })}
      </div>
      <LeaderboardCard />
      <GameTransactionsCard />
    </div>
  );
}
