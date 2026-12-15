import { useCallback, useEffect, useRef, useState } from 'react';
import { useTonAddress } from '@tonconnect/ui-react';
import { createAccount, getAccountBalance, getTonBalance } from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import { loadGoogleProfile } from '../utils/google.js';

function readIdentity() {
  let telegramId;
  try {
    telegramId = getTelegramId();
  } catch {
    // A browser with storage disabled may have no Telegram identity.
  }
  const googleProfile = telegramId ? null : loadGoogleProfile();
  const owner = telegramId ? `telegram:${telegramId}` : googleProfile?.id ? `google:${googleProfile.id}` : '';
  const hasTelegramAuth = Boolean(telegramId && window.Telegram?.WebApp?.initData);
  return { telegramId, googleProfile, owner, hasTelegramAuth };
}

function readStoredWallet(owner) {
  try {
    const savedOwner = localStorage.getItem('accountOwnerKey');
    if (!savedOwner || savedOwner === owner) return localStorage.getItem('walletAddress') || '';
  } catch {
    // A live TonConnect session can still supply the address.
  }
  return '';
}

function readBalance(payload) {
  const value = payload?.balance;
  const numeric = typeof value === 'string' && value.trim() ? Number(value) : value;
  if (payload?.error || !Number.isFinite(numeric)) throw new Error('Balance unavailable');
  return numeric;
}

function balanceStatus(enabled, current, value) {
  if (!enabled) return 'idle';
  if (!current) return 'loading';
  return value == null ? 'error' : 'success';
}

export default function useTokenBalances() {
  const [identity, setIdentity] = useState(readIdentity);
  const { owner, telegramId } = identity;
  const [storedWallet, setStoredWallet] = useState(() => readStoredWallet(owner));
  const connectedWalletAddress = useTonAddress(true) || '';
  const walletAddress = connectedWalletAddress || storedWallet;
  const [inApp, setInApp] = useState(null);
  const [external, setExternal] = useState(null);
  const [tpcRefreshKey, setTpcRefreshKey] = useState(0);
  const [externalRefreshKey, setExternalRefreshKey] = useState(0);
  const account = useRef(null);
  const walletChange = useRef(null);
  const refreshTpcBalance = useCallback(() => setTpcRefreshKey(key => key + 1), []);
  const refreshExternalBalances = useCallback(() => setExternalRefreshKey(key => key + 1), []);

  useEffect(() => {
    walletChange.current = { connectedWalletAddress };
  }, [connectedWalletAddress]);

  useEffect(() => {
    function syncIdentity(event) {
      const next = readIdentity();
      if (next.owner !== owner) {
        setStoredWallet('');
        setIdentity(next);
      } else if (next.hasTelegramAuth !== identity.hasTelegramAuth ||
          (event.type === 'googleProfileUpdated' && next.googleProfile?.id)) {
        // The signed credentials may have arrived after the user id.
        setIdentity(next);
      }
    }
    function syncWallet() {
      walletChange.current = { ...walletChange.current };
      setStoredWallet(readStoredWallet(owner));
    }
    function syncStorage(event) {
      if (!event.key || ['telegramId', 'googleProfile', 'googleId'].includes(event.key)) syncIdentity(event);
      if (!event.key || event.key === 'walletAddress') syncWallet();
    }
    function onReturn() {
      setStoredWallet(readStoredWallet(owner));
      refreshExternalBalances();
    }
    const listeners = {
      telegramAuthUpdated: syncIdentity,
      googleProfileUpdated: syncIdentity,
      tpgBalanceUpdated: event => {
        syncIdentity(event);
        refreshTpcBalance();
      },
      walletAddressUpdated: syncWallet,
      storage: syncStorage,
      focus: onReturn,
      pageshow: onReturn,
    };
    for (const [type, listener] of Object.entries(listeners)) window.addEventListener(type, listener);
    return () => {
      for (const [type, listener] of Object.entries(listeners)) window.removeEventListener(type, listener);
    };
  }, [owner, identity.hasTelegramAuth, refreshExternalBalances, refreshTpcBalance]);

  useEffect(() => {
    if (!identity.owner) {
      account.current = null;
      return;
    }
    let active = true;
    async function load() {
      try {
        // Reward events invalidate the balance only. Never accept a balance or
        // account id supplied by an event, or recreate the account on each claim.
        if (account.current?.identity !== identity) {
          const walletAtStart = walletChange.current;
          const result = await createAccount(identity.telegramId, identity.googleProfile);
          if (!active) return;
          if (result?.error || !result?.accountId) throw new Error('Account unavailable');
          account.current = { identity, id: result.accountId };
          // A wallet connect or disconnect during the request takes precedence.
          if (result.walletAddress && !walletAtStart.connectedWalletAddress && walletAtStart === walletChange.current) {
            setStoredWallet(result.walletAddress);
            try {
              localStorage.setItem('walletAddress', result.walletAddress);
            } catch {
              // The current page can still show this account's wallet.
            }
          }
        }
        const balance = readBalance(await getAccountBalance(account.current.id));
        if (active) setInApp({ identity, tpcRefreshKey, balance });
      } catch {
        if (active) setInApp({ identity, tpcRefreshKey, balance: null });
      }
    }
    load();
    return () => { active = false; };
  }, [identity, tpcRefreshKey]);

  useEffect(() => {
    if (!walletAddress) return;
    const controller = new AbortController();
    const { signal } = controller;
    async function load() {
      let balance;
      try {
        const response = await fetch(
          `https://tonapi.io/v2/accounts/${encodeURIComponent(walletAddress)}`,
          { signal }
        );
        if (!response.ok) throw new Error('TON service unavailable');
        balance = readBalance(await response.json()) / 1e9;
      } catch {
        if (signal.aborted) return;
        try {
          balance = readBalance(await getTonBalance(walletAddress));
        } catch {
          balance = null;
        }
      }
      if (!signal.aborted) setExternal({ walletAddress, externalRefreshKey, balance });
    }
    load();
    return () => controller.abort();
  }, [walletAddress, externalRefreshKey]);

  // Key both results so the first render after a change cannot flash a prior
  // account's balance before React cleans up the previous effect.
  const currentTpc = inApp?.identity === identity && inApp.tpcRefreshKey === tpcRefreshKey;
  const currentExternal = external?.walletAddress === walletAddress && external.externalRefreshKey === externalRefreshKey;
  const tpcBalance = currentTpc ? inApp.balance : null;
  const tonBalance = currentExternal ? external.balance : null;
  const tpcBalanceStatus = balanceStatus(owner, currentTpc, tpcBalance);
  const externalBalanceStatus = balanceStatus(walletAddress, currentExternal, tonBalance);

  return {
    tpcBalance,
    tpcBalanceStatus,
    refreshTpcBalance,
    tonBalance,
    tpcWalletBalance: null,
    externalTpgStatus: 'unavailable',
    telegramId,
    walletAddress,
    connectedWalletAddress,
    externalBalanceStatus,
    externalBalanceError: externalBalanceStatus === 'error' ? 'Balance is temporarily unavailable.' : '',
    refreshExternalBalances,
  };
}
