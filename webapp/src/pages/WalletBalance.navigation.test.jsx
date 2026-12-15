import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccount, getAccountBalance, getAccountTransactions, sendAccountTpc } from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import Wallet from './Wallet.jsx';

vi.mock('@tonconnect/ui-react', () => ({ useTonAddress: () => '' }));
vi.mock('../utils/telegram.js', () => ({ getTelegramId: vi.fn() }));
vi.mock('../utils/google.js', () => ({ loadGoogleProfile: () => null }));
vi.mock('../utils/api.js', () => ({
  createAccount: vi.fn(), getAccountBalance: vi.fn(), getAccountTransactions: vi.fn(), sendAccountTpc: vi.fn()
}));
vi.mock('../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));
vi.mock('../components/LoginOptions.jsx', () => ({ default: () => <p>Sign in</p> }));
vi.mock('../components/LinkGoogleButton.jsx', () => ({ default: () => null }));
vi.mock('../components/TonConnectButton.jsx', () => ({ default: () => null }));
vi.mock('../components/NftGiftCard.jsx', () => ({ default: () => null }));
vi.mock('../components/ConfirmPopup.jsx', () => ({ default: () => null }));
vi.mock('../components/InfoPopup.jsx', () => ({ default: () => null }));
vi.mock('../components/TransactionDetailsPopup.jsx', () => ({ default: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Wallet account and balance recovery', () => {
  let host, root;
  const status = () => host.querySelector('[role=status]');
  const retry = () => act(async () => status().querySelector('button').click());
  const render = (accountIdOverride = '') => act(async () => {
    root.render(<Wallet accountIdOverride={accountIdOverride} />);
  });

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    getTelegramId.mockReturnValue(18);
    createAccount.mockResolvedValue({ accountId: 'current' });
    getAccountBalance.mockResolvedValue({ balance: 0 });
    getAccountTransactions.mockResolvedValue({ transactions: [] });
    host = document.createElement('div');
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    window.history.replaceState(null, '', '/');
    vi.useRealTimers();
    localStorage.clear();
    expect(sendAccountTpc).not.toHaveBeenCalled();
  });

  it('handles late sign-in, account rejection, and a successful retry', async () => {
    getTelegramId.mockReturnValue(null);
    await render();
    expect(host.textContent).toBe('Sign in');
    getTelegramId.mockReturnValue(42);
    createAccount.mockResolvedValueOnce({ error: 'forbidden' });
    await act(async () => window.dispatchEvent(new Event('telegramAuthUpdated')));
    expect(status().textContent).toContain('Unable to verify');
    expect(getAccountBalance).not.toHaveBeenCalled();
    await retry();
    expect(status().textContent.replace(/\D/g, '')).toBe('000');
    expect(getAccountBalance).toHaveBeenCalledWith('current');
    getAccountBalance.mockResolvedValueOnce({ balance: 5000 });
    await act(async () => window.dispatchEvent(new Event('tpgBalanceUpdated')));
    expect(status().textContent.replace(/\D/g, '')).toBe('500000');
  });

  it('never shows a false zero for either a normal or an embedded account', async () => {
    getAccountBalance.mockRejectedValueOnce(new Error('offline'));
    await render();
    expect(status().textContent).toContain('unavailable');
    getAccountBalance.mockResolvedValueOnce({ balance: null });
    await render('embedded');
    expect(status().textContent).toContain('unavailable');
    getAccountBalance.mockResolvedValueOnce({ balance: 38 });
    await retry();
    expect(getAccountBalance).toHaveBeenLastCalledWith('embedded');
    expect(status().textContent).toContain('38');
  });

  it('allows a retry after a suspended request and ignores a late balance', async () => {
    vi.useFakeTimers();
    const late = Promise.withResolvers();
    getAccountBalance.mockReturnValueOnce(late.promise);
    await render();
    expect(status().textContent).toContain('Loading');
    await act(async () => vi.advanceTimersByTimeAsync(15001));
    expect(status().textContent).toContain('unavailable');
    getAccountBalance.mockResolvedValueOnce({ balance: 92 });
    await retry();
    await act(async () => late.resolve({ balance: 17 }));
    expect(status().textContent).toContain('92');
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each(['send','receive'])('opens the %s action without selecting an account from a link', async mode => {
    localStorage.setItem('devAccountId', 'stale');
    window.history.replaceState(null, '', '/wallet?mode=' + mode + '&dev=untrusted');
    const previous = HTMLElement.prototype.scrollIntoView;
    const scroll = vi.fn();
    HTMLElement.prototype.scrollIntoView = scroll;
    try {
      await render();
      expect(scroll.mock.instances[0].getAttribute('aria-label').toLowerCase()).toBe(mode + ' tpg');
      expect(getAccountBalance).toHaveBeenCalledWith('current');
      expect(host.textContent).not.toContain('untrusted');
    } finally {
      HTMLElement.prototype.scrollIntoView = previous;
    }
  });

  it('previews server-rounded fees before confirmation and blocks spending over the balance', async () => {
    getAccountBalance.mockResolvedValueOnce({ balance: 102 });
    await render();
    const write = (label, value) => act(async () => {
      const input = host.querySelector('input[aria-label="' + label + '"]');
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await write('Receiver Account Number', 'other');
    await write('Amount', '100');
    expect(host.textContent).toContain('You pay 102 TPG · They receive 99 TPG');
    const submit = host.querySelector('[aria-label="Send TPG"] button');
    expect(submit.disabled).toBe(false);
    await write('Amount', '101');
    expect(submit.disabled).toBe(true);
    expect(host.textContent).toContain('Insufficient balance');
  });
});
