import catalog from '../config/gamesCatalog.js';
import { loadPoolCompetition, poolCompetitionKey } from '../games/pool/competition.js';
import { hasFinishedPractice } from '../hooks/useQuickPractice.js';

const games = new Map(catalog.map(game => [game.slug, game]));
const prefix = 'tpg.favouriteGames.v1.';
const validCode = /^[a-f0-9]{32}$/;
const session = new Map();

export function podium(favourites) {
  return [...new Set(favourites.map(game => games.get(game?.slug)).filter(Boolean))].slice(0, 3);
}

// Only consult saves bound to this profile. In particular, never infer the
// owner of a device-wide racing ghost or migrate a legacy career here.
export function athleteRecords(scope) {
  const records = [], badges = [];
  const owner = scope?.startsWith(prefix) && scope.slice(prefix.length);
  if (!owner) return { records, badges };
  if (hasFinishedPractice(scope)) {
    records.push('First practice match complete');
    badges.push('Practice finisher');
  }
  try {
    const street = JSON.parse(localStorage.getItem('tirana-streets:street-career:v1:account:' + owner));
    if (street?.version === 1 && Array.isArray(street.completed)) {
      const times = street.completed.map(id => street.best?.[id])
        .filter(time => Number.isFinite(time) && time > 0 && time <= 86400);
      if (times.length) {
        const best = Math.min(...times);
        records.push('Tirana 27 · Fastest mission ' + best.toFixed(2) + ' s');
        if (street.completed.some(id => street.records?.[id]?.grade === 'gold')) badges.push('City gold');
      }
    }
  } catch { /* Missing or damaged local saves do not affect other records. */ }
  try {
    // Pool uses the Telegram scope only when it maps to this same account.
    const tg = localStorage.getItem('telegramId');
    const poolOwner = tg && localStorage.getItem('accountId:tg:' + tg) === owner ? tg : owner;
    const tournaments = ['american', '9ball', 'uk', 'albanian61']
      .map(variant => loadPoolCompetition(poolCompetitionKey(poolOwner, '', variant)))
      .filter(event => event?.framesPlayed > 0);
    if (tournaments.length) {
      const wins = Math.max(...tournaments.map(event => event.framesWon));
      records.push('Pool Royale · Best tournament ' + wins + ' frame' + (wins === 1 ? '' : 's') + ' won');
      if (tournaments.some(event => event.champion === 'you')) badges.push('Pool champion');
    }
  } catch { /* Restricted webviews still have favourites and rematches. */ }
  return { records, badges };
}

export function rematchInvitation(search) {
  const params = new URLSearchParams(search);
  const game = games.get(params.get('rematch'));
  const code = params.get('challenge');
  return game && game.multiplayer !== false && validCode.test(code) ? { game, code } : null;
}

export function inviteText(game) {
  const origin = import.meta.env.VITE_PUBLIC_APP_URL || 'https://tonplaygram-bot.onrender.com';
  const url = new URL('/games', origin);
  // A random reference only deduplicates accepts on the recipient's device.
  // It is never a player ID, room credential, stake or authentication token.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  url.searchParams.set('rematch', game.slug);
  url.searchParams.set('challenge', Array.from(bytes, n => n.toString(16).padStart(2, '0')).join(''));
  return 'Rematch in ' + game.name + '? Open the lobby and choose a mode together.\n' + url.href;
}

const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
const storageKey = scope => 'tpg.athleteActivity.v1.' + scope;

export function athleteActivity(scope) {
  const key = storageKey(scope);
  let raw = session.get(key);
  try {
    if (scope && !raw) raw = JSON.parse(localStorage.getItem(key));
  } catch { /* Counters are optional when storage is blocked. */ }
  return {
    views: count(raw?.views),
    accepted: count(raw?.accepted),
    recent: Array.isArray(raw?.recent) ? raw.recent.filter(id => validCode.test(id)).slice(-32) : []
  };
}

export function recordActivity(scope, code) {
  const next = athleteActivity(scope);
  if (!scope) return next;
  if (code === undefined) next.views++;
  else if (validCode.test(code) && !next.recent.includes(code)) {
    next.accepted++;
    next.recent = [...next.recent, code].slice(-32);
  }
  const key = storageKey(scope);
  try {
    localStorage.setItem(key, JSON.stringify(next));
    session.delete(key);
  } catch { session.set(key, next); }
  return next;
}
