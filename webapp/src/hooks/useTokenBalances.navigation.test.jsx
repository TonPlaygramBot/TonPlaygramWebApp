import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import BalanceSummary from '../components/BalanceSummary.jsx';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTonAddress } from '@tonconnect/ui-react';
import { createAccount, getAccountBalance, getTonBalance } from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import { loadGoogleProfile } from '../utils/google.js';
import useTokenBalances from './useTokenBalances.js';

vi.mock('../components/LoginOptions.jsx', () => ({ default: () => <p>Sign in</p> }));
vi.mock('@tonconnect/ui-react', () => ({ useTonAddress: vi.fn() }));
vi.mock('../utils/telegram.js', () => ({ getTelegramId: vi.fn() }));
vi.mock('../utils/google.js', () => ({ loadGoogleProfile: vi.fn() }));
vi.mock('../utils/api.js', () => ({
  createAccount: vi.fn(), getAccountBalance: vi.fn(), getTonBalance: vi.fn()
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const reply = (balance) => ({ ok: true, json: async () => ({ balance }) });

describe('authenticated TPG and external wallet balances', () => {
  let root, latest, host;
  function Probe() {
    latest = useTokenBalances();
    return null;
  }
  const render = () => act(async () => root.render(<Probe />));
  const signal = (name, detail) => act(async () => {
    window.dispatchEvent(new CustomEvent(name, { detail }));
  });
  beforeEach(() => {
    host = document.createElement('div');
    root = createRoot(host);
    localStorage.clear();
    vi.resetAllMocks();
    getTelegramId.mockReturnValue(null);
    loadGoogleProfile.mockReturnValue(null);
    useTonAddress.mockReturnValue('');
    createAccount.mockImplementation(async (tg, google) => ({ accountId: String(tg || google.id) }));
    getAccountBalance.mockResolvedValue({ balance: 0 });
    vi.stubGlobal('fetch', vi.fn(async () => reply(1e9)));
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    localStorage.clear();
    vi.unstubAllGlobals();
  });

  it('refreshes only the signed account after a claim and ignores event amounts', async () => {
    await render();
    expect(latest.tpcBalanceStatus).toBe('idle');
    expect(createAccount).not.toHaveBeenCalled();
    getTelegramId.mockReturnValue(18);
    await signal('telegramAuthUpdated');
    expect(latest.tpcBalanceStatus).toBe('success');
    expect(latest.tpcBalance).toBe(0);
    await signal('telegramAuthUpdated');
    getAccountBalance.mockResolvedValue({ balance: 5000 });
    await signal('tpgBalanceUpdated', { accountId: 'different', balance: 99000 });
    expect(createAccount).toHaveBeenCalledTimes(1);
    expect(getAccountBalance).toHaveBeenLastCalledWith('18');
    expect(latest.tpcBalance).toBe(5000);
    expect(fetch).not.toHaveBeenCalled();
    await act(async () => root.render(null));
    await signal('tpgBalanceUpdated');
    expect(getAccountBalance).toHaveBeenCalledTimes(2);
  });

  it('discards obsolete account and balance responses after a sign-in change', async () => {
    const pending = Promise.withResolvers();
    const previous = Promise.withResolvers();
    loadGoogleProfile.mockReturnValue({ id: 'first' });
    createAccount.mockReturnValueOnce(pending.promise);
    await render();
    expect(latest.tpcBalanceStatus).toBe('loading');
    loadGoogleProfile.mockReturnValue({ id: 'second' });
    getAccountBalance.mockReturnValueOnce(previous.promise);
    await signal('googleProfileUpdated');
    getTelegramId.mockReturnValue(19);
    getAccountBalance.mockResolvedValue({ balance: 32 });
    await signal('telegramAuthUpdated');
    await act(async () => {
      pending.resolve({ accountId: 'first', walletAddress: 'stale' });
      previous.resolve({ balance: 50 });
    });
    expect(latest.tpcBalance).toBe(32);
    expect(latest.walletAddress).toBe('');
    expect(localStorage.getItem('walletAddress')).toBeNull();
    expect(getAccountBalance.mock.calls).toEqual([['second'], ['19']]);
    getTelegramId.mockReturnValue(null);
    loadGoogleProfile.mockReturnValue(null);
    await signal('googleProfileUpdated');
    expect(latest.tpcBalanceStatus).toBe('idle');
    expect(latest.tpcBalance).toBeNull();
  });

  it('distinguishes failed, malformed and zero balances and permits retry', async () => {
    getTelegramId.mockReturnValue(20);
    createAccount.mockResolvedValueOnce({ error: 'invalid_session' });
    await render();
    expect(latest.tpcBalanceStatus).toBe('error');
    expect(latest.tpcBalance).toBeNull();
    expect(getAccountBalance).not.toHaveBeenCalled();
    for (const response of [{ error: 'network' }, {}, { balance: '' }, { balance: null }]) {
      getAccountBalance.mockResolvedValueOnce(response);
      await act(async () => latest.refreshTpcBalance());
      expect(latest.tpcBalanceStatus).toBe('error');
      expect(latest.tpcBalance).toBeNull();
    }
    await act(async () => latest.refreshTpcBalance());
    expect(latest.tpcBalanceStatus).toBe('success');
    expect(latest.tpcBalance).toBe(0);
  });

  it('displays the Google balance and lets a Telegram user retry failed loads without showing zero', async () => {
    await act(async () => root.render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><BalanceSummary /></MemoryRouter>));
    expect(host.textContent).toBe('Sign in');
    loadGoogleProfile.mockReturnValue({ id: 'google' });
    getAccountBalance.mockResolvedValueOnce({ balance: 25 });
    await signal('googleProfileUpdated');
    expect(host.querySelector('dd').textContent).toContain('25');
    getTelegramId.mockReturnValue(12);
    getAccountBalance.mockResolvedValueOnce({ error: 'unavailable' });
    await signal('telegramAuthUpdated');
    expect(host.querySelector('dd').textContent).toContain('Unavailable');
    getAccountBalance.mockResolvedValueOnce({ balance: 127 });
    await act(async () => host.querySelector('button[aria-label="Retry TPG in app balance"]').click());
    expect(host.querySelector('dd').textContent).toContain('127');
  });

  it('honors a wallet change during account startup', async () => {
    const registration = Promise.withResolvers();
    getTelegramId.mockReturnValue(3);
    createAccount.mockReturnValueOnce(registration.promise);
    await render();
    localStorage.setItem('walletAddress', 'preferred');
    await signal('walletAddressUpdated');
    await act(async () => registration.resolve({ accountId: '3', walletAddress: 'old' }));
    expect(latest.walletAddress).toBe('preferred');
    expect(localStorage.getItem('walletAddress')).toBe('preferred');
  });

  it('shows only the current wallet and never displays a malformed response as zero', async () => {
    const old = Promise.withResolvers();
    localStorage.setItem('walletAddress', 'saved');
    fetch.mockReturnValueOnce(old.promise);
    await render();
    expect(latest.connectedWalletAddress).toBe('');
    expect(latest.walletAddress).toBe('saved');
    expect(latest.externalBalanceStatus).toBe('loading');
    useTonAddress.mockReturnValue('connected');
    await render();
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true);
    await act(async () => old.resolve(reply(5e9)));
    expect(latest.walletAddress).toBe('connected');
    expect(latest.tonBalance).toBe(1);
    fetch.mockResolvedValue(reply(null));
    getTonBalance.mockResolvedValueOnce({ balance: '0.8' });
    await act(async () => latest.refreshExternalBalances());
    expect(latest.tonBalance).toBe(0.8);
    getTonBalance.mockResolvedValueOnce({ balance: 'bad data' });
    await act(async () => latest.refreshExternalBalances());
    expect(latest.tonBalance).toBeNull();
    expect(latest.externalBalanceStatus).toBe('error');
    expect(latest.externalBalanceError).toContain('unavailable');
    localStorage.removeItem('walletAddress');
    useTonAddress.mockReturnValue('');
    await signal('walletAddressUpdated');
    expect(latest.externalBalanceStatus).toBe('idle');
    expect(latest.walletAddress).toBe('');
    expect(latest.externalBalanceError).toBe('');
  });
});
