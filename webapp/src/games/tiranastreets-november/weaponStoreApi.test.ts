import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../../utils/api.js', () => ({ get: vi.fn(), post: vi.fn() }));
import { get, post } from '../../utils/api.js';
import {
  loadPlatformTpgBalance,
  PlatformBalanceChanged,
  PlatformBalanceAccountMismatch,
  loadWeaponStoreAccount,
  purchaseWeapon
} from './weaponStoreApi';
describe('Tirana Streets shared wallet visibility', () => {
  let account: string | null;
  beforeEach(() => {
    account = 'test-account';
    vi.resetAllMocks();
    vi.stubGlobal('window', {
      dispatchEvent: vi.fn(),
      localStorage: {
        getItem: (k: string) => (k === 'accountId' ? account : null)
      }
    });
  });
  it('shows the same balance as Wallet including zero without creating a second balance', async () => {
    vi.mocked(get)
      .mockResolvedValueOnce({ balance: 4200.5 })
      .mockResolvedValueOnce({ balance: 0 });
    await expect(loadPlatformTpgBalance()).resolves.toBe(4200.5);
    await expect(loadPlatformTpgBalance()).resolves.toBe(0);
    expect(get).toHaveBeenCalledWith('/api/store/tirana-streets/balance');
  });
  it('does not fabricate balance on missing account or API failure', async () => {
    account = null;
    vi.mocked(get).mockResolvedValueOnce({
      error: 'reauthentication_required'
    });
    await expect(loadPlatformTpgBalance()).rejects.toThrow('Sign in');
    expect(get).toHaveBeenCalledWith('/api/store/tirana-streets/balance');
    account = 'test-account';
    vi.mocked(get).mockResolvedValue({ error: 'forbidden', balance: 5 });
    await expect(loadPlatformTpgBalance()).rejects.toThrow('unavailable');
  });
  it('distinguishes the wrong signed-in account from an authoritative zero', async () => {
    vi.mocked(get).mockResolvedValue({ error: 'account_mismatch', balance: 0 });
    await expect(loadPlatformTpgBalance()).rejects.toBeInstanceOf(
      PlatformBalanceAccountMismatch
    );
  });
  it('does not show an old balance after account change', async () => {
    vi.mocked(get).mockImplementation(async () => {
      account = 'new-account';
      return { balance: 50 };
    });
    await expect(loadPlatformTpgBalance()).rejects.toBeInstanceOf(
      PlatformBalanceChanged
    );
  });
  it('does not activate a debit or grant as a side effect of showing the wallet', async () => {
    const state = {
      accountId: 'test-account',
      balanceTPG: 0,
      ownedWeaponIds: [],
      pendingPack: null
    };
    vi.mocked(get).mockResolvedValueOnce(state);
    await expect(loadWeaponStoreAccount()).resolves.toEqual(state);
    expect(get).toHaveBeenCalledWith('/api/store/tirana-streets/inventory');
    expect(post).not.toHaveBeenCalled();
  });
  it('notifies Wallet only after a matching account and a receipt are confirmed', async () => {
    const result = {
      accountId: 'test-account',
      balanceTPG: 42,
      ownedWeaponIds: [],
      pendingPack: null,
      receiptId: 'career-' + 'a'.repeat(64)
    };
    vi.mocked(post)
      .mockResolvedValueOnce({ ...result, accountId: 'foreign' })
      .mockResolvedValueOnce({ ...result, receiptId: '' })
      .mockResolvedValueOnce({ error: 'insufficient_balance' })
      .mockResolvedValueOnce(result);
    const buy = () =>
      purchaseWeapon('sample', 'a'.repeat(32), 'test-account', 8);
    await expect(buy()).rejects.toBeInstanceOf(PlatformBalanceAccountMismatch);
    await expect(buy()).rejects.toThrow('Missing receipt');
    await expect(buy()).rejects.toThrow('Not enough');
    expect(window.dispatchEvent).not.toHaveBeenCalled();
    await expect(buy()).resolves.toEqual(result);
    expect(window.dispatchEvent).toHaveBeenCalledTimes(1);
    expect(post).toHaveBeenLastCalledWith(
      '/api/store/tirana-streets/checkout',
      {
        itemId: 'sample',
        idempotencyKey: 'a'.repeat(32),
        accountId: 'test-account',
        expectedPrice: 8
      }
    );
  });
});
