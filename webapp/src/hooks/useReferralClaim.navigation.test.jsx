import { StrictMode, act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { claimReferral } from '../utils/api.js';
import useReferralClaim from './useReferralClaim.js';

vi.mock('../utils/api.js', () => ({ claimReferral: vi.fn() }));
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  useReferralClaim();
  return null;
}

describe('referral links', () => {
  let root;
  function launch(id, start) {
    window.Telegram = { WebApp: { initDataUnsafe: { user: { id }, start_param: start } } };
  }
  async function mount(path = '/') {
    window.history.replaceState({}, '', path);
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(<StrictMode><Probe /></StrictMode>));
  }
  async function signalAuth() {
    await act(async () => { window.dispatchEvent(new Event('telegramAuthUpdated')); });
  }
  beforeEach(() => {
    localStorage.clear();
    claimReferral.mockReset().mockResolvedValue({ message: 'claimed' });
  });
  afterEach(async () => {
    await act(async () => root?.unmount());
    delete window.Telegram;
    window.history.replaceState({}, '', '/');
    localStorage.clear();
  });

  it.each(['account', 'presale', 'airdrop', 'earn', 'games', 'game-invite', 'w_short', '42'])(
    'skips navigation, login and self referrals (%s)', async start => {
      launch(42, start);
      await mount();
      expect(claimReferral).not.toHaveBeenCalled();
    }
  );
  it.each(['718', 'b3ffab64-757a-4607-b383-98966c33d689', 'tpc-lmb0-a04', 'UQ' + 'A'.repeat(46)])(
    'keeps generated codes and submits only once in StrictMode (%s)', async code => {
      launch(42, code);
      await mount();
      await signalAuth();
      expect(claimReferral).toHaveBeenCalledExactlyOnceWith(42, code);
    }
  );
  it('waits for a current Telegram identity, scopes results and detaches on unmount', async () => {
    localStorage.setItem('telegramId', '9');
    localStorage.setItem('referral_claimed_legacy-code', '1');
    await mount('/?ref=legacy-code&tg=9#tgWebAppVersion=8');
    expect(claimReferral).not.toHaveBeenCalled();
    launch(42);
    await signalAuth();
    launch(43);
    await signalAuth();
    expect(claimReferral.mock.calls).toEqual([[42, 'legacy-code'], [43, 'legacy-code']]);
    await act(async () => root.unmount());
    root = null;
    launch(44);
    await signalAuth();
    expect(claimReferral).toHaveBeenCalledTimes(2);
  });
  it('allows a retry when a native bridge referral request rejects', async () => {
    launch(42, 'legacy-code');
    claimReferral.mockRejectedValueOnce(new Error('offline'));
    await mount('/?ref=legacy-code');
    expect(localStorage.length).toBe(0);
    await signalAuth();
    await signalAuth();
    expect(claimReferral.mock.calls).toEqual([[42, 'legacy-code'], [42, 'legacy-code']]);
  });
  it('remembers a verified campaign invitation even if rewards are claimed separately', async () => {
    const code = 'w_' + 'x-y_'.repeat(6);
    launch(42, code);
    claimReferral.mockResolvedValueOnce({ message: 'invite recorded', total: 1 });
    await mount();
    await signalAuth();
    expect(claimReferral).toHaveBeenCalledExactlyOnceWith(42, code);
  });
  it.each([
    { error: 'Network request failed' },
    { message: 'cannot claim own code' },
    { message: 'already claimed' },
    { error: 'failed', message: 'claimed' }
  ])('does not cache an unconfirmed result ($message $error)', async result => {
    launch(42, '51');
    claimReferral.mockResolvedValueOnce(result);
    await mount();
    expect(localStorage.length).toBe(0);
    await signalAuth();
    await signalAuth();
    expect(claimReferral).toHaveBeenCalledTimes(2);
  });
});
