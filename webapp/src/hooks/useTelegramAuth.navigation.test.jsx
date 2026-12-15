import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import useTelegramAuth from './useTelegramAuth.js';
import useReferralClaim from './useReferralClaim.js';
import { claimReferral, createAccount } from '../utils/api.js';
import { socket } from '../utils/socket.js';
import { storeGoogleCredential, storeGoogleProfile } from '../utils/google.js';
import {
  getPlayerId, getTelegramId, getTelegramUserData, getTelegramPhotoUrl,
  getTelegramUsername, getTpcAccountId, isTelegramWebView
} from '../utils/telegram.js';

vi.mock('../utils/api.js', () => ({ createAccount: vi.fn(), claimReferral: vi.fn() }));
vi.mock('../utils/socket.js', () => ({ socket: { emit: vi.fn() } }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  useTelegramAuth();
  useReferralClaim();
  return null;
}

describe('native account selection', () => {
  let root;
  function googleCredential(sub = 'current') {
    const payload = btoa(JSON.stringify({ sub, exp: Date.now() / 1000 + 600 }));
    // Only freshness is evaluated by the client. The server verifies signatures.
    return 'header.' + payload + '.signature';
  }
  async function mount() {
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Probe />));
  }
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/?tg=91&ref=125');
    window.__TONPLAYGRAM_BRIDGE__ = { source: 'storage' };
    window.Telegram = { WebApp: { initData: '', initDataUnsafe: {
      user: { id: 91, username: 'previous', photo_url: 'old.jpg' }, start_param: '125'
    } } };
    localStorage.setItem('telegramId', '91');
    localStorage.setItem('accountId', 'prior-id');
    localStorage.setItem('accountOwnerKey', 'telegram:91');
    storeGoogleProfile({ id: 'current' });
    createAccount.mockResolvedValue({ accountId: 'server-id' });
    claimReferral.mockResolvedValue({ message: 'already claimed' });
  });
  afterEach(async () => {
    if (root) await act(async () => root.unmount());
    root = null;
    delete window.__TONPLAYGRAM_BRIDGE__;
    delete window.Telegram;
    window.history.replaceState({}, '', '/');
    localStorage.clear();
    sessionStorage.clear();
  });

  it('registers the resolved Google owner and ignores Telegram hints and a stale invite', async () => {
    storeGoogleCredential(googleCredential());
    await mount();
    expect(createAccount).toHaveBeenCalledExactlyOnceWith(undefined, expect.objectContaining({ id: 'current' }));
    expect(socket.emit).toHaveBeenCalledExactlyOnceWith('register', { tpcAccountNumber: 'server-id' });
    expect(claimReferral).not.toHaveBeenCalled();
    expect(getTelegramId()).toBeNull();
    expect(isTelegramWebView()).toBe(false);
    expect(getTelegramUserData()).toBeNull();
    expect(getTelegramUsername()).toBe('');
    expect(getTelegramPhotoUrl()).toBe('');
    expect(getTpcAccountId()).not.toBe('prior-id');
    localStorage.setItem('accountId', 'server-id');
    localStorage.setItem('accountOwnerKey', 'google:current');
    expect(getPlayerId()).toBe('server-id');
    expect(localStorage.getItem('accountId:google:current')).toBe('server-id');
  });

  it('waits for a fresh matching Google credential after an APK restart', async () => {
    storeGoogleCredential(googleCredential('other'));
    await mount();
    expect(createAccount).not.toHaveBeenCalled();
    expect(socket.emit).not.toHaveBeenCalled();
    await act(async () => storeGoogleCredential(googleCredential()));
    expect(createAccount).toHaveBeenCalledExactlyOnceWith(undefined, expect.objectContaining({ id: 'current' }));
    expect(socket.emit).toHaveBeenCalledExactlyOnceWith('register', { tpcAccountNumber: 'server-id' });
  });

  it('preserves real Telegram initData even with Google credentials and bridge metadata', async () => {
    storeGoogleCredential(googleCredential());
    window.Telegram.WebApp.initData = 'signed-by-telegram';
    await mount();
    expect(isTelegramWebView()).toBe(true);
    expect(getTelegramId()).toBe(91);
    expect(createAccount).toHaveBeenCalledExactlyOnceWith(91);
    expect(claimReferral).toHaveBeenCalledExactlyOnceWith(91, '125');
  });
});
