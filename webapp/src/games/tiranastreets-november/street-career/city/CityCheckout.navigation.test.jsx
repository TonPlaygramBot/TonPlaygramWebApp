import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { purchaseCareerProduct } from '../../weaponStoreApi';
import { CityCheckout } from './CityCheckout';

vi.mock('../../weaponStoreApi', () => ({ purchaseCareerProduct: vi.fn() }));

const order = ['city-blloku-1', 'career-unlock-city-blloku-1', 'fixture-a', 240];
const receipt = {
  accountId: 'fixture-a', balanceTPG: 0, cityBusinesses: { blloku: 1 },
  ownedWeaponIds: [], pendingPack: null
};
let root, host, game;

beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  purchaseCareerProduct.mockReset();
  host = document.createElement('div');
  document.body.append(host);
  root = createRoot(host);
  game = {
    paused: true, canVisit: true, syncWallet: vi.fn(),
    wallet: { accountId: 'fixture-a', balanceTPG: 240 }
  };
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function render(props = {}) {
  act(() => root.render(
    <CityCheckout game={game} district="blloku" label="Blloku café" level={1} {...props} />
  ));
}
function button(label) {
  const match = [...host.querySelectorAll('button')].find(b => b.textContent === label);
  expect(match, label).toBeDefined();
  return match;
}
const click = label => act(async () => button(label).click());

it('shows the selected offer and wallet cost before submitting, and allows cancellation', async () => {
  render();
  await click('Buy · 240 TPG');
  expect(host.textContent).toContain('Buy Blloku café for 240 TPG from your WebApp wallet?');
  await click('Cancel');
  expect(purchaseCareerProduct).not.toHaveBeenCalled();
  await click('Buy · 240 TPG');
  expect(purchaseCareerProduct).not.toHaveBeenCalled();
  purchaseCareerProduct.mockResolvedValueOnce(receipt);
  await click('Confirm 240 TPG');
  expect(purchaseCareerProduct).toHaveBeenCalledExactlyOnceWith(...order);
  expect(game.syncWallet).toHaveBeenCalledExactlyOnceWith(receipt);
  expect(host.textContent).not.toContain('Confirm');
});

it('offers no purchase when signed out and blocks an insufficient balance or blocked visit', async () => {
  game.wallet = undefined;
  render();
  expect(host.querySelector('[role=status]').textContent).toContain('Sign in');
  expect(host.querySelector('button')).toBeNull();
  game.wallet = { accountId: 'fixture-a', balanceTPG: 239 };
  render();
  expect(host.textContent).toContain('Not enough TPG');
  expect(button('Buy · 240 TPG').disabled).toBe(true);
  game.wallet.balanceTPG = 240;
  render({ blocked: true });
  expect(button('Buy · 240 TPG').disabled).toBe(true);
  render();
  await click('Buy · 240 TPG');
  game.wallet.balanceTPG = 0;
  render();
  expect(button('Confirm 240 TPG').disabled).toBe(true);
  await click('Confirm 240 TPG');
  expect(purchaseCareerProduct).not.toHaveBeenCalled();
});

it('locks two synchronous confirmations and keeps both actions disabled pending verification', async () => {
  let finish;
  purchaseCareerProduct.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  render();
  await click('Buy · 240 TPG');
  const confirm = button('Confirm 240 TPG');
  act(() => {
    confirm.click();
    confirm.click();
  });
  expect(button('Verifying…').disabled).toBe(true);
  expect(button('Cancel').disabled).toBe(true);
  expect(purchaseCareerProduct).toHaveBeenCalledExactlyOnceWith(...order);
  expect(game.syncWallet).not.toHaveBeenCalled();
  await act(async () => finish(receipt));
  expect(game.syncWallet).toHaveBeenCalledExactlyOnceWith(receipt);
});

it('retries a failed upgrade using the same purchase key and syncs only a successful receipt', async () => {
  game.wallet.balanceTPG = 420;
  const upgrade = { ...receipt, cityBusinesses: { blloku: 2 } };
  purchaseCareerProduct.mockRejectedValueOnce(new Error('Connection lost')).mockResolvedValueOnce(upgrade);
  render({ level: 2 });
  await click('Upgrade · 420 TPG');
  await click('Confirm 420 TPG');
  expect(host.querySelector('[role=alert]').textContent).toBe('Connection lost');
  expect(game.syncWallet).not.toHaveBeenCalled();
  await click('Confirm 420 TPG');
  const args = ['city-blloku-2', 'career-unlock-city-blloku-2', 'fixture-a', 420];
  expect(purchaseCareerProduct.mock.calls).toEqual([args, args]);
  expect(game.syncWallet).toHaveBeenCalledExactlyOnceWith(upgrade);
  expect(host.querySelector('[role=alert]')).toBeNull();
});

it('rejects a stale confirmation and requires a fresh purchase intent for a changed account', async () => {
  render();
  await click('Buy · 240 TPG');
  game.wallet = { accountId: 'fixture-b', balanceTPG: 240 };
  // An account event can precede the next React render.
  await click('Confirm 240 TPG');
  expect(purchaseCareerProduct).not.toHaveBeenCalled();
  render();
  expect(host.textContent).not.toContain('Confirm');
  await click('Buy · 240 TPG');
  expect(purchaseCareerProduct).not.toHaveBeenCalled();
  const other = { ...receipt, accountId: 'fixture-b' };
  purchaseCareerProduct.mockResolvedValueOnce(other);
  await click('Confirm 240 TPG');
  expect(purchaseCareerProduct).toHaveBeenCalledExactlyOnceWith(order[0], order[1], 'fixture-b', 240);
  expect(game.syncWallet).toHaveBeenCalledExactlyOnceWith(other);
});

it('keeps the new wallet untouched when the store rejects a pending request after an account switch', async () => {
  let reject;
  purchaseCareerProduct.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }));
  render();
  await click('Buy · 240 TPG');
  await click('Confirm 240 TPG');
  game.wallet = { accountId: 'fixture-b', balanceTPG: 300 };
  render();
  expect(button('Buy · 240 TPG').disabled).toBe(true);
  await act(async () => reject(new Error('Account changed. Reopen the store.')));
  expect(game.syncWallet).not.toHaveBeenCalled();
  expect(purchaseCareerProduct).toHaveBeenCalledExactlyOnceWith(...order);
  expect(button('Buy · 240 TPG').disabled).toBe(false);
  expect(host.textContent).not.toContain('Confirm');
});
