import {loadCityAssetBytes} from './cityAssetBytes.mjs';
import {CAREER_TURI} from '../../config/playerCharacter.js';
import {loadPlayerModelBytes} from './playerModelBytes.mjs';

export const SOLO_CITY_PATH = '/assets/tirana-streets/city.glb';

async function warm(path, load, signal, connection) {
  if (signal?.aborted || connection?.saveData || /^(slow-)?2g$/i.test(connection?.effectiveType ?? ''))
    return false;
  try { await load(path, {signal, warming:true}); return true; } catch { return false; }
}

/** City is mandatory after Play; start its same cached transfer while the
 * solo module downloads. Never speculatively transfer it on the picker. */
export function warmSoloCity({signal, connection, load = loadCityAssetBytes} = {}) {
  return warm(SOLO_CITY_PATH, load, signal, connection);
}

/** Bytes only. The Career renderer still owns digest verification, parsing,
 * cancellation and the 45-second appearance deadline. */
export function warmCareerPlayer({signal, connection, character = CAREER_TURI, load = loadPlayerModelBytes} = {}) {
  return warm(character.url, load, signal, connection);
}
