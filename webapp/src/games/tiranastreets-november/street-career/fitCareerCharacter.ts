import type * as T from 'three';
import type {CareerCharacter} from './careerCast';
import {normalizePlayableHuman} from './humanoidRig.mjs';
import {fitMarchCompanion} from './city/careerGuestRoster';
import {careerMotionClips} from './careerMotionClips';

// Prepare a template only. The renderer clones the skeleton and owns GPU
// disposal just as for Turi. The live controller owns all handheld props.
export function fitCareerCharacter(source:T.Object3D,character:CareerCharacter) {
  const root = character.media===undefined
    ? normalizePlayableHuman(source,character.height)
    : fitMarchCompanion(source,character.media,false).root;
  root.name=character.label;
  root.userData.careerCharacter=character.id;
  return {root,clips:careerMotionClips(root)};
}
