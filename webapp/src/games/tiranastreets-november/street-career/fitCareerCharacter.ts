import type * as T from 'three';
import type {CareerCharacter} from './careerCast';
import {avatarBody} from '../../shared/avatarScanner/bodies';
import {normalizePlayableHuman} from './humanoidRig.mjs';
import {fitMarchCompanion} from './city/careerGuestRoster';
import {careerMotionClips} from './careerMotionClips';

/** Pick the rig for local movement independently of the public march ID.
 * Only the clipless personal body needs borrowed cycles. Turi and Operator
 * keep their own authored animation clips and the usual head mounting path. */
export function careerMotionRole(selected?:CareerCharacter, personalBody?:string) {
  if(selected)return selected.id==='turi' ? undefined : selected;
  const body=avatarBody(personalBody);
  return body.id==='rpm-current' ? {...body,height:1.78} : undefined;
}

// Prepare a template only. The renderer clones the skeleton and owns GPU
// disposal just as for Turi. The live controller owns all handheld props.
export function fitCareerCharacter(source:T.Object3D,character:CareerCharacter) {
  const root = character.media===undefined
    ? normalizePlayableHuman(source,character.height)
    : fitMarchCompanion(source,character.media,false).root;
  root.name=character.label;
  root.userData.careerCharacter=character.id;
  return {root,clips:careerMotionClips(root,character)};
}
