import type {RecoveryInput,SettledObservation,createSnowRecovery} from './SnowRecovery';
import type * as THREE from 'three';

export interface SnowRoutePoint {
  x: number;
  y: number;
  z: number;
  tangentX: number;
  tangentZ: number;
  slope: number;
  normalX?: number; normalY?: number; normalZ?: number;
  width: number;
}
export interface SnowRoute {
  length: number;
  widthAt(distance: number): number;
  sample(distance: number, lateral?: number): SnowRoutePoint;
  project?(x:number,z:number):{s:number;lateral:number;distance:number}|null;
  sampleWorld?(x:number,z:number): SnowRoutePoint|null;
}
export interface SnowSledFrame {
  distance: number;
  lateral: number;
  speed: number;
  lateralSpeed: number;
  elapsed: number;
  finished: boolean;
  grounded: boolean;
  heightOffset?: number;
  surface?: 'powder'|'compacted'|'ice';
  brake?: number; slip?: number; landing?: number;
  boundaryImpact?: number; landingSpeed?: number;
}
export interface SnowSledDriver {
  reset(): SnowSledFrame;
  beginRecovery?():boolean;
  observeRecovery?(observation:SettledObservation):boolean;
  advanceRecovery?(seconds:number,input:RecoveryInput):ReturnType<ReturnType<typeof createSnowRecovery>['snapshot']>|null;
  getRecovery?():ReturnType<ReturnType<typeof createSnowRecovery>['snapshot']>|null;
  releaseLaunch?(): SnowSledFrame;
  // Owns the fixed-step accumulator and simulation. No rendering calculations modify it.
  advance(seconds: number, steering: number, brake?:number): SnowSledFrame;
}
export interface SnowSledWorld {
  route: SnowRoute;
  group: THREE.Object3D;
  update(viewer: THREE.Vector3, seconds: number, battery: boolean, camera: THREE.PerspectiveCamera): void;
  dispose(): void;
}
export interface SnowSledVisual {
  /** Verified original sports sled, for optional visual start ribbons only. */
  launchSled?: THREE.Object3D;
  recoveryRider?:THREE.Object3D;
  recoveryStanding?:ReadonlyMap<string,THREE.Quaternion>;
  recoveryMotion?:ReturnType<typeof import('./SnowRecoverySportsPose').authoredRecoveryPose>;
  recoverySeated?:()=>void;
  group: THREE.Object3D; // +Z forward, Y up, feet contact at y=0
  update?(frame: SnowSledFrame, steering: number, seconds: number): void;
  dispose(): void;
}
export interface SnowSledHostDependencies {
  loadWorld(signal: AbortSignal, renderer: THREE.WebGLRenderer): Promise<SnowSledWorld>;
  loadVisual(signal: AbortSignal): Promise<SnowSledVisual>;
  createDriver(route: SnowRoute): SnowSledDriver;
}
