import { armorCapacity } from '../shared/equipment.mjs';
import { ammunitionQuote, reserveCapacity } from '../shared/ammunition.mjs';
import { useCallback, useEffect, useRef, useState } from 'react';
import { nearestShop } from '../shared/cityPopulation.mjs';
import { WEAPONS, WEAPON_BY_ID } from '../shared/weapons.mjs';
import { wantedStars } from '../shared/cityLife.mjs';
import { WEAPON_STORE_CATALOG } from '../weaponStoreCatalog.mjs';
import {
  loadWeaponStoreAccount,
  purchaseWeapon,
  confirmCareerPack,
  PlatformBalanceChanged,
  PlatformBalanceAccountMismatch,
  type PackReceipt,
  type WeaponStoreAccount
} from '../weaponStoreApi';
import { CAREER_PRODUCTS, type CareerProduct } from '../careerProducts.mjs';
import type { State, Player } from '../shared/engine.mjs';
import { UPLOADED_WEAPONS } from '../shared/uploadedWeapons.mjs';

type Order = { offer: CareerProduct; key: string; accountId: string };
type Props = {
  player: Player;
  state: State;
  onAction: (a: string) => boolean | undefined;
  owner?: string;
  onOwned: (ids: string[], accountId: string) => void;
  onPack: (pack: PackReceipt, accountId: string) => boolean;
  canSave: boolean;
};

export function StreetArsenal({
  player: p,
  state,
  onAction,
  onOwned,
  onPack,
  canSave,
  owner
}: Props) {
  const [filter, setFilter] = useState('all'),
    [actionMessage, setActionMessage] = useState('');
  const [wallet, setWallet] = useState<WeaponStoreAccount | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const generation = useRef(0),
    submitting = useRef(false);
  const actions = useRef({ onOwned, onPack });
  actions.current = { onOwned, onPack };
  const refreshPlatform = useCallback(async () => {
    const seq = ++generation.current;
    setOrder(null);
    setWallet(null);
    setMessage('Loading TPG wallet…');
    try {
      const account = await loadWeaponStoreAccount();
      if (seq !== generation.current) return;
      if (!owner || owner !== account.accountId)
        throw new PlatformBalanceChanged(
          'Sign in and reopen Career to use your wallet.'
        );
      setWallet(account);
      setMessage('');
      actions.current.onOwned(account.ownedWeaponIds, account.accountId);
    } catch (e) {
      if (seq === generation.current)
        setMessage(
          e instanceof Error ? e.message : 'Wallet unavailable. Try again.'
        );
    }
  }, [owner]);
  useEffect(() => {
    void refreshPlatform();
    const refresh = () => {
      void refreshPlatform();
    };
    const storage = (event: StorageEvent) => {
      if (
        !event.key ||
        ['accountId', 'googleId', 'googleProfile', 'telegramId'].includes(
          event.key
        )
      )
        refresh();
    };
    window.addEventListener('accountUpdated', refresh);
    window.addEventListener('googleProfileUpdated', refresh);
    window.addEventListener('storage', storage);
    return () => {
      generation.current++;
      window.removeEventListener('accountUpdated', refresh);
      window.removeEventListener('googleProfileUpdated', refresh);
      window.removeEventListener('storage', storage);
    };
  }, [refreshPlatform]);
  const shop = nearestShop(state, p),
    near = !!shop && !p.carId && Math.hypot(p.x - shop.x, p.z - shop.z) <= 9;
  const canBuy =
    near &&
    !p.aircraftId &&
    !p.arrest &&
    p.health > 0 &&
    !p.finished &&
    !p.failed &&
    wantedStars(p.wanted) === 0;
  const armorMax = armorCapacity(p),
    armorPrice = armorMax > 100 ? 270 : 180;
  const equipped = WEAPON_BY_ID.get(p.weapon),
    quick = ammunitionQuote(equipped, p.inventory[p.weapon], 'max');
  const cashAvailable = Number.isFinite(p.cash) ? p.cash : 0;
  function restock(action: string) {
    if (onAction(action) === true) setActionMessage('');
    else
      setActionMessage(
        'Ammunition was not purchased. Stand near the shop entrance on foot and try again once the current action finishes.'
      );
  }
  const ammoShopMessage = !near
    ? 'Walk to a shop entrance on foot to buy ammunition.'
    : wantedStars(p.wanted) > 0
      ? 'Lose your wanted stars before shopping.'
      : !canBuy
        ? 'Ammunition purchases are unavailable in the current state.'
        : !equipped ||
            !p.inventory[p.weapon] ||
            equipped.category === 'melee' ||
            equipped.category === 'equipment'
          ? 'Equip an owned weapon that uses ammunition, or find it in the list below.'
          : !quick.rounds
            ? 'The equipped weapon’s reserve is full.'
            : cashAvailable < quick.price
              ? 'Choose a smaller pack or use the TPG refill option below.'
              : '';
  const catalog = new Map(WEAPON_STORE_CATALOG.map((w) => [w.weaponId, w]));
  function fits(offer: CareerProduct) {
    const own = p.inventory[offer.weaponId];
    return offer.rounds
      ? canSave &&
          !!own &&
          own.reserve + offer.rounds <=
            reserveCapacity(WEAPON_BY_ID.get(offer.weaponId))
      : !own && !wallet?.ownedWeaponIds.includes(offer.weaponId);
  }
  const allowed = (offer: CareerProduct) =>
    canBuy &&
    !!wallet &&
    wallet.accountId === owner &&
    wallet.balanceTPG >= offer.priceTPG &&
    fits(offer) &&
    (!offer.rounds || !wallet.pendingPack);
  async function checkout(purchase: Order | null) {
    if (!wallet || wallet.accountId !== owner || submitting.current || !canBuy)
      return;
    if (
      purchase &&
      (!allowed(purchase.offer) || wallet.accountId !== purchase.accountId)
    )
      return;
    submitting.current = true;
    setBusy(true);
    setMessage('');
    const seq = ++generation.current;
    try {
      const account = purchase
        ? await purchaseWeapon(
            purchase.offer.id,
            purchase.key,
            purchase.accountId,
            purchase.offer.priceTPG
          )
        : await loadWeaponStoreAccount();
      if (account.accountId !== owner)
        throw new PlatformBalanceChanged(
          'Reopen Career for the selected account.'
        );
      if (seq !== generation.current) return;
      setOrder(null);
      setWallet(account);
      if (
        !purchase &&
        account.pendingPack?.receiptId !== wallet.pendingPack?.receiptId
      ) {
        setMessage('Delivery status changed. Review the current wallet.');
        return;
      }
      actions.current.onOwned(account.ownedWeaponIds, account.accountId);
      if (account.pendingPack && (!purchase || purchase.offer.rounds)) {
        const pack = account.pendingPack;
        if (!actions.current.onPack(pack, account.accountId)) {
          setMessage(
            'Paid refill saved in your wallet. Make room in the reserve and collect again at the shop.'
          );
          return;
        }
        await confirmCareerPack(account.accountId, pack.receiptId);
        if (seq !== generation.current) return;
        setWallet({ ...account, pendingPack: null });
        setMessage('Refill saved to Career.');
      } else
        setMessage(
          purchase?.offer.rounds
            ? 'Receipt already processed.'
            : 'Unlocked in Career.'
        );
    } catch (error) {
      if (seq !== generation.current) return;
      setMessage(
        error instanceof Error
          ? error.message
          : 'Refresh your wallet to check the order.'
      );
      // Keep the same order key on an ambiguous retry. A refresh only reads
      // the durable server record, never automatically resubmits an order.
      if (
        error instanceof PlatformBalanceChanged ||
        error instanceof PlatformBalanceAccountMismatch
      ) {
        setWallet(null);
        setOrder(null);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function buyButton(id: string) {
    const offer = CAREER_PRODUCTS.get(id);
    if (!offer) return null;
    const label = offer.rounds ? 'Refill +' + offer.rounds : 'Unlock';
    const price = offer.priceTPG.toLocaleString() + ' TPG';
    if (order?.offer.id === id)
      return (
        <div
          className="tsc-confirm"
          role="group"
          aria-label="Confirm Career purchase"
        >
          <strong>
            {offer.label} · {label}
          </strong>
          <span>
            Wallet after purchase ·{' '}
            {((wallet?.balanceTPG ?? 0) - offer.priceTPG).toLocaleString()} TPG
          </span>
          <button
            disabled={busy || !allowed(offer)}
            onClick={() => void checkout(order)}
          >
            {busy ? 'Saving…' : 'Confirm ' + price}
          </button>
          <button disabled={busy} onClick={() => setOrder(null)}>
            Cancel
          </button>
          {message && <small>{message}</small>}
        </div>
      );
    return (
      <button
        className="tsc-tpg"
        disabled={busy || !allowed(offer)}
        onClick={() => {
          if (!wallet) return;
          setMessage('');
          const bytes = crypto.getRandomValues(new Uint8Array(16));
          setOrder({
            offer,
            key: Array.from(bytes, (v) => v.toString(16).padStart(2, '0')).join(
              ''
            ),
            accountId: wallet.accountId
          });
        }}
      >
        {label} · {price}
      </button>
    );
  }
  return (
    <section>
      <p>
        {near
          ? `${shop.name} · Shop from the open entrance`
          : 'Choose a pistol marker on the city map, then walk to its open entrance.'}
      </p>
      <div className="tsc-wallet">
        <div className="tsc-balance">
          <span>
            <strong>
              {wallet ? wallet.balanceTPG.toLocaleString() : '—'} TPG
            </strong>{' '}
            · TonPlayGram wallet
          </span>
          <button disabled={busy} onClick={() => void refreshPlatform()}>
            Refresh
          </button>
        </div>
        <p>
          Unlocks stay with your account. Refills save on this device in Free
          Roam.
        </p>
        {!canSave && (
          <p>Refills require Free Roam with local saving enabled.</p>
        )}
        <span role="status">{message}</span>
        {wallet?.pendingPack && (
          <button
            disabled={!canSave || !canBuy || busy}
            onClick={() => void checkout(null)}
          >
            Collect paid refill ·{' '}
            {WEAPON_BY_ID.get(wallet.pendingPack.weaponId)?.label} +
            {wallet.pendingPack.rounds}
          </button>
        )}
      </div>
      <p>
        <strong>
          ${Number.isFinite(p.cash) ? cashAvailable.toLocaleString() : '—'}
        </strong>{' '}
        street cash · Local purchases use $.
      </p>
      {ammoShopMessage && <p>{ammoShopMessage}</p>}
      {(actionMessage || p.shopMessage) && (
        <p role="status">{actionMessage || p.shopMessage}</p>
      )}
      {equipped &&
        p.inventory[p.weapon] &&
        !['melee', 'equipment'].includes(equipped.category) && (
          <p>
            <button
              disabled={
                busy || !canBuy || !quick.rounds || cashAvailable < quick.price
              }
              onClick={() => restock(`buy:ammo:max:${p.weapon}`)}
            >
              FILL {equipped.label.toUpperCase()} · +{quick.rounds} · $
              {quick.price}
            </button>
          </p>
        )}
      <p>
        Firearm reserves hold up to 40 magazines; explosives hold 16. Hidden
        ammunition stashes refill matching weapons without switching your
        loadout.
      </p>
      {!near && <p>Owned weapons can be equipped anywhere.</p>}
      <label>
        Category{' '}
        <select
          disabled={busy}
          value={filter}
          onChange={(e) => {
            setOrder(null);
            setFilter(e.target.value);
          }}
        >
          {['all', ...new Set(WEAPONS.map((w) => w.category))].map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <div className="tsc-chapters">
        {WEAPONS.filter(
          (w) =>
            w.id !== 'fpsGunAttack' &&
            (p.inventory[w.id] || catalog.has(w.id)) &&
            (filter === 'all' || w.category === filter)
        ).map((w) => {
          const own = p.inventory[w.id],
            item = catalog.get(w.id);
          return (
            <div key={w.id} className="tsc-weapon">
              {UPLOADED_WEAPONS.some((item) => item.id === w.id) && (
                <img
                  width="128"
                  height="72"
                  src={`/assets/tirana-streets/weapon-thumbnails/${w.id}.webp`}
                  alt=""
                  loading="lazy"
                />
              )}
              <strong>{w.label}</strong>
              <p>
                {w.category}
                {own && !['melee', 'equipment'].includes(w.category)
                  ? ` · ${own.ammo} loaded · ${own.reserve}/${reserveCapacity(w)} reserve`
                  : ''}
              </p>
              {w.id === 'c4Charge' && (
                <p>
                  Aim at a nearby surface, place with FIRE, then use DETONATE.
                </p>
              )}
              {w.id === 'shahedDrone' && (
                <p>Aim before launching. Up to two drones can fly at once.</p>
              )}
              {w.id === 'scope4x' && (
                <p>
                  Automatically adds 4× aim zoom to owned rifles, SMGs and
                  marksman weapons.
                </p>
              )}
              {w.id === 'armorCarrier' && (
                <p>
                  Raises body armor capacity to 150. Refill plates with street
                  cash below.
                </p>
              )}
              {own && w.category === 'equipment' ? (
                <strong>OWNED · ACTIVE</strong>
              ) : own ? (
                <>
                  <button
                    disabled={p.weapon === w.id || p.finished || p.failed}
                    onClick={() => onAction(`equip:${w.id}`)}
                  >
                    {p.weapon === w.id ? 'EQUIPPED' : 'EQUIP'}
                  </button>
                  {!['melee', 'equipment'].includes(w.category) &&
                    (['mag', 'box', 'max'] as const).map((amount) => {
                      const q = ammunitionQuote(w, own, amount);
                      return (
                        <button
                          key={amount}
                          disabled={
                            busy ||
                            !canBuy ||
                            !q.rounds ||
                            cashAvailable < q.price
                          }
                          onClick={() => restock(`buy:ammo:${amount}:${w.id}`)}
                        >
                          {amount === 'mag'
                            ? '1 MAG'
                            : amount === 'box'
                              ? '3 MAGS'
                              : 'FILL'}{' '}
                          · +{q.rounds} · ${q.price}
                        </button>
                      );
                    })}
                  {buyButton('pack-' + w.id)}
                </>
              ) : (
                item && buyButton(item.id)
              )}
            </div>
          );
        })}
      </div>
      <p>
        <button
          disabled={busy || !canBuy || p.health >= 100 || cashAvailable < 90}
          onClick={() => onAction('buy:medkit')}
        >
          HEAL $90
        </button>{' '}
        <button
          disabled={
            busy || !canBuy || p.armor >= armorMax || cashAvailable < armorPrice
          }
          onClick={() => onAction('buy:armor')}
        >
          ARMOR {p.armor}/{armorMax} · ${armorPrice}
        </button>
      </p>
      <button onClick={() => onAction('equip:')}>WALK UNARMED</button>
      <button onClick={() => onAction('holster')}>
        {p.weapon
          ? `HOLSTER ${WEAPON_BY_ID.get(p.weapon)?.label || 'WEAPON'}`
          : 'DRAW WEAPON'}
      </button>
    </section>
  );
}
