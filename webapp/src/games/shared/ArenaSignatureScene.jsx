import React, { useEffect, useState } from 'react';
import { getArenaSignatureSet } from './arenaSignatureCollection.js';
import { getArenaSignatureSelection, prefersLegacyArenaFurniture } from '../../utils/arenaSignatureStore.js';
import { FREE_ARENA_SIGNATURE_SET_ID, resolveOwnedArenaSignatureSet } from './arenaSignatureSession.mjs';

const FREE_SET = getArenaSignatureSet(FREE_ARENA_SIGNATURE_SET_ID);
const LOAD_LIMIT_MS = 1100;
const PENDING = Symbol('arena-handshake');

// Resolve once before the match. Free/offline and legacy appearance never
// depend on Store, and an equip event cannot replace assets during a match.
export default function ArenaSignatureScene({ readAccountId, children }) {
  const [accountId] = useState(() => {
    try { return String(readAccountId() || 'guest'); } catch { return 'guest'; }
  });
  const [preferLegacy] = useState(() => prefersLegacyArenaFurniture(accountId));
  const [set, setSet] = useState(() => accountId === 'guest' ? FREE_SET : preferLegacy ? null : PENDING);

  useEffect(() => {
    if (accountId === 'guest' || preferLegacy) return;
    let active = true;
    let settled = false;
    const settle = (inventory) => {
      if (!active || settled) return;
      settled = true;
      window.clearTimeout(limit);
      let liveAccount;
      try { liveAccount = String(readAccountId() || 'guest'); } catch { liveAccount = 'guest'; }
      setSet(resolveOwnedArenaSignatureSet({
        accountId: liveAccount === accountId ? accountId : null,
        inventory,
        findSet: getArenaSignatureSet
      }));
    };
    const limit = window.setTimeout(() => settle(null), LOAD_LIMIT_MS);
    Promise.resolve().then(() => getArenaSignatureSelection(accountId))
      .then(settle, () => settle(null));
    return () => { active = false; window.clearTimeout(limit); };
  }, [accountId, preferLegacy, readAccountId]);

  if (set === PENDING) return <div className="h-full bg-black text-center text-sm text-white" role="status">Loading arena…</div>;
  return children(set);
}
