import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import Home from './Home.jsx';
import useTokenBalances from '../hooks/useTokenBalances.js';

vi.mock('../hooks/useTokenBalances.js', () => ({ default: vi.fn() }));
vi.mock('../hooks/useWalletUsdValue.js', () => ({ default: () => null }));
vi.mock('../hooks/useLaunchStatus.js', () => ({ default: () => ({ data: null, loading: true }) }));
vi.mock('../hooks/useAppDownload.js', () => ({ default: () => ({ status: 'installed' }) }));
vi.mock('../hooks/useFavouriteGames.js', () => ({
  default: () => ({ favourites: [{ slug: 'poolroyale', name: 'Pool Royale', route: '/games/poolroyale/lobby' }] })
}));
vi.mock('../utils/api.js', () => ({ ping: async () => 'ok' }));
vi.mock('../components/ThemePicker.jsx', () => ({ default: () => null }));
vi.mock('../components/TonConnectButton.jsx', () => ({ default: () => <button>Connect</button> }));
vi.mock('../components/LinkGoogleButton.jsx', () => ({ default: () => null }));
vi.mock('../components/PlatformHelpAgentCard.jsx', () => ({ default: () => null }));
vi.mock('../components/ProjectAchievementsCard.jsx', () => ({ default: () => <section id="milestones" /> }));
vi.mock('../components/PwaDownloadFrame.jsx', () => ({ AppDownloadPanel: () => <section id="app-download" /> }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
let host, root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  useTokenBalances.mockReturnValue({ tpcBalanceStatus: 'idle' });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

function render(path = '/') {
  return act(async () => root.render(<MemoryRouter initialEntries={[path]}><Home /></MemoryRouter>));
}

it('shows the original introduction, favourites and wallet in order, with the installer last', async () => {
  await render();
  const order = ['.home-intro', '.tpg-favourites', '#tpg-presale', '[aria-label="Welcome Bonus"]',
    '#account', '#milestones', '#app-download'];
  const regions = Array.from(host.querySelectorAll(order.join(',')));
  expect(regions.map((region, index) => region.matches(order[index]))).toEqual(order.map(() => true));
  expect(host.querySelector('.home-intro').closest('details')).toBeNull();
  expect(host.querySelector('.home-page').lastElementChild.id).toBe('app-download');
  for (const href of ['/earn#airdrop', '/presale', '/wallet?mode=send', '/wallet?mode=receive']) {
    expect(host.querySelector('a[href="' + href + '"]')).toBeTruthy();
  }
});

it('exposes one prominent Android section on Home and links only to a configured signed release', async () => {
  vi.stubEnv('VITE_LAUNCHER_URL', '');
  vi.stubEnv('VITE_LAUNCHER_SHA256', '');
  try {
    await render();
    let section = host.querySelector('#android-apk-download');
    expect(host.querySelectorAll('#android-apk-download')).toHaveLength(1);
    expect(section.querySelector('a')).toBeNull();
    expect(section.textContent).toContain('being verified');
    expect(section.compareDocumentPosition(host.querySelector('.home-intro')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    vi.stubEnv('VITE_LAUNCHER_URL', 'https://downloads.example.org/tonplaygram.apk');
    vi.stubEnv('VITE_LAUNCHER_SHA256', 'a'.repeat(64));
    await render();
    section = host.querySelector('#android-apk-download');
    expect(section.querySelector('a').href).toBe('https://downloads.example.org/tonplaygram.apk');
    expect(section.querySelector('a').textContent).toContain('Download Android APK');
  } finally { vi.unstubAllEnvs(); }
});

it('focuses the deep-linked account and keeps a saved address distinct from a live connection', async () => {
  const refreshTpcBalance = vi.fn();
  const refreshExternalBalances = vi.fn();
  const balances = { walletAddress: 'saved', tpcBalanceStatus: 'error', refreshTpcBalance,
    externalBalanceError: 'Unavailable', refreshExternalBalances };
  useTokenBalances.mockReturnValue(balances);
  await render('/#account');
  const account = host.querySelector('#account');
  expect(document.activeElement).toBe(account);
  expect(account.textContent).toContain('Saved address · Disconnected');
  expect(account.textContent).not.toContain('Wallet connected');
  for (const button of account.querySelectorAll('button')) {
    if (/retry/i.test(button.textContent)) button.click();
  }
  expect(refreshTpcBalance).toHaveBeenCalledOnce();
  expect(refreshExternalBalances).toHaveBeenCalledOnce();
  useTokenBalances.mockReturnValue({ ...balances, connectedWalletAddress: 'saved', tpcBalanceStatus: 'ready', tpcBalance: 0 });
  await render('/#account');
  expect(account.textContent).toContain('Wallet connected');
  expect(account.textContent).not.toContain('Disconnected');
  expect(account.querySelector('a[href="/wallet"]').textContent).toBe((0).toLocaleString(undefined, {minimumFractionDigits: 2}));
});
