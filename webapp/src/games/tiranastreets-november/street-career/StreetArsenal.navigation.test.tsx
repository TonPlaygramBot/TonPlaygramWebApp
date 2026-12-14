// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StreetArsenal } from './StreetArsenal';
import { CAREER_PRODUCTS } from '../careerProducts.mjs';
import * as store from '../weaponStoreApi';
let root: Root;
const buttons = (re: RegExp) =>
  Array.from(document.querySelectorAll('button')).filter((b) =>
    re.test(b.textContent || '')
  );
const click = async (b: HTMLButtonElement) => {
  await act(async () => b.click());
};
vi.mock('../shared/cityPopulation.mjs', () => ({
  nearestShop: () => ({ name: 'Test', x: 0, z: 0 })
}));
vi.mock('../shared/cityLife.mjs', () => ({ wantedStars: () => 0 }));
vi.mock('../weaponStoreApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../weaponStoreApi')>()),
  loadWeaponStoreAccount: vi.fn(),
  purchaseWeapon: vi.fn(),
  confirmCareerPack: vi.fn()
}));
const offers = Array.from(CAREER_PRODUCTS.values());
const first = offers.find((i) => !i.rounds)!;
const pack = offers.find((i) => i.rounds)!;
const wallet = {
  accountId: 'signed',
  ownedWeaponIds: [],
  balanceTPG: 1000000,
  pendingPack: null
};
const paid = {
  ...wallet,
  pendingPack: {
    weaponId: pack.weaponId,
    rounds: pack.rounds,
    receiptId: 'career-' + '4'.repeat(64)
  }
};
const mount = async (x = 0) => {
  const props = {
    onAction: vi.fn(),
    onOwned: vi.fn(),
    onPack: vi.fn().mockReturnValue(true),
    canSave: true
  };
  const player = {
    x,
    z: 0,
    cash: 12000,
    inventory: { [pack.weaponId]: { reserve: 0 } },
    weapon: pack.weaponId,
    health: 100
  };
  root = createRoot(document.body.appendChild(document.createElement('main')));
  await act(async () =>
    root.render(
      <StreetArsenal
        owner="signed"
        {...props}
        player={player as any}
        state={{} as any}
      />
    )
  );
  return props;
};
beforeEach(() => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.resetAllMocks();
  vi.mocked(store.loadWeaponStoreAccount).mockResolvedValue(wallet);
});
afterEach(() => {
  act(() => root.unmount());
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});
it('supports a separate local payment and requires confirmation for TPG, reusing a key after timeout', async () => {
  const { onOwned, onAction } = await mount();
  const unlock = buttons(/^Unlock ·/)[0];
  await click(buttons(/^1 MAG ·/)[0]);
  expect(onAction).toHaveBeenCalledWith('buy:ammo:mag:' + pack.weaponId);
  await click(unlock);
  expect(store.purchaseWeapon).not.toHaveBeenCalled();
  const button = buttons(/^Confirm /)[0];
  const offered = offers.find(
    (o) =>
      !o.rounds &&
      button.textContent === 'Confirm ' + o.priceTPG.toLocaleString() + ' TPG'
  );
  expect(offered).toBeTruthy();
  vi.mocked(store.purchaseWeapon)
    .mockRejectedValueOnce(new Error('Timeout'))
    .mockResolvedValueOnce({ ...wallet, ownedWeaponIds: [first.weaponId] });
  await click(button);
  expect(document.body.textContent).toContain('Timeout');
  await click(buttons(/^Confirm /)[0]);
  expect(onOwned).toHaveBeenLastCalledWith([first.weaponId], 'signed');
  const calls = vi.mocked(store.purchaseWeapon).mock.calls;
  expect(calls[0]).toEqual(calls[1]);
  expect(calls[0][2]).toBe(wallet.accountId);
  expect(calls[0][3]).toBe(offered!.priceTPG);
});
it('gates both TPG actions away from a Career shop', async () => {
  await mount(50);
  expect(document.body.textContent).toContain(
    wallet.balanceTPG.toLocaleString() + ' TPG'
  );
  for (const b of buttons(/^(Unlock ·|Refill \+)/))
    expect((b as HTMLButtonElement).disabled).toBe(true);
});
it('holds a paid refill until local save succeeds and does not charge again', async () => {
  const { onPack } = await mount();
  onPack.mockReturnValueOnce(false);
  vi.mocked(store.purchaseWeapon).mockResolvedValue(paid);
  await click(buttons(/^Refill \+/)[0]);
  await click(buttons(/^Confirm /)[0]);
  const collect = buttons(/^Collect paid/)[0];
  expect(store.confirmCareerPack).not.toHaveBeenCalled();
  vi.mocked(store.loadWeaponStoreAccount).mockResolvedValueOnce(paid);
  await click(collect);
  expect(document.body.textContent).toContain('Refill saved to Career.');
  expect(store.confirmCareerPack).toHaveBeenCalledWith(
    'signed',
    paid.pendingPack.receiptId
  );
  expect(store.purchaseWeapon).toHaveBeenCalledTimes(1);
});

it('checks account inventory again before delivering a cached receipt', async () => {
  vi.mocked(store.loadWeaponStoreAccount).mockResolvedValueOnce(paid);
  const { onPack } = await mount();
  await click(buttons(/^Collect paid/)[0]);
  expect(onPack).not.toHaveBeenCalled();
  expect(store.confirmCareerPack).not.toHaveBeenCalled();
  expect(document.body.textContent).toContain('Delivery status changed');
});
