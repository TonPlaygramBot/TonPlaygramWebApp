import type { Object3D } from 'three';

/** Releases an exclusively owned parsed actor's resources once, never a shared cached actor. */
export function disposeOwnedDetailedActor(model?: Object3D | null): void;
