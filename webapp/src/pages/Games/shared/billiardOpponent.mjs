import { createArenaCivilianReservation, listArenaCharacters } from '../../../config/arenaCivilianCharacters.mjs';
import { createSeatedOpponentLoader } from '../../../games/shared/seatedOpponentLoader.mjs';
import { prepareSeatedCitizen } from '../../../games/shared/seatedCitizenRoster.mjs';

const role = 'sport-local-opponent';

// Choose once per free table. Session storage records only a rotation cursor,
// never an asset URL, game identity or pending reservation.
export function createBilliardOpponent(game, loader, discard) {
  const connection = globalThis.navigator?.connection;
  if (connection?.saveData || ['slow-2g', '2g', '3g'].includes(connection?.effectiveType)) return;
  const slug = game === 'pool' ? 'poolroyale' : game === 'snooker' ? 'snookerroyale' : null;
  if (!slug) return;
  const profiles = listArenaCharacters(slug, role);
  if (!profiles.length) return;
  const cursor = 'tpg.billiards.lastOpponent.v1.' + game;
  let index = Date.now() % profiles.length;
  try {
    const last = globalThis.sessionStorage?.getItem(cursor);
    const previous = profiles.findIndex(p => p.id === last);
    if (previous >= 0) index = (previous + 1) % profiles.length;
  } catch { /* Storage can be unavailable in private WebViews. */ }
  const expected = profiles[index];
  const source = createSeatedOpponentLoader({
    expected,
    actorId: slug + '-ai',
    reservation: createArenaCivilianReservation(slug, role),
    parse: async bytes => {
      const { scene } = await loader.parseAsync(bytes, '');
      // The embedded images belong only to this parse. Three releases GPU
      // textures on disposal but leaves their ImageBitmaps open.
      const owned = new Set();
      scene.traverse(node => {
        if (!node.isMesh) return;
        for (const material of [node.material].flat()) {
          for (const texture of Object.values(material)) {
            const bitmap = texture?.isTexture && texture.image;
            if (!bitmap?.close || owned.has(bitmap)) continue;
            owned.add(bitmap);
            texture.addEventListener('dispose', () => bitmap.close());
          }
        }
      });
      return scene;
    },
    discard
  });
  return {
    cancel: source.cancel,
    async load() {
      const model = await source.load({ manualHigh: true, solo: true, saver: false });
      if (!model) return null;
      try {
        // Same decoded bind and material checks as the seated hosts, before
        // the billiards solver normalizes either seat.
        await prepareSeatedCitizen(model, expected);
        if (source.closed()) throw Error('Table closed');
        model.userData.playerCharacterId = expected.id;
        model.userData.arenaDetail = true;
        return model;
      } catch {
        source.cancel();
        discard(model);
        return null;
      }
    },
    mounted() {
      try { globalThis.sessionStorage?.setItem(cursor, expected.id); } catch { /* optional */ }
    }
  };
}
