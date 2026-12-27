import type {Object3D} from 'three';
export {prepareHumanMaterials as prepareTuriPortrait} from './street-career/humanMaterials.mjs';
export function applyTuriPortraitShaders(root: Object3D): void;
export function prepareTiranaPortrait(root: Object3D, options?: {maxAnisotropy?: number; high?: boolean}): (instances?: Object3D) => void;
export function setTiranaPortraitDetail(root: Object3D, high: boolean): void;
