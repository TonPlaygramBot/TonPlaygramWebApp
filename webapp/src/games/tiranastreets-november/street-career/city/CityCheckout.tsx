import { useRef, useState } from 'react';
import { CITY_PRODUCTS } from '../../cityProducts.mjs';
import { purchaseCareerProduct } from '../../weaponStoreApi';
import type { StreetCareerRuntime } from '../StreetCareerRuntime';

type Props = {game:StreetCareerRuntime; district:string; label:string; level:number; blocked?:boolean};

// These are permanent, non-repeatable grants. Reopening a dialog, retrying
// after a dropped response, or using another device reuses the same intent.
// The server scopes each key to the authenticated owner.
export function CityCheckout({game,district,label,level,blocked}:Props) {
  const [intent,setIntent] = useState('');
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const lock=useRef(false);
  const wallet = game.wallet;
  const offer = CITY_PRODUCTS.get('city-'+district+'-'+level);
  if (!offer) return null;
  if (!wallet) return <p role="status">Sign in and connect to your TPG wallet to buy.</p>;
  const price = offer.priceTPG;
  const disabled = blocked || busy || wallet.balanceTPG < price;
  const order = wallet.accountId+'|'+offer.id;
  const buy = async () => {
    if (disabled || lock.current || intent!==order || !game.canVisit ||
        game.wallet?.accountId!==wallet.accountId || !game.paused) return;
    lock.current=true;
    setBusy(true);
    setError('');
    try {
      const account=await purchaseCareerProduct(offer.id,'career-unlock-'+offer.id,wallet.accountId,price);
      game.syncWallet(account);
      setIntent('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not confirm your purchase.');
    } finally {
      lock.current=false;
      setBusy(false);
    }
  };
  return <div className="tl-checkout">
    {intent===order ? <>
      <p>Buy {label} for {price.toLocaleString()} TPG from your WebApp wallet?</p>
      <button disabled={disabled} onClick={buy}>{busy?'Verifying…':'Confirm '+price.toLocaleString()+' TPG'}</button>
      <button disabled={busy} onClick={()=>{setIntent('');setError('');}}>Cancel</button>
    </> : <button disabled={disabled} onClick={()=>setIntent(order)}>
      {level===1?'Buy':'Upgrade'} · {price.toLocaleString()} TPG
    </button>}
    {wallet.balanceTPG<price && <p>Not enough TPG.</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}
