/** Presentation anchors in Turi-local metres (negative Z is forward).
 * The same handles drive the line mesh and the original avatar's grip IK. */
export function royaleParachuteGrip(side, steer = 0, brake = 0) {
 const sign=side==='left'?-1:1;
 const turn=Math.max(-1,Math.min(1,Number.isFinite(steer)?steer:0));
 const pull=Math.max(0,Math.min(1,Number.isFinite(brake)?brake:0));
 const tension=Math.max(0,sign*turn);
 return {x:sign*(.465-.028*pull),y:1.53-.135*tension-.205*pull,z:-.195-.06*pull};
}

export const isRoyaleCanopy=(mode,open)=>mode==='royale-local-3d'&&open===true;

/** Keep the open canopy inside the horizontal field on a narrow portrait screen. */
export function royaleParachuteCameraRadius(aspect,fov) {
 const halfWidth=Math.tan(fov*Math.PI/360)*aspect;
 return Math.max(8.8,Math.min(20,4.08/Math.max(.18,halfWidth)));
}
