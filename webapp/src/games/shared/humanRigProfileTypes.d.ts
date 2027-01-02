/** JSON coordinate data measured from each source skin's local/world bind. */
export type RigVector3 = [x: number, y: number, z: number];
export type RigQuaternion = [x: number, y: number, z: number, w: number];
export type RigRotation3 = [RigVector3, RigVector3, RigVector3];
export type RigMatrix4 = [RigQuaternion, RigQuaternion, RigQuaternion, RigQuaternion];

export interface HumanRigBoneReceipt {
  semantic: string;
  sourceName: string;
  jointIndex: number;
  nodeIndex: number;
  parent: string | null;
  children: string[];
  localTranslation: RigVector3;
  localRotation: RigQuaternion;
  localScale: RigVector3;
  bindWorldPosition: RigVector3;
  bindWorldRotation: RigRotation3;
  childOrSkinTip: RigVector3 | null;
  tipMethod: 'actual_child_bind' | 'parent_bind_extension' | 'weighted_skin_tip_p90';
  localPrimaryAxis: RigVector3;
  localOrthonormalFrame: RigRotation3;
  weightedVertexContributions: number;
  maxWeight: number;
  inverseBindMatrix: RigMatrix4;
}

export interface HumanRigProfile {
  file: string;
  sha256: string;
  skinCount: number;
  jointCount: number;
  meshVertices: number;
  maxWeightNormalizationError: number;
  maxRelativeInverseBindError: number;
  bodyFrame: {
    right: RigVector3;
    up: RigVector3;
    forward: RigVector3;
  };
  bones: HumanRigBoneReceipt[];
  animations: Array<{ name: string; channels: number }>;
}
