import type { Bone, Object3D, Quaternion, Vector3 } from 'three';
import type { HumanRigProfile } from './humanRigProfileTypes';

type JointRules =
  | { kind: 'locked' }
  | { kind: 'ball'; swing: number; twist: number }
  | {
      kind: 'hinge'; min: number; max: number; twist: number; spread: number;
      toward: 'front' | 'back' | 'thumb' | 'palm'; side?: 'Left' | 'Right';
    };

export interface AnatomicalJoint {
  semantic: string;
  sourceName: string;
  bind: Quaternion;
  primary: Vector3;
  hinge: Vector3 | null;
  spreadAxis: Vector3 | null;
  rules: JointRules;
}

export interface VerifiedHumanRig {
  assetSha: string;
  jointCount: number;
  /** Unknown semantics are not guaranteed to exist on this rig. */
  bone(semantic: string): Bone | undefined;
  joint(bone: Bone): AnatomicalJoint | undefined;
  stats: {
    attempts: number;
    accepted: number;
    changed: number;
    rejected: number;
    maxEndDelta: number;
    maxElbowDelta: number;
    maxRotationDelta: number;
  };
}

/** Verifies the source receipt and decoded single-skin bind; throws on mismatch. */
export function bindVerifiedHumanRig(
  model: Object3D,
  manifest: HumanRigProfile,
  verifiedAssetSha: string
): VerifiedHumanRig;
