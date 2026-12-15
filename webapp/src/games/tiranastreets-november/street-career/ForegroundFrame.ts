import {Box3, Matrix4, Mesh, Object3D, PerspectiveCamera, Vector3} from 'three';

/**
 * Keep the local avatar and its prop together in the lower part of a narrow
 * display. The city still uses the live lens. Preserve view-space depth so
 * walls occlude the foreground normally, without a second pass or depth clear.
 * Only the colour pass of this camera sees the correction. The skeleton, IK,
 * shadow, shared materials and world-space objects keep their original pose.
 */
export class ForegroundFrame {
  private readonly transform = new Matrix4();
  private readonly basis = new Matrix4();
  private readonly inverse = new Matrix4();
  private readonly upperEdge = new WeakMap<Object3D,number>();
  private readonly center = new Vector3();
  private camera?: PerspectiveCamera;
  private actor?: Object3D;
  private model?: Object3D;
  private readonly restore: (() => void)[] = [];

  // The unparented display copy is in local coordinates. Measure it once
  // during loading, never traverse geometry in the animation loop.
  measure(model: Object3D) {
    const bounds=new Box3().setFromObject(model,true);
    if (!bounds.isEmpty()) this.upperEdge.set(model,bounds.max.y);
  }

  private attach(root: Object3D) {
    root.traverse(node => {
      if (!(node instanceof Mesh) || node.name==='full-body-shadow-only') return;
      const before=node.onBeforeRender, after=node.onAfterRender;
      const original=new Matrix4();
      let applied=false;
      node.onBeforeRender=(...args)=>{
        before.call(node,...args);
        if (args[2]!==this.camera) return;
        original.copy(node.matrixWorld);
        node.matrixWorld.premultiply(this.transform);
        applied=true;
      };
      const revert=()=>{
        if (applied) node.matrixWorld.copy(original);
        applied=false;
      };
      node.onAfterRender=(...args)=>{
        revert();
        after.call(node,...args);
      };
      this.restore.push(()=>{
        revert();
        node.onBeforeRender=before;
        node.onAfterRender=after;
      });
    });
  }

  clear() {
    for (const reset of this.restore) reset();
    this.restore.length=0;
    this.actor=this.model=this.camera=undefined;
  }

  update(camera: PerspectiveCamera, actor: Object3D, prop: Object3D, model: Object3D, blend: number, gesture=0) {
    if (this.actor!==actor || this.model!==model) {
      this.clear();
      this.attach(actor);
      this.attach(prop);
      this.actor=actor;
      this.model=model;
    }
    this.camera=camera;
    const tangent=Math.tan(camera.fov*Math.PI/360);
    const portrait=Math.max(0, Math.min(1, (1-camera.aspect)/.55));
    // Uniform XY compensation preserves proportions as the world zooms.
    // A small off-axis shift gives the centre marker its own clear space.
    this.basis.makeRotationFromQuaternion(camera.quaternion).setPosition(camera.position);
    this.inverse.copy(this.basis).invert();
    const localY=this.center.copy(prop.position).applyMatrix4(this.inverse).y;
    const top=this.upperEdge.get(model);
    // Keep the wrist roll in the lower field even when the player starts
    // a gesture without zoom. Preserve lateral travel during the animation.
    const weight=Math.max(blend,.85*gesture);
    const excess=top===undefined ? 0 : Math.min(.18,Math.max(0,localY+top))*weight;
    const scale=Math.min(1, tangent/(.58+.16*portrait))/(1+Math.max(0,excess-.05)*4);
    this.transform.makeScale(scale,scale,1);
    this.transform.elements[8]=tangent*camera.aspect*portrait*.24*(1-blend);
    // Larger silhouettes need extra room. Small props no longer sit a
    // fixed fraction of the entire screen below the centre in portrait.
    const tall=Math.min(1,Math.max(0,(excess-.045)/.055));
    this.transform.elements[9]=tangent*(.065+.165*tall)*weight;
    this.transform.elements[13]=-excess*scale;
    // For the long textured avatar art, the near plane used to slice
    // through the bottom of the silhouette. Shear only the colour pass
    // down around a point in front of the avatar. Leave clip depth,
    // camera, world and the centre of the screen intact.
    if (model.userData.longPortraitArt) {
      const drop = Math.max(0, camera.near - .03) * tangent * 1.27;
      this.transform.elements[13]-=drop;
      this.transform.elements[9]-=drop / .82;
    }
    this.transform.premultiply(this.basis).multiply(this.inverse);
  }
}
