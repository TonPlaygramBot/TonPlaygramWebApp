import {Box3, DynamicDrawUsage, Frustum, Matrix4, Vector3, type Camera, type Mesh} from 'three';
import {cityAltitude} from '../../tirana-east/cityTerrain.mjs';

// Consecutive triangles in the river and window batches already follow
// frontage / channel order. Retain their exact winding, seams and ordering.
const PAGE = 96 * 3;
const identity = new Matrix4();

function prepare(mesh:Mesh) {
  const geometry=mesh.geometry, index=geometry.index, p=geometry.getAttribute('position');
  const full=geometry.drawRange.count;
  if(!index || !p || index.count<PAGE*2 || geometry.groups.length || mesh.castShadow ||
      geometry.drawRange.start!==0 || (full!==Infinity && full!==index.count))return;
  // Only world-space, rigid, non-casting batches owned by the city renderer.
  mesh.updateWorldMatrix(true,false);
  if(!mesh.matrixWorld.equals(identity))return;
  const original=index.array;
  if(!(original instanceof Uint16Array || original instanceof Uint32Array))return;
  const point=new Vector3(), bounds:Box3[]=[];
  // Include the same DEM lift used in CityRelief. The camera's datum changes
  // later. A page that crosses a tile boundary owns all its vertices.
  const y=new Float32Array(p.count);
  for(let i=0;i<p.count;i++)y[i]=p.getY(i)+cityAltitude(p.getX(i),p.getZ(i));
  for(let start=0;start<index.count;start+=PAGE){
    const box=new Box3(),end=Math.min(start+PAGE,index.count);
    for(let i=start;i<end;i++){
      const v=original[i];
      box.expandByPoint(point.set(p.getX(v),y[v],p.getZ(v)));
    }
    bounds.push(box.expandByScalar(1)); // margins for precision and animated water
  }
  // One dynamic index per existing mesh. No extra draw per visible sector.
  const packed=original.slice(), visible=new Uint8Array(bounds.length);
  index.setUsage(DynamicDrawUsage);
  let used=0, active=false;
  return {
    select(frustum:Frustum){
      if(!mesh.visible || mesh.geometry!==geometry || geometry.index!==index)return;
      let changed=false;
      for(let i=0;i<bounds.length;i++){
        const bit=frustum.intersectsBox(bounds[i])?1:0;
        if(bit!==visible[i]){changed=true;visible[i]=bit;}
      }
      if(changed){
        used=0;
        for(let i=0;i<visible.length;i++){
          if(!visible[i])continue;
          const end=Math.min((i+1)*PAGE,index.count);
          for(let j=i*PAGE;j<end;j++)packed[used++]=original[j];
        }
        if(used){
          index.clearUpdateRanges();
          index.addUpdateRange(0,used);
          index.needsUpdate=true;
        }
      }
      active=true;
      if(!used){mesh.visible=false;return;}
      index.array=packed;
      geometry.setDrawRange(0,used);
    },
    restore(){
      if(!active)return;
      active=false;
      mesh.visible=true;
      index.array=original;
      geometry.setDrawRange(0,full);
    }
  };
}

/** Scoped to a single Career draw. Raycasts and gameplay always see all
 * triangles. No other pass or scene uses the transient index selection. */
export class StaticCityView {
  private readonly projection=new Matrix4();
  private readonly datum=new Matrix4();
  private readonly frustum=new Frustum();
  private readonly batches:NonNullable<ReturnType<typeof prepare>>[]=[];
  private readonly pending:Mesh[]=[];
  add(mesh:Mesh){ this.pending.push(mesh); }
  // The museum and Eyes replacements swap the pane geometry and trim its
  // index. Never retain the pre-replacement pages or restore removed panes.
  prepareBatches(){
    for(const mesh of this.pending){
      const batch=prepare(mesh);
      if(batch)this.batches.push(batch);
    }
    this.pending.length=0;
  }
  select(camera:Camera){
    if(this.pending.length)this.prepareBatches();
    camera.updateWorldMatrix(true,false);
    const m=camera.matrixWorld.elements;
    this.datum.makeTranslation(0,-cityAltitude(m[12],m[14]),0);
    this.projection.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(this.datum);
    this.frustum.setFromProjectionMatrix(this.projection);
    for(const batch of this.batches)batch.select(this.frustum);
  }
  restore(){
    for(const batch of this.batches)batch.restore();
  }
}
