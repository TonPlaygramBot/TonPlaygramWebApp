import { Group, type Scene } from 'three';

// Reuse the renderer's five-second cache, including the original skeletons,
// materials and animation actions. Three traverses even invisible descendants
// in scene.updateMatrixWorld. Keep dormant rigs together for cleanup, outside
// that traversal, until the renderer requests the same actor again.
export class InactiveActorPool extends Group {
  constructor() {
    super();
    this.visible = false;
    this.name = 'Inactive Career actors';
  }

  override updateMatrixWorld(_force?: boolean) {
    // A parked subtree has no visual, collision or shadow role.
  }

  park(scene: Scene, root: Group) {
    if (root.visible || root.parent !== scene) return;
    if (!this.parent) scene.add(this);
    this.add(root);
  }

  resume(scene: Scene, root: Group) {
    if (root.parent !== this) return;
    scene.add(root);
    root.matrixWorldNeedsUpdate = true;
  }
}
