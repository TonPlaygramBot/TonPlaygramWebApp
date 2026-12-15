import { useState, useSyncExternalStore } from 'react';
import games from '../config/gamesCatalog.js';
import { getPlayerId } from '../utils/telegram.js';

const gameBySlug = new Map(games.map(game => [game.slug, game]));
const temporary = new Map();
const change = 'tpg:favourite-games';

function playerKey() {
  try {
    const account = getPlayerId();
    if (account) return 'tpg.favouriteGames.v1.' + account;
  } catch {
    // A restricted webview may not allow the account or storage to be read.
  }
  return null;
}

function read(key) {
  if (temporary.has(key)) return temporary.get(key);
  try {
    return key ? localStorage.getItem(key) : null;
  } catch {
    return null;
  }
}

function parse(value) {
  try {
    const list = JSON.parse(value);
    if (Array.isArray(list)) {
      return [...new Set(list.filter(slug => gameBySlug.has(slug)))];
    }
  } catch {
    // Leave a corrupt or older record untouched until the next explicit edit.
  }
  return [];
}

function subscribe(update) {
  window.addEventListener(change, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(change, update);
    window.removeEventListener('storage', update);
  };
}

export default function useFavouriteGames() {
  const [key] = useState(playerKey);
  const value = useSyncExternalStore(subscribe, () => read(key), () => null);
  const slugs = parse(value);
  function toggle(slug) {
    if (!gameBySlug.has(slug)) return;
    const latest = parse(read(key));
    const next = latest.includes(slug) ? latest.filter(id => id !== slug) : [slug, ...latest];
    const data = JSON.stringify(next);
    try {
      if (key) localStorage.setItem(key, data);
      if (key) temporary.delete(key);
      else temporary.set(key, data);
    } catch {
      temporary.set(key, data);
    }
    window.dispatchEvent(new Event(change));
  }
  return { scope: key, favourites: slugs.map(slug => gameBySlug.get(slug)), toggle, sessionOnly: temporary.has(key) };
}
