import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAccount } from '../utils/api.js';
import { getTelegramId } from '../utils/telegram.js';
import { getPoolRoyalInventory } from '../utils/poolRoyalInventory.js';
import { getDominoRoyalInventory } from '../utils/dominoRoyalInventory.js';
import { collectFnshGift, readFnshGifts } from '../games/tiranastreets-november/revolucion/fnshGifts.mjs';
import Nfts from './Nfts.jsx';

vi.mock('../utils/api.js', () => ({ createAccount: vi.fn() }));
vi.mock('../utils/telegram.js', () => ({ getTelegramId: vi.fn() }));
vi.mock('../utils/google.js', () => ({ loadGoogleProfile: () => null }));
vi.mock('../components/LoginOptions.jsx', () => ({ default: () => <p>Sign in</p> }));
vi.mock('../components/NftGiftCard.jsx', () => ({
  default: props => <aside>{JSON.stringify(props)}</aside>
}));
vi.mock('../utils/poolRoyalInventory.js', () => ({
  getPoolRoyalInventory: vi.fn(), listOwnedPoolRoyalOptions: items => items
}));
vi.mock('../utils/dominoRoyalInventory.js', () => ({
  getDominoRoyalInventory: vi.fn(), listOwnedDominoOptions: items => items
}));
vi.mock('../config/poolRoyaleInventoryConfig.js', () => ({
  POOL_ROYALE_DEFAULT_LOADOUT: [], POOL_ROYALE_STORE_ITEMS: [{ type: 'cloth', optionId: 'red', price: 250 }]
}));
vi.mock('../config/dominoRoyalInventoryConfig.js', () => ({
  DOMINO_ROYAL_DEFAULT_LOADOUT: [], DOMINO_ROYAL_STORE_ITEMS: [], DOMINO_ROYAL_OPTION_SETS: {}
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('Device-only Revolucion gifts in Game collectibles', () => {
  let host, root;
  const render = () => act(async () => {
    root.render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Nfts /></MemoryRouter>);
  });
  const titles = () => [...host.querySelectorAll('article h3')].map(h => h.textContent);
  const search = text => act(async () => {
    const input = host.querySelector('input');
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });

  beforeEach(() => {
    localStorage.clear();
    vi.resetAllMocks();
    getTelegramId.mockReturnValue(18);
    createAccount.mockResolvedValue({ accountId: 'verified' });
    getPoolRoyalInventory.mockResolvedValue([{ type: 'cloth', optionId: 'red', label: 'Red cloth' }]);
    getDominoRoyalInventory.mockResolvedValue([]);
    host = document.createElement('div');
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    localStorage.clear();
  });

  it('updates in place without adding conversion controls, account calls or duplicate cards', async () => {
    await render();
    expect(titles()).toEqual(['Red cloth']);
    const book = readFnshGifts();
    await act(async () => {
      collectFnshGift(book, 'shield');
      collectFnshGift(book, 'shield');
      collectFnshGift(book, 'baton');
    });
    expect(titles()).toEqual(['FNSH baton', 'FNSH shield', 'Red cloth']);
    const shield = host.querySelectorAll('article')[1];
    expect(shield.textContent).toContain('Saved on this device only');
    expect(shield.textContent).not.toContain('TPG');
    expect(shield.querySelector('button, a')).toBeNull();
    expect(host.querySelector('aside').textContent).toBe('{"accountId":"verified"}');
    for (const order of ['price-asc', 'price-desc']) {
      await act(async () => {
        const sort = host.querySelector('select');
        sort.value = order;
        sort.dispatchEvent(new Event('change', { bubbles: true }));
      });
      expect(titles()).toEqual(['Red cloth', 'FNSH baton', 'FNSH shield']);
    }
    expect(host.textContent).toContain('250 TPG');
    await search('Mburoja');
    expect(titles()).toEqual(['FNSH shield']);
    await search('revolucion');
    expect(titles()).toEqual(['FNSH baton', 'FNSH shield']);
    expect(createAccount).toHaveBeenCalledTimes(1);
    expect(getPoolRoyalInventory).toHaveBeenCalledTimes(1);
    expect(getDominoRoyalInventory).toHaveBeenCalledTimes(1);
  });

  it('rereads the device on tab updates, history restore and storage clear, even if the network is down', async () => {
    createAccount.mockRejectedValueOnce(new Error('Offline'));
    collectFnshGift(readFnshGifts(), 'baton');
    await render();
    expect(host.querySelector('[role=alert]').textContent).toContain('Offline');
    expect(titles()).toEqual(['FNSH baton']);
    const key = 'tirana27.revolucion.fnsh.v1.spray';
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key, newValue: '1' })));
    expect(titles()).toEqual(['FNSH baton']);
    localStorage.setItem(key, '1');
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key })));
    expect(titles()).toEqual(['FNSH baton', 'FNSH pepper spray']);
    localStorage.removeItem(key);
    await act(async () => window.dispatchEvent(new Event('pageshow')));
    expect(titles()).toEqual(['FNSH baton']);
    localStorage.clear();
    await act(async () => window.dispatchEvent(new StorageEvent('storage', { key: null })));
    expect(titles()).toEqual([]);
    expect(host.querySelector('aside')).toBeNull();
    expect(createAccount).toHaveBeenCalledTimes(1);
  });

  it('keeps the existing sign-in gate for the collection page', async () => {
    collectFnshGift(readFnshGifts(), 'spray');
    getTelegramId.mockReturnValue(null);
    await render();
    expect(host.textContent).toBe('Sign in');
    expect(createAccount).not.toHaveBeenCalled();
  });
});
