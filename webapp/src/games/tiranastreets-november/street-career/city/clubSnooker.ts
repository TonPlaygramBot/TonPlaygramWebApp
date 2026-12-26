import * as T from 'three';
import { loadSnookerTable } from '../../../../pages/Games/snookerProceduralTable.js';
import { bindSnookerCloth } from '../../../../pages/Games/snookerRoyalCloth.js';
import { configureUploadedSnookerTextures, createUploadedSnookerMapping } from '../../../../pages/Games/snookerUploadedTable';
import geometry from '../../../../pages/Games/snookerUploadedTableGeometry.json';

// Use Snooker Royal's calibrated bed, pocket lips and free Royal weave in
// the club as well. This static view needs only the initial 128px tile.
export async function clubSnooker(signal: AbortSignal) {
  const weave = typeof ImageData === 'function';
  const model = await loadSnookerTable(signal, { replaceBaize: weave });
  const { scene } = model;
  let cloth: ReturnType<typeof bindSnookerCloth> | undefined;
  function dispose() {
    cloth?.dispose();
    scene.removeFromParent();
    model.dispose();
  }
  try {
    configureUploadedSnookerTextures(scene, 2);
    // At the portrait club camera, nearly edge-on support faces can win
    // individual MSAA samples over the bed. Bias only those two brackets.
    // Clone because the original wood finish is shared with the eight feet.
    for (const name of ['Object_69', 'Object_75']) {
      const part = scene.getObjectByName(name);
      if (!(part instanceof T.Mesh) || Array.isArray(part.material)) continue;
      if (name === 'Object_69') part.material = part.material.clone();
      part.material.polygonOffset = true;
      part.material.polygonOffsetFactor = 1;
      part.material.polygonOffsetUnits = 1;
    }
    if (weave && scene.getObjectByName('Object_107') && scene.getObjectByName('Object_82')) {
      const { bed } = geometry;
      const mapping = createUploadedSnookerMapping(bed.maxX - bed.minX, bed.maxZ - bed.minZ, 0.02625);
      cloth = bindSnookerCloth(scene, mapping, new T.MeshStandardMaterial(), new T.MeshStandardMaterial(),
        { textureSize: 128, bumpScaleMultiplier: 1 }, undefined);
      cloth.setFinish({});
      // Gameplay turns the model to face the shooter. The club instead
      // retains the native frame, so transform just the calibrated chalk.
      cloth.markings.rotation.y = Math.PI;
      cloth.markings.position.set(mapping.centerX, mapping.clothSourceY + mapping.ballRadius * .006, mapping.centerZ);
      scene.add(cloth.markings);
    }
    return { scene, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
