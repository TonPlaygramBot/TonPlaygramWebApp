import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  createArenaCivilianReservation,
  listArenaCharacters
} from '../../config/arenaCivilianCharacters.mjs';
import { allowFourOpponentDetail } from '../../utils/fourGraphicsPreference.mjs';
import { createSeatedHumanModelLibrary } from '../chess/seatedHumanModel.js';
import { createSeatedOpponentLoader } from '../shared/seatedOpponentLoader.mjs';
import { disposeOwnedDetailedActor } from '../shared/disposeOwnedDetailedActor.mjs';
import { seatedSoleOffset, prepareSeatedCitizen } from '../shared/seatedCitizenRoster.mjs';
import { humanoidBones, solveHumanoidLimb } from '../tiranastreets/street-career/humanoidRig.mjs';
import { createFourInRowHuman, disposeFourInRowHuman } from './humanPresentation.ts';

const slug = 'fourinrowroyale',
  role = 'board-local-opponent';
// Each local table owns one verified source. Rotate only after installation,
// never on a failed download, aborted scene, graphics change or a rematch.
const seats = listArenaCharacters(slug, role);
let nextSeat = Math.floor(Math.random() * seats.length);

// Keep the same standing height and chip solver as the original opponent.
// World-space targets are relative to the seat, including in a translated arena.
function fitOpponent(entry, radius, tableY, bindFeet) {
  const { root, actor } = entry;
  actor.position.z += radius * 0.15;
  root.updateMatrixWorld(true);
  const bones = humanoidBones(actor);
  const target = new Vector3(),
    inverse = new Quaternion();
  entry.settleSeat = (idle) => {
    for (const [side, bind] of bindFeet) {
      const sign = side === 'left' ? 1 : -1;
      const foot = bones.get(side + 'foot');
      // The soles retain their authored flat orientation as the hips lean.
      // Keep both feet within reach of the shorter rigs as the hips turn.
      target.set(sign * 0.41, bind.height, side === 'left' ? 0.59 : 0.53).multiplyScalar(radius);
      solveHumanoidLimb(root, bones, side, root.localToWorld(target), true);
      foot.quaternion.copy(foot.parent.getWorldQuaternion(inverse).invert()).multiply(bind.rotation);
      if (idle || side === 'left') {
        target.set(sign * 0.31 * radius, tableY + 0.07 * radius, 0.24 * radius);
        solveHumanoidLimb(root, bones, side, root.localToWorld(target));
      }
    }
    root.updateMatrixWorld(true);
  };
  entry.settleSeat(true);
  const correction = seatedSoleOffset(actor) / radius;
  for (const foot of bindFeet.values()) foot.height += correction;
  entry.settleSeat(true);
}

// The imported source belongs only to this match. The one seated clone shares
// its maps and geometry but has its own skeleton, just like the classic seats.
export function createFourOpponent({
  radius,
  tableY,
  fetcher,
  parse = async (bytes) => (await new GLTFLoader().parseAsync(bytes, '')).scene
}) {
  const index = nextSeat;
  const profile = seats[index];
  const loader = createSeatedOpponentLoader({
    actorId: 'four-local-ai',
    expected: profile,
    reservation: createArenaCivilianReservation(slug, role),
    fetcher,
    parse,
    discard: disposeOwnedDetailedActor
  });
  let source, actor;
  function dispose() {
    loader.cancel();
    if (actor) disposeFourInRowHuman(actor);
    actor = null;
    disposeOwnedDetailedActor(source);
    source = null;
  }
  return {
    dispose,
    markSeated() {
      if (actor?.root.parent) nextSeat = (index + 1) % seats.length;
    },
    async load(options = {}) {
      if (!allowFourOpponentDetail(options)) return null;
      const model = await loader.load({ manualHigh: true, solo: true, saver: false });
      if (!model || loader.closed()) {
        disposeOwnedDetailedActor(model);
        return null;
      }
      source = model;
      try {
        await prepareSeatedCitizen(model, profile);
        if (loader.closed()) return null;
        // The upright rack shades the rival. Reuse the same soft fill
        // as Checkers with the source skin map and no new lights or maps.
        model.traverse(({ material }) => {
          if (material?.name === 'Human.body' && material.map) {
            material.emissiveMap = material.map;
            material.emissive.setScalar(0.38);
          }
        });
        const library = createSeatedHumanModelLibrary({
          targetHeight: radius * 2.4,
          visualScaleMultiplier: 1,
          createLoader: () => ({ setCrossOrigin() {}, loadAsync: async () => ({ scene: model }) })
        });
        const template = await library.loadSeatedHumanTemplate(profile, null, 2);
        if (loader.closed()) return null;
        const bones = humanoidBones(template);
        const bindFeet = new Map(
          ['left', 'right'].map((side) => {
            const foot = bones.get(side + 'foot');
            const height =
              (foot.getWorldPosition(new Vector3()).y * template.userData.seatedHumanScale) / radius;
            return [side, { height, rotation: foot.getWorldQuaternion(new Quaternion()) }];
          })
        );
        actor = createFourInRowHuman(template, 'ai', radius, tableY, false);
        fitOpponent(actor, radius, tableY, bindFeet);
        return actor;
      } catch {
        dispose();
        return null;
      }
    }
  };
}
