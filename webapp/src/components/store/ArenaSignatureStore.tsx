import { useEffect, useRef, useState } from 'react';
import { getArenaSignatureCatalog, getArenaSignatureInventory, placeArenaSignatureOrder, equipArenaSignatureSet } from '../../utils/arenaSignatureStore.js';

type Offer = { id: string; label: string; priceTPG: number };
type Inventory = { accountId: string; ownedSetIds: string[]; selectedSetId: string; balanceTPG: number };
const fmt = (value: number) => new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 }).format(value);
const messages: Record<string, string> = {
  account_mismatch: 'Your account changed. Reopen this collection to continue.',
  already_owned: 'This set is already in your collection.',
  insufficient_balance: 'Your TPG balance is too low for this set.',
  price_changed: 'The price changed. Review the updated price before buying.',
  store_unavailable: 'Purchases are temporarily unavailable.',
  not_owned: 'Only sets you own can be equipped.'
};

export default function ArenaSignatureStore({ accountId, onWalletChanged }: {
  accountId: string; onWalletChanged: () => void;
}) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [inventory, setInventory] = useState<Inventory|null>(null);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState<Offer|null>(null);
  const inFlight = useRef(false), mounted = useRef(false);
  const keys = useRef(new Map<string, string>());
  const linked = Boolean(accountId && accountId !== 'guest');

  useEffect(() => {
    mounted.current = true;
    let current = true;
    void getArenaSignatureCatalog().then(async items => {
      if (!current) return;
      setOffers(items);
      if (!items.length || !linked) return;
      try {
        const data = await getArenaSignatureInventory(accountId);
        if (current) setInventory(data);
      } catch {
        if (current) setStatus('Collection unavailable. Reopen the Store to retry.');
      }
    });
    return () => { current = false; mounted.current = false; };
  }, [accountId, linked]);

  async function run(item: Offer, operation: 'buy' | 'equip') {
    if (inFlight.current || !inventory || inventory.accountId !== accountId) return;
    inFlight.current = true; setBusy(true); setStatus('');
    try {
      let next: Inventory;
      if (operation === 'buy') {
        let key = keys.current.get(item.id);
        if (!key) { key = crypto.randomUUID(); keys.current.set(item.id, key); }
        next = await placeArenaSignatureOrder(accountId, item, key);
      } else {
        next = await equipArenaSignatureSet(accountId, item.id);
      }
      if (!mounted.current) return;
      setInventory(next);
      setStatus(operation === 'buy' ? 'Purchased. Use “Equip” to apply this set.' : 'Equipped for supported games.');
      if (operation === 'buy') onWalletChanged();
    } catch (error) {
      if (!mounted.current) return;
      const code = error instanceof Error ? error.message : '';
      setStatus(messages[code] || (operation === 'buy'
        ? 'Unable to confirm the purchase. Check your collection before retrying.'
        : 'Unable to equip this set. Check your connection and try again.'));
      const fresh = await getArenaSignatureInventory(accountId).catch(() => null);
      if (!mounted.current) return;
      if (fresh) { setInventory(fresh); if (operation === 'buy') onWalletChanged(); }
      if (code === 'price_changed') {
        const items = await getArenaSignatureCatalog();
        if (mounted.current) setOffers(items);
      }
    } finally {
      inFlight.current = false;
      if (mounted.current) { setReview(null); setBusy(false); }
    }
  }

  if (!offers.length) return null;
  return <details className="sf-arena-signature">
    <summary><span>Arena Signature · 10 sets</span><small>Tables and chairs</small></summary>
    <p>Matches in supported games use your equipped set. Furniture is cosmetic and does not affect the rules.</p>
    {!linked && <p>Link a TonPlayGram account to buy or equip a set.</p>}
    {inventory && <p>Wallet: <strong>{fmt(inventory.balanceTPG)} TPG</strong></p>}
    <p role="status">{status}</p>
    <ul className="sf-arena-signature-grid">
      {offers.map(item => {
        const equipped = inventory?.selectedSetId === item.id;
        const owned = inventory?.ownedSetIds.includes(item.id);
        return <li key={item.id}>
          <h3>{item.label}</h3>
          <small>{equipped ? 'Equipped' : owned ? 'Owned' : item.priceTPG === 0 ? 'Included' : fmt(item.priceTPG) + ' TPG'}</small>
          {!equipped && <button type="button" className="sf-secondary" disabled={busy || Boolean(review) || !inventory}
            aria-label={(owned ? 'Equip ' : 'Review ') + item.label}
            onClick={() => owned ? void run(item, 'equip') : setReview(item)}>{owned ? 'Equip' : 'Review'}</button>}
          {review?.id === item.id && <div className="sf-arena-signature-review" aria-label={'Confirm purchase of ' + item.label}>
            <button type="button" className="sf-primary" disabled={busy} onClick={() => void run(item, 'buy')}>
              Buy for {fmt(item.priceTPG)} TPG
            </button>
            <button type="button" className="sf-secondary" disabled={busy} onClick={() => setReview(null)}>Cancel</button>
          </div>}
        </li>;
      })}
    </ul>
  </details>;
}
