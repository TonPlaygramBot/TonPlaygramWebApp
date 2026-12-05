import type {OpenSprintCourse} from './openSprintDrive.mjs';
export interface AliDemiAstirSprint {
  title:string;
  source:string;
  start:readonly [number,number];
  finish:readonly [number,number];
  routes:Record<'direct'|'alternate',OpenSprintCourse>;
}
export function buildAliDemiAstirSprint():AliDemiAstirSprint|null;
export function loadAliDemiAstirSprint():AliDemiAstirSprint|null;
