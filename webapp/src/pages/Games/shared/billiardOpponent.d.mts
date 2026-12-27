import type { Object3D } from 'three';
import type { HumanModelLoader } from '../../../games/tiranastreets/HumanModelLoader.ts';

export function createBilliardOpponent(
  game: 'pool' | 'snooker',
  loader: HumanModelLoader,
  discard: (model: Object3D) => void
): { load(): Promise<Object3D | null>; cancel(): void; mounted(): void } | undefined;
