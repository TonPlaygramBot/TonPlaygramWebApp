import {Box3, DynamicDrawUsage, Frustum, Matrix4, type Camera, type Mesh} from 'three';
import {cityAltitude} from '../../tirana-east/cityTerrain.mjs';

// Consecutive triangles in the river and window batches already follow
// frontage / channel order. Retain their exact winding, seams and ordering.
// Only the static window, wall and paint batches opt into finer ranges.
// A long river run still benefits from the original 96-triangle page.
type Role = 'channel' | 'glass' | 'paint' | 'shell';
const pageSize = {channel:96, glass:24, paint:8, shell:12};
const PAGES_PER_BLOCK = 8;
const identity = new Matrix4();

function prepare(mesh:Mesh, role:Role) {
  const page = pageSize[role]*3;
  const geometry=mesh.geometry, index=geometry.index, p=geometry.getAttribute('position');
  const full=geometry.drawRange.count;
  if(!index || !p || index.count<page*2 || geometry.groups.length || (mesh.castShadow && role!=='shell') ||
      geometry.drawRange.start!==0 || (full!==Infinity && full!==index.count))return;
  // Only rigid world-space batches. Shadow casters have a full-index path below.
  mesh.updateWorldMatrix(true,false);
  if(!mesh.matrixWorld.equals(identity))return;
  const original=index.array;
  if(!(original instanceof Uint16Array || original instanceof Uint32Array))return;
  const bounds:Box3[]=[];
  // Include the same DEM lift used in CityRelief. The camera's datum changes
  // later. A page that crosses a tile boundary owns all its vertices.
  // Read each index once. Retain the two most recent elevations for
  // vertical pairs of wall vertices and the shared diagonal of each quad.
  let x0=NaN,z0=NaN,h0=0,x1=NaN,z1=NaN,h1=0;
  for(let start=0;start<index.count;start+=page){
    const box=new Box3(),end=Math.min(start+page,index.count);
    let left=Infinity,bottom=Infinity,near=Infinity,right=-Infinity,top=-Infinity,far=-Infinity;
    for(let i=start;i<end;i++){
      const v=original[i],x=p.getX(v),z=p.getZ(v);
      if(x!==x0||z!==z0){
        const h=x===x1&&z===z1?h1:cityAltitude(x,z);
        x1=x0;z1=z0;h1=h0;
        x0=x;z0=z;h0=h;
      }
      const y=p.getY(v)+h0;
      left=Math.min(left,x);right=Math.max(right,x);
      bottom=Math.min(bottom,y);top=Math.max(top,y);
      near=Math.min(near,z);far=Math.max(far,z);
    }
    box.min.set(left-1,bottom-1,near-1);
    box.max.set(right+1,top+1,far+1);
    bounds.push(box); // margins for precision and animated water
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
  // Restoring the JS index in finally does not restore the WebGL buffer.
  // Keep track of the last data requested for upload across quality changes.
  let cropped=false;
  const upload=(count:number)=>{
    index.clearUpdateRanges();
    index.addUpdateRange(0,count);
    index.needsUpdate=true;
    indexVersion=index.version;
  };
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
      const end=Math.min((i+1)*page,index.count);
      for(let j=i*page;j<end;j++)packed[used++]=original[j];
    }
    if(used) { upload(used); cropped=true; }
  };
  return {
    select(frustum:Frustum,revision:number,shadows:boolean){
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
      // Off-camera buildings can still cast into the frame. On profiles
      // with real shadows always draw the original shell in both passes.
      if(mesh.castShadow && shadows){
        if(cropped){upload(index.count);cropped=false;}
        return;
      }
      if(selected!==revision){
        update(frustum);
        selected=revision;
      }
      if(used && !cropped){upload(used);cropped=true;}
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
  private readonly pending:{mesh:Mesh;role:Role}[]=[];
  add(mesh:Mesh,role:Role='channel'){ this.pending.push({mesh,role}); }
  // The museum and Eyes replacements swap the pane geometry and trim its
  // index. Never retain the pre-replacement pages or restore removed panes.
  prepareBatches(){
    for(const {mesh,role} of this.pending){
      const batch=prepare(mesh,role);
      if(batch)this.batches.push(batch);
    }
    this.pending.length=0;
  }
  select(camera:Camera,shadows=true){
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
    for(const batch of this.batches)batch.select(this.frustum,this.revision,shadows);
  }
  restore(){
    for(const batch of this.batches)batch.restore();
  }
}
