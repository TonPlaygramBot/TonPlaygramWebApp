import { WEAPON_STORE_CATALOG } from './weaponStoreCatalog.mjs';
import { WEAPONS } from './shared/weapons.mjs';
import { ammunitionQuote } from './shared/ammunition.mjs';

// Digital Career inventory only. A refill buys one full arcade pack, using
// its existing single-pack price as the numeric TPG price. No cash conversion.
const offers = WEAPON_STORE_CATALOG.filter((item) => item.available).map(
  (item) => ({
    id: item.id,
    weaponId: item.weaponId,
    label: item.displayName,
    priceTPG: item.priceTPG,
    rounds: 0
  })
);
for (const item of WEAPONS) {
  if (item.id === 'fpsGunAttack') continue;
  const { rounds, price } = ammunitionQuote(item, { reserve: 0 }, 'mag');
  if (rounds > 0 && Number.isSafeInteger(price) && price > 0)
    offers.push({
      id: 'pack-' + item.id,
      weaponId: item.id,
      label: item.label,
      rounds,
      priceTPG: price
    });
}
export const CAREER_PRODUCTS = new Map(
  offers.map((o) => [o.id, Object.freeze(o)])
);
