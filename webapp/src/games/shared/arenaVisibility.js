// Camera planes in the venue's own units. Hosts can scale, rotate or move
// their playing area. Even a static camera may need a new visibility pass.
function localView(T) {
  const projection=new T.Matrix4(), previous=new T.Matrix4(), planes=new T.Frustum();
  let coordinates;
  return {frustum:null,update(camera,world) {
    // Stereo has multiple frusta. Keep all data there and for previews
    // without a camera, including when switching from a filtered view.
    if(!camera?.projectionMatrix || !camera.matrixWorldInverse || !world || camera.isArrayCamera) {
      const changed=!!this.frustum;
      this.frustum=null;
      return changed;
    }
    projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(world);
    if(this.frustum && coordinates===camera.coordinateSystem && previous.equals(projection))return false;
    previous.copy(projection);
    coordinates=camera.coordinateSystem;
    this.frustum=planes.setFromProjectionMatrix(projection,coordinates);
    return true;
  }};
}

// Terrace and roof batches each span several storeys. Their usual bounding
// spheres can touch the board camera even if the entire stand is behind it.
// Each static quad owns four consecutive positions and six indices. Clip
// only whole runs at the ends so the original one-draw batch, face order,
// sightline visibility flags and immutable GPU buffers remain intact.
export function createBowlVisibility(T,meshes) {
  const view=localView(T);
  const quads=24, indices=quads*6, components=quads*4*3;
  const spans=meshes.map(({geometry})=>{
    const xyz=geometry.attributes.position.array;
    const bounds=new T.Box3(), runs=[];
    for(let i=0;i<xyz.length;i+=components) {
      const run=new T.Box3().setFromArray(xyz.subarray(i,i+components)).expandByScalar(.001);
      bounds.union(run);
      runs.push(run);
    }
    return {geometry,bounds,runs};
  });
  return (camera,world)=>{
    if(!view.update(camera,world))return;
    const {frustum}=view;
    for(const {geometry,bounds,runs} of spans) {
      if(!frustum) {
        geometry.setDrawRange(0,Infinity);
        continue;
      }
      if(!frustum.intersectsBox(bounds)) {
        geometry.setDrawRange(0,0);
        continue;
      }
      let first=0, end=runs.length;
      while(first<end && !frustum.intersectsBox(runs[first]))first++;
      while(end>first && !frustum.intersectsBox(runs[end-1]))end--;
      const start=Math.min(first*indices,geometry.index.count);
      geometry.setDrawRange(start,Math.min(end*indices,geometry.index.count)-start);
    }
  };
}

// Compact the visible seats into the leading slots of the existing
// InstancedMesh. Keep immutable placement and outfit data indexed by seat.
// Moving the camera must never cause a fan to change clothes or reset pose.
export function createAudienceVisibility(T, seats, unit, mesh, palette) {
  const view=localView(T);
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

  function select(camera,world) {
    if(!view.update(camera,world))return false;
    const {frustum}=view;
    let changed=false, count=0;
    for(let i=0;i<boxes.length;i++) {
      if(frustum && !frustum.intersectsBox(boxes[i]))continue;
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
