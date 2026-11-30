/** Render metadata only. Aim a short projection from the struck side on each
 * vehicle, retaining the contact's along-panel position where one is available. */
export function collisionPanelScuff(car, size, escape, reference, delta, floor) {
  if (!car?.id || ![car.x,car.z,car.heading,size?.width,size?.length,escape?.x,escape?.z,delta,floor].every(Number.isFinite)) return null;
  if (delta < 2 || size.width < 1.1 || size.length < 2.5) return null;
  const length=Math.hypot(escape.x,escape.z);
  if (length<1e-6) return null;
  const nx=-escape.x/length,nz=-escape.z/length;
  const c=Math.cos(car.heading),s=Math.sin(car.heading);
  const normalRight=nx*c-nz*s,normalLong=nx*s+nz*c;
  const edge=(value,max)=>Math.max(-max,Math.min(max,value));
  const dx=Number.isFinite(reference?.x)? reference.x-car.x : 0;
  const dz=Number.isFinite(reference?.z)? reference.z-car.z : 0;
  const width=size.width/2, extent=size.length/2;
  // Select one of the four outline faces; avoid projecting at tyre corners.
  const side=Math.abs(normalRight)>=Math.abs(normalLong);
  const right=side?Math.sign(normalRight)*width:edge(dx*c-dz*s,width*.68);
  const along=side?edge(dx*s+dz*c,extent*.69):Math.sign(normalLong)*extent;
  const faceRight=side?Math.sign(normalRight):0,faceLong=side?0:Math.sign(normalLong);
  return {
    x:car.x+right*c+along*s,y:floor+.67,z:car.z-right*s+along*c,
    nx:faceRight*c+faceLong*s,ny:0,nz:-faceRight*s+faceLong*c,
    objectId:car.id,size:Math.min(.48,.19+delta*.013)
  };
}
