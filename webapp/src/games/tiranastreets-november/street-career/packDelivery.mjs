import { CAREER_PRODUCTS } from '../careerProducts.mjs';
import { WEAPON_BY_ID } from '../shared/weapons.mjs';
import { reserveCapacity } from '../shared/ammunition.mjs';

// Save the delivery marker and the new reserve in the same checkpoint write.
// A lost server acknowledgement can then be retried without adding it twice.
export function saveCareerPack(player, profile, pack, persist) {
  if (profile.active) return false;
  const offer = CAREER_PRODUCTS.get('pack-' + pack.weaponId);
  if (
    !offer ||
    offer.rounds !== pack.rounds ||
    !/^career-[a-f0-9]{64}$/.test(pack.receiptId)
  )
    return false;
  if (profile.lastPack === pack.receiptId) return true;
  const own = player.inventory[pack.weaponId];
  if (
    !own ||
    !Number.isSafeInteger(own.reserve) ||
    own.reserve < 0 ||
    own.reserve + offer.rounds >
      reserveCapacity(WEAPON_BY_ID.get(pack.weaponId))
  )
    return false;
  const old = profile.lastPack;
  profile.lastPack = pack.receiptId;
  own.reserve += offer.rounds;
  let saved = false;
  try {
    saved = persist() === true;
    return saved;
  } finally {
    if (!saved) {
      own.reserve -= offer.rounds;
      profile.lastPack = old;
    }
  }
}
