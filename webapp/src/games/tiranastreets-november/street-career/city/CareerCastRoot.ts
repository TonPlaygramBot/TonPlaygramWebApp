import { Group } from 'three';

/**
 * Each direct child is an independent visual (actor, fleet or effect).
 * Three's automatic matrix pass walks even invisible, pooled skeletons.
 * Skip only dormant branches here. Bone visibility inside a visible rig
 * must never gate skinning. Explicit world-space queries still work.
 */
export class CareerCastRoot extends Group {
  override updateMatrixWorld(_force?: boolean) {
    if (!this.visible) return;
    this.updateWorldMatrix(false, false);
    this.matrixWorldNeedsUpdate = false;
    for (const child of this.children) {
      // Force refresh on the first frame back, even for static attachments
      // whose parent may have moved while the branch was asleep.
      if (child.visible) child.updateMatrixWorld(true);
    }
  }
}
