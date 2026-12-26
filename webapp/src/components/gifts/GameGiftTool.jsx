import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { getAccountInfo } from '../../utils/api.js';
import { getPlayerId } from '../../utils/telegram.js';
import { GIFT_BY_ID } from '../../utils/nftGifts.js';
import { gameAt, gearFor } from './gameGear.js';
import { equipGear, selectedGear } from './gearSelection.js';
import { attachGameTool } from './touchFeedback.js';

export { attachGameTool };

export default function GameGiftTool() {
  const { pathname } = useLocation(),
    slug = gameAt(pathname);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const changed = (event) => {
      if (
        event.type === 'storage' &&
        event.key &&
        !event.key.startsWith('accountId') &&
        !event.key.startsWith('tpg.gameTool.v1.')
      )
        return;
      refresh((n) => n + 1);
    };
    const events = [
      'tpg:gear',
      'tpg:gifts-updated',
      'storage',
      'telegramAuthUpdated',
      'googleProfileUpdated'
    ];
    for (const name of events) window.addEventListener(name, changed);
    return () => {
      for (const name of events) window.removeEventListener(name, changed);
    };
  }, []);
  useEffect(() => {
    if (!slug) return;
    let disposed = false,
      detach;
    let account, selected;
    try {
      // Don't create a game identity just to look for optional preferences.
      account = localStorage.getItem('accountId');
      selected = selectedGear(account);
      if (!selected || getPlayerId() !== account) return;
    } catch {
      return;
    }
    getAccountInfo(account)
      .then((info) => {
        if (disposed || info?.error || info?.accountId !== account || !Array.isArray(info.gifts)) return;
        const owned = info.gifts.find((item) => item._id === selected);
        if (!owned) {
          equipGear(account, null);
          return;
        }
        if (gearFor(owned.gift)) detach = attachGameTool(document.body, GIFT_BY_ID[owned.gift]);
      })
      .catch(() => {
        /* Optional feedback never blocks a game launch. */
      });
    return () => {
      disposed = true;
      detach?.();
    };
  }, [slug, revision]);
  return null;
}
