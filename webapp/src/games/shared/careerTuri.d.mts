import type { Object3D } from 'three';
import type { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export function configureTuriLoader<T extends GLTFLoader>(loader: T): T;
export function prepareCareerTuri<T extends Object3D>(root: T, maxAnisotropy?: number): T;
