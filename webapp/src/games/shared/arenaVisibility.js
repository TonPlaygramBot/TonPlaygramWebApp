// Compact the visible seats into the leading slots of the existing
// InstancedMesh. Keep immutable placement and outfit data indexed by seat.
// Moving the camera must never cause a fan to change clothes or reset pose.
export function createAudienceVisibility(T, seats, unit, mesh, palette) {
  const projection=new T.Matrix4(), previous=new T.Matrix4(), frustum=new T.Frustum();
  const slots=Uint32Array.from(seats,(_,i)=>i);
  const fields=[mesh.instanceMatrix,...palette];
  const source=fields.map(attribute=>attribute.clone());
  for(const field of fields)field.setUsage(T.DynamicDrawUsage);
  // Conservative local bounds include toes, forward lean, head turns and
  // both arms fully raised. Orient the footprint to the actual cushion,
  // including the long galleries which face across the playing surface.
  const boxes=seats.map(({x,y,z,yaw})=>{
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const cx=x+.2*unit*s, cz=z+.2*unit*c;
    const dx=unit*(.64*Math.abs(c)+.81*Math.abs(s));
    const dz=unit*(.64*Math.abs(s)+.81*Math.abs(c));
    return new T.Box3(
      new T.Vector3(cx-dx,y-.49*unit,cz-dz),
      new T.Vector3(cx+dx,y+1.31*unit,cz+dz)
    );
  });

  let filtered=false;
  function select(camera,world) {
    // An array camera has multiple frusta. Keep the complete audience for
    // stereo and callers which do not provide the render camera.
    const useFrustum=camera?.projectionMatrix && camera.matrixWorldInverse && world && !camera.isArrayCamera;
    if(useFrustum) {
      projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(world);
      if(filtered && previous.equals(projection))return false;
      previous.copy(projection);
      frustum.setFromProjectionMatrix(projection,camera.coordinateSystem);
      filtered=true;
    } else {
      if(!filtered)return false;
      filtered=false;
    }
    let changed=false, count=0;
    for(let i=0;i<boxes.length;i++) {
      if(filtered && !frustum.intersectsBox(boxes[i]))continue;
      if(slots[count]!==i) {
        slots[count]=i;
        for(let j=0;j<fields.length;j++)fields[j].copyAt(count,source[j],i);
        changed=true;
      }
      count++;
    }
    // A previously hidden tail can still carry its old static data, but
    // its animation must be sampled again even within the same 24 Hz tick.
    const grew=count>mesh.count;
    mesh.count=count;
    if(changed)for(const field of fields)field.needsUpdate=true;
    return changed || grew;
  }
  return {slots,select};
}
