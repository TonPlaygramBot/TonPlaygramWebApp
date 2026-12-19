import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ArenaSignatureStore from './ArenaSignatureStore';
import { ARENA_SIGNATURE_SKUS, ARENA_SIGNATURE_DEFAULT_ID as midnight } from '../../config/arenaSignatureCommerce';

const { getCatalog, getInventory, buy, equip, prefersLegacy, setLegacy } = vi.hoisted(() => ({
  getCatalog: vi.fn(), getInventory: vi.fn(), buy: vi.fn(), equip: vi.fn(), prefersLegacy: vi.fn(), setLegacy: vi.fn()
}));
vi.mock('../../utils/arenaSignatureStore.js', () => ({
  getArenaSignatureCatalog: getCatalog,
  getArenaSignatureInventory: getInventory,
  placeArenaSignatureOrder: buy,
  equipArenaSignatureSet: equip,
  prefersLegacyArenaFurniture: prefersLegacy,
  setLegacyArenaFurniturePreference: setLegacy
}));

const accountId = 'signed-test-account';
const seat = 'arena-signature-cognac';
const defaults = { accountId, ownedSetIds: [midnight], selectedSetId: midnight, selectionMode: 'legacy', balanceTPG: 350 };
const offers = ARENA_SIGNATURE_SKUS.map(item => ({ ...item, priceTPG: item.id === midnight ? 0 : 175 }));
let root;
let app;
let refresh;

beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.resetAllMocks();
  app = document.createElement('div');
  document.body.append(app); root = createRoot(app);
  refresh = vi.fn();
  getInventory.mockResolvedValue(defaults);
});
afterEach(() => { act(() => root.unmount()); app.remove(); });

async function render(id = accountId) {
  await act(async () => root.render(<ArenaSignatureStore key={id} accountId={id} onWalletChanged={refresh}/>));
}
function button(label) {
  return [...app.querySelectorAll('button')].find(el => (el.getAttribute('aria-label') ?? el.textContent) === label);
}
async function click(label) { await act(async () => button(label).click()); }

describe('Arena Signature Store', () => {
  it('omits Store panel when backend catalog is disabled', async () => {
    getCatalog.mockResolvedValue([]);
    await render();
    expect(app.textContent).toBe('');
    expect(getInventory).toHaveBeenCalledWith(accountId);
  });
  it('requires a signed-in inventory and explicit review before buying, then offers Equip', async () => {
    getCatalog.mockResolvedValue(offers);
    await render('guest');
    expect(button('Review Cognac').disabled).toBe(true);
    await render();
    const images = [...app.querySelectorAll('img')];
    expect(images).toHaveLength(10);
    expect(images.map(el => el.getAttribute('src'))).toEqual(offers.map(item => '/assets/arena-signature/' + item.id + '.webp'));
    expect(images[1].alt).toBe('Cognac table and chair set');
    await click('Review Cognac');
    expect(buy).not.toHaveBeenCalled();
    buy.mockResolvedValue({ ...defaults, ownedSetIds: [midnight, seat], balanceTPG: 175 });
    await click('Buy for 175 TPG');
    expect(buy).toHaveBeenCalledWith(accountId, expect.objectContaining({id: seat, priceTPG: 175}), expect.any(String));
    expect(refresh).toHaveBeenCalledOnce();
    expect(app.textContent).toContain('Purchased');
    equip.mockResolvedValue({ ...defaults, ownedSetIds: [midnight, seat], selectedSetId: seat, selectionMode: 'signature', balanceTPG: 175 });
    await click('Equip Cognac');
    expect(equip).toHaveBeenCalledWith(accountId, seat);
    expect(app.textContent).toContain('Equipped for supported games.');
    setLegacy.mockReturnValue(true);
    await click('Use my existing arena styles');
    expect(setLegacy).toHaveBeenCalledWith(accountId, true);
    expect(app.textContent).toContain('Existing arena styles active');
    expect(button('Equip Cognac').disabled).toBe(false);
  });
  it('uses the same purchase key for the same offer after an uncertain response', async () => {
    getCatalog.mockResolvedValue(offers);
    buy.mockRejectedValue(new Error('payment_unconfirmed'));
    await render();
    await click('Review Cognac');
    await click('Buy for 175 TPG');
    expect(app.textContent).toContain('Unable to confirm');
    await click('Review Cognac');
    await click('Buy for 175 TPG');
    expect(buy.mock.calls[1][2]).toBe(buy.mock.calls[0][2]);
  });
});
