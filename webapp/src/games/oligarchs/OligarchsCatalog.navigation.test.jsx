import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Games from '../../pages/Games.jsx';
import Lobby from './Lobby.jsx';
import catalog, { inviteGamesCatalog } from '../../config/gamesCatalog.js';

vi.mock('../../utils/telegram.js', () => ({
  getPlayerId: () => 'iri',
  getTelegramFirstName: () => 'Iri'
}));
vi.mock('../../hooks/useAppDownload.js', () => ({ default: () => ({ status: 'installed' }) }));
vi.mock('../../hooks/useTelegramBackButton.js', () => ({ default: () => {} }));
vi.mock('../../components/LeaderboardCard.jsx', () => ({ default: () => null }));
vi.mock('../../components/GameTransactionsCard.jsx', () => ({ default: () => null }));
vi.mock('../../config/onlineContract.js', () => ({
  ONLINE_READINESS_BY_GAME: {},
  fetchOnlineReadinessMap: async () => null,
  getOnlineReadiness: () => ({ label: 'Beta' })
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
it('Games search opens the Albanian Oligarchs room lobby without offering a generic stake invitation', async () => {
  const host = document.createElement('div');
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <MemoryRouter
          initialEntries={['/games']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <Routes>
            <Route path="/games" element={<Games />} />
            <Route path="/games/oligarchs/lobby" element={<Lobby />} />
          </Routes>
        </MemoryRouter>
      )
    );
    const search = host.querySelector('[type="search"]');
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(
        search,
        'oligarkët shqiperi'
      );
      search.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const links = host.querySelectorAll('a[data-game]');
    expect(links.length).toBe(1);
    const game = catalog.find((g) => g.slug === 'oligarchs');
    expect(game.inviteFlow).toBe('room-code');
    expect(inviteGamesCatalog).not.toContain(game);
    expect(links[0].dataset.game).toBe(game.slug);
    expect(links[0].getAttribute('href')).toBe('/games/oligarchs/lobby');
    expect(links[0].querySelector('img').getAttribute('src')).toBe(game.image);
    act(() => links[0].click());
    expect(host.querySelector('img').alt).toBe(game.name);
    expect(host.querySelector('img').getAttribute('src')).toBe(game.image);
    expect(host.textContent).toContain('Kundër AI');
    expect(host.textContent).toContain('Online');
  } finally {
    act(() => root.unmount());
  }
});
