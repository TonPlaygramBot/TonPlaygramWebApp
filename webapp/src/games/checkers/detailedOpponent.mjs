import { duelTableFit } from '../chess/duelTableFit.js';
import { Quaternion, Vector3 } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { createArenaCivilianReservation } from '../../config/arenaCivilianCharacters.mjs';
import { createSeatedHumanModelLibrary } from '../chess/seatedHumanModel.js';
import { createSeatedOpponentLoader } from '../shared/seatedOpponentLoader.mjs';
import { disposeOwnedDetailedActor } from '../shared/disposeOwnedDetailedActor.mjs';
import { seatedSoleOffset, prepareSeatedCitizen, seatedCitizenRoster } from '../shared/seatedCitizenRoster.mjs';
import { humanoidBones, solveHumanoidLimb } from '../tiranastreets/street-career/humanoidRig.mjs';
import { createCheckersHumanActor, disposeCheckersHuman } from './checkersHumanActors.ts';

const slug = 'checkersbattleroyal';
const role = 'board-local-opponent';

function fitSeat(entry, template, { height, floorY, tableY }) {
  const { root, actor } = entry;
  // The imported pelvis is behind its origin. Bring it forward onto this
  // cushion without changing the chair, standing height or playing surface.
  actor.position.z += height * 0.11;
  root.updateMatrixWorld(true);
  const feet = humanoidBones(template);
  const bones = humanoidBones(actor);
  const target = new Vector3();
  const inverse = new Quaternion();
  const sides = ['left', 'right'].map((side) => {
    const foot = feet.get(side + 'foot');
    return {
      side,
      sign: side === 'left' ? 1 : -1,
      ankle: floorY + foot.getWorldPosition(target).y * template.userData.seatedHumanScale,
      rotation: foot.getWorldQuaternion(new Quaternion())
    };
  });
  const wrist = new Vector3();
  const restWrist = (side, sign, reach = 0) => {
    target.set(sign * height * 0.18, tableY + height * 0.026, height * 0.137);
    root.localToWorld(target);
    if (reach) target.lerp(entry.rig.rightHand.getWorldPosition(wrist), reach);
    solveHumanoidLimb(root, bones, side, target);
  };
  entry.prepareReach = (reach, forward) => {
    // Lean into the far king row. Ease the working arm out of its seated
    // rest pose before the shared solver positions the fingertips.
    entry.rig.spine.rotation.x += 0.32 * forward ** 2 * reach;
    if (reach < 1) restWrist('right', -1, reach);
  };
  entry.settleSeat = (idle) => {
    for (const { side, sign, ankle, rotation } of sides) {
      target.set(sign * height * 0.18, ankle, height * 0.19);
      solveHumanoidLimb(root, bones, side, root.localToWorld(target), true);
      const foot = bones.get(side + 'foot');
      foot.quaternion.copy(foot.parent.getWorldQuaternion(inverse).invert()).multiply(rotation);
      if (idle || side === 'left') restWrist(side, sign);
    }
    root.updateMatrixWorld(true);
  };
  entry.settleSeat(true);
  const correction = seatedSoleOffset(actor, floorY);
  for (const foot of sides) foot.ankle += correction;
  entry.settleSeat(true);
}

export function createCheckersOpponent({
  distance, height, tableY, floorY, fetcher, random = Math.random,
  parse = async (bytes) => (await new GLTFLoader().parseAsync(bytes, '')).scene
}) {
  const [profile] = seatedCitizenRoster(slug, 1, random);
  const loader = createSeatedOpponentLoader({
    actorId: 'checkers-local-ai',
    expected: profile,
    reservation: createArenaCivilianReservation(slug, role),
    fetcher, parse, discard: disposeOwnedDetailedActor
  });
  let source, actor;
  function dispose() {
    loader.cancel();
    if (actor) disposeCheckersHuman(actor);
    actor = null;
    disposeOwnedDetailedActor(source);
    source = null;
  }
  return {
    dispose,
    async load() {
      const model = await loader.load({ manualHigh: true, solo: true, saver: false });
      if (!model || loader.closed()) {
        disposeOwnedDetailedActor(model);
        return null;
      }
      source = model;
      try {
        await prepareSeatedCitizen(model, profile);
        if (loader.closed()) return null;
        // The arena backlights this chair. Reuse the source albedo for a
        // soft local fill, without another light or texture in the scene.
        model.traverse(({ material, geometry }) => {
          if (material?.name === 'Human.body' && material.map) {
            material.emissiveMap = material.map;
            material.emissive.setScalar(0.38);
            // Only this scene owns the verified ac27945a parse. These nine
            // body triangles poke through the shirt when the right arm lifts.
            // Omit them beneath the sleeve without moving any skin or fabric.
            if (profile.id === 'neutral-detail-athletic-v1' && geometry.index?.count === 51768) {
              const covered = new Set([2247, 2248, 2249, 2302, 2303, 2306, 2307, 2308, 2309]);
              const indices = Array.from(geometry.index.array);
              geometry.setIndex(indices.filter((_, i) => !covered.has(Math.floor(i / 3))));
            }
          }
        });
        const library = createSeatedHumanModelLibrary({
          targetHeight: height, visualScaleMultiplier: 1,
          createLoader: () => ({ setCrossOrigin() {}, loadAsync: async () => ({ scene: model }) })
        });
        const template = await library.loadSeatedHumanTemplate(profile, null, 2);
        if (loader.closed()) return null;
        actor = createCheckersHumanActor(template, { seat: 'top', distance, height, seatY: duelTableFit(tableY, floorY).hipsY });
        fitSeat(actor, template, { height, tableY, floorY });
        return actor;
      } catch {
        dispose();
        return null;
      }
    }
  };
}
