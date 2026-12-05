import {get,post} from '../../utils/api.js';
import {createTiranaVirtualCheckout} from './weaponStoreCheckout.mjs';

export class PlatformBalanceChanged extends Error {}
export class PlatformBalanceAccountMismatch extends Error {}
const accountSession = () => [
  window.localStorage.getItem('accountId'),
  window.localStorage.getItem('googleId'),
  (window as Window & {Telegram?:{WebApp?:{initDataUnsafe?:{user?:{id?:number}}}}}).Telegram?.WebApp?.initDataUnsafe?.user?.id
].join('|');

/** Display only, using the signed Telegram/Google session on the server. */
export async function loadPlatformTpgBalance(): Promise<number> {
  const session = accountSession();
  const response = await get('/api/store/tirana-streets/balance');
  if (session !== accountSession()) throw new PlatformBalanceChanged();
  if (response?.error === 'account_mismatch') throw new PlatformBalanceAccountMismatch();
  const balance = response?.balance;
  if (response?.error || typeof balance !== 'number' || !Number.isFinite(balance) || balance < 0) {
    throw new Error('TonPlayGram balance is unavailable. Sign in again or open Wallet.');
  }
  return balance;
}

export type WeaponStoreAccount = {
  session:string; accountId:string; balanceTPG:number|null;
  items:{sku:string;entitlementId:string;priceTPG:number}[];ownedWeaponIds:string[];
};
export function readWeaponStoreSession(){const value=accountSession();return value==='||'?'':value;}
export const sandboxCheckoutEnabled = import.meta.env.VITE_TIRANA_TPG_SANDBOX_CHECKOUT === 'true';

function checkout(){
  if (!sandboxCheckoutEnabled) throw new Error('TPG purchases are unavailable.');
  return createTiranaVirtualCheckout({
    get,post,sessionId:readWeaponStoreSession,
    storage:window.localStorage,uuid:()=>window.crypto.randomUUID()
  });
}
export async function loadWeaponStoreAccount(): Promise<WeaponStoreAccount> { return checkout().quote(); }
export async function purchaseWeapon(account:WeaponStoreAccount|string,itemId?:string): Promise<WeaponStoreAccount> {
  if(typeof account==='string'||!itemId)throw new Error('TPG purchases are unavailable without a signed quote.');
  return checkout().buy(account,itemId);
}
