import { get, post } from '../../utils/api.js';

export class PlatformBalanceChanged extends Error {}
export class PlatformBalanceAccountMismatch extends Error {}
const accountSession = () =>
  [
    window.localStorage.getItem('accountId'),
    window.localStorage.getItem('googleId'),
    (
      window as Window & {
        Telegram?: { WebApp?: { initDataUnsafe?: { user?: { id?: number } } } };
      }
    ).Telegram?.WebApp?.initDataUnsafe?.user?.id
  ].join('|');

/** Display only, using the signed Telegram/Google session on the server. */
export async function loadPlatformTpgBalance(): Promise<number> {
  const session = accountSession();
  const response = await get('/api/store/tirana-streets/balance');
  if (session !== accountSession()) throw new PlatformBalanceChanged();
  if (response?.error === 'account_mismatch')
    throw new PlatformBalanceAccountMismatch();
  const balance = response?.balance;
  if (
    response?.error ||
    typeof balance !== 'number' ||
    !Number.isFinite(balance) ||
    balance < 0
  ) {
    throw new Error(
      'TonPlayGram balance is unavailable. Sign in again or open Wallet.'
    );
  }
  return balance;
}

export type PackReceipt = {
  receiptId: string;
  weaponId: string;
  rounds: number;
};
export type WeaponStoreAccount = {
  accountId: string;
  balanceTPG: number;
  ownedWeaponIds: string[];
  cityBusinesses?: Record<string, number>;
  pendingPack: PackReceipt | null;
};
const store = '/api/store/tirana-streets';
const errors: Record<string, string> = {
  price_changed: 'Price changed. Refresh the store before buying.',
  wallet_changed: 'Wallet changed. Refresh before buying.',
  level_required: 'Get the previous level first.',
  already_owned: 'Already in your account. Refresh to restore it.',
  insufficient_balance: 'Not enough TPG in this wallet.',
  pack_pending: 'Collect the previous refill before buying another one.',
  reauthentication_required:
    'Sign in with Telegram or Google to use your TPG wallet.',
  key_conflict: 'Order does not match the saved receipt. Refresh the store.'
};
function check(response: any, session: string) {
  if (session !== accountSession())
    throw new PlatformBalanceChanged('Account changed. Reopen the store.');
  if (response?.error === 'account_mismatch')
    throw new PlatformBalanceAccountMismatch(
      'Selected account does not match the signed account.'
    );
  if (!response || response.error)
    throw new Error(
      errors[response?.error] ||
        'Could not confirm the wallet. Refresh to check delivery before retrying.'
    );
}
function parseAccount(r: any, session: string): WeaponStoreAccount {
  check(r, session);
  const p = r.pendingPack;
  if (
    typeof r.accountId !== 'string' ||
    !r.accountId ||
    !Number.isFinite(r.balanceTPG) ||
    r.balanceTPG < 0 ||
    !Array.isArray(r.ownedWeaponIds) ||
    r.ownedWeaponIds.some((v: unknown) => typeof v !== 'string') ||
    (p !== null &&
      (!p ||
        typeof p.receiptId !== 'string' ||
        !/^career-[a-f0-9]{64}$/.test(p.receiptId) ||
        typeof p.weaponId !== 'string' ||
        !Number.isSafeInteger(p.rounds) ||
        p.rounds <= 0))
  )
    throw new Error('Invalid wallet response.');
  const selected = window.localStorage.getItem('accountId');
  if (selected && selected !== r.accountId)
    throw new PlatformBalanceAccountMismatch('Account changed. Reopen Career.');
  return r;
}
export async function loadWeaponStoreAccount(): Promise<WeaponStoreAccount> {
  const session = accountSession();
  return parseAccount(await get(store + '/inventory'), session);
}
export async function purchaseCareerProduct(
  itemId: string,
  idempotencyKey: string,
  accountId: string,
  expectedPrice: number
) {
  const session = accountSession();
  const result = await post(store + '/checkout', {
    itemId,
    idempotencyKey,
    accountId,
    expectedPrice
  });
  const account = parseAccount(result, session);
  if (account.accountId !== accountId)
    throw new PlatformBalanceAccountMismatch('Wallet changed.');
  if (!/^career-[a-f0-9]{64}$/.test(result.receiptId))
    throw new Error('Missing receipt. Refresh to verify.');
  if (
    itemId.startsWith('pack-') &&
    account.pendingPack &&
    account.pendingPack.receiptId !== result.receiptId
  )
    throw new Error(
      'This order is complete. Refresh to check the next refill.'
    );
  if (itemId.startsWith('city-')) {
    const district = itemId.slice(5, -2);
    const level = account.cityBusinesses?.[district] ?? 0;
    if (!Number.isSafeInteger(level) || level < Number(itemId.slice(-1)) || level > 3)
      throw new Error('Missing upgrade. Refresh to verify.');
  }
  window.dispatchEvent(new Event('tpgBalanceUpdated'));
  return account;
}
export const purchaseWeapon = purchaseCareerProduct;
export async function confirmCareerPack(accountId: string, receiptId: string) {
  const session = accountSession();
  const response = await post(store + '/received', { accountId, receiptId });
  check(response, session);
  if (response.received !== true)
    throw new Error('Refresh to confirm the saved refill.');
}
