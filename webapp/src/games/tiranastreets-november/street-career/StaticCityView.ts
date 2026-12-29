import {Box3, DynamicDrawUsage, Frustum, Matrix4, Vector3, type Camera, type Mesh} from 'three';
import {cityAltitude} from '../../tirana-east/cityTerrain.mjs';

// Consecutive triangles in the river and window batches already follow
// frontage / channel order. Retain their exact winding, seams and ordering.
const PAGE = 96 * 3;
const PAGES_PER_BLOCK = 8;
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
  // Adjacent pages follow the same waterway or frontage. A conservative
  // union can reject the whole run without changing a single visible page.
  const blocks:Box3[]=[];
  if(bounds.length>=PAGES_PER_BLOCK*2){
    for(let first=0;first<bounds.length;first+=PAGES_PER_BLOCK){
      const box=new Box3(),end=Math.min(first+PAGES_PER_BLOCK,bounds.length);
      for(let i=first;i<end;i++)box.union(bounds[i]);
      blocks.push(box);
    }
  }
  const inView=new Uint8Array(blocks.length);
  // One dynamic index per existing mesh. No extra draw per visible sector.
  const packed=original.slice(), visible=new Uint8Array(bounds.length);
  index.setUsage(DynamicDrawUsage);
  const positions='data' in p?p.data:p;
  const positionVersion=positions.version;
  let used=0, active=false, selected=-1, indexVersion=index.version, retired=false;
  const update=(frustum:Frustum)=>{
    let changed=false;
    for(let first=0,b=0;first<bounds.length;first+=PAGES_PER_BLOCK,b++){
      const outside=blocks.length>0 && !frustum.intersectsBox(blocks[b]);
      // On exit, clear any pages left over from the previous view once.
      if(outside && !inView[b])continue;
      if(blocks.length)inView[b]=outside?0:1;
      const end=Math.min(first+PAGES_PER_BLOCK,bounds.length);
      for(let i=first;i<end;i++){
        const bit=!outside && frustum.intersectsBox(bounds[i])?1:0;
        if(bit!==visible[i]){changed=true;visible[i]=bit;}
      }
    }
    if(!changed)return;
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
      indexVersion=index.version;
    }
  };
  return {
    select(frustum:Frustum,revision:number){
      if(retired)return;
      if(!mesh.visible || mesh.geometry!==geometry || geometry.index!==index){
        selected=-1;
        return;
      }
      if(geometry.getAttribute('position')!==p || positions.version!==positionVersion ||
          index.array!==original || index.version!==indexVersion){
        // If a static batch becomes dynamic, its prepared bounds no longer
        // apply. Restore the full GPU index too, even after a cropped draw.
        retired=true;
        index.clearUpdateRanges();
        index.needsUpdate=true;
        return;
      }
      if(selected!==revision){
        update(frustum);
        selected=revision;
      }
      // restore() gives gameplay its original index after every draw. Even
      // on an exact camera hit we must reapply the temporary selection.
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
  private readonly previous=new Matrix4();
  private revision=0;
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
    // Include both the lens and terrain datum. Never quantize a small move.
    if(!this.revision || !this.projection.equals(this.previous)){
      this.previous.copy(this.projection);
      this.frustum.setFromProjectionMatrix(this.projection);
      this.revision++;
    }
    for(const batch of this.batches)batch.select(this.frustum,this.revision);
  }
  restore(){
    for(const batch of this.batches)batch.restore();
  }
}
