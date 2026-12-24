import type * as THREE from 'three';
export function createTableBallPresentation(softShadow: boolean): { ball: THREE.Mesh; shadow: THREE.Mesh };
export function updateTableBallShadow(shadow: THREE.Mesh, point: { x: number; y: number; z: number }): void;
