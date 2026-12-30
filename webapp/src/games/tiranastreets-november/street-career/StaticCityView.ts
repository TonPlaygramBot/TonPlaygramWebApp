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

// Same support point as Frustum.intersectsBox. Keep leaf bounds contiguous
// and test the plane which rejected the page last time first. A moving
// camera still gets an exact test against its current planes on every draw.
function rejection(frustum:Frustum,bounds:Float64Array,offset:number,first:number){
  const planes=frustum.planes;
  let plane=first;
  for(let j=0;j<6;j++){
    const p=planes[plane],n=p.normal;
    if(n.x*bounds[offset+(n.x>=0?3:0)]+n.y*bounds[offset+(n.y>=0?4:1)]+
       n.z*bounds[offset+(n.z>=0?5:2)]+p.constant<0)return plane;
    if(++plane===6)plane=0;
  }
  return -1;
}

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
  const pages=Math.ceil(index.count/page);
  const bounds=new Float64Array(pages*6), lastPlane=new Uint8Array(pages);
  const blocks:Box3[]=[];
  const box=new Box3();
  // Zero-copy views into the immutable source. Reuse them across frames.
  const ranges:(Uint16Array | Uint32Array)[]=[];
  // Include the same DEM lift used in CityRelief. The camera's datum changes
  // later. A page that crosses a tile boundary owns all its vertices.
  // Read each index once. Retain the two most recent elevations for
  // vertical pairs of wall vertices and the shared diagonal of each quad.
  // Repeated vertices only need to contribute to each leaf once. A
  // fixed scratch table is enough: collisions just re-test a vertex.
  const seen=new Uint32Array(256);
  let x0=NaN,z0=NaN,h0=0,x1=NaN,z1=NaN,h1=0;
  for(let start=0,iPage=0;start<index.count;start+=page,iPage++){
    const end=Math.min(start+page,index.count);
    seen.fill(0);
    ranges.push(original.subarray(start,end));
    let left=Infinity,bottom=Infinity,near=Infinity,right=-Infinity,top=-Infinity,far=-Infinity;
    for(let i=start;i<end;i++){
      const v=original[i], slot=v&255;
      if(seen[slot]===v+1)continue;
      seen[slot]=v+1;
      const x=p.getX(v),z=p.getZ(v);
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
    // Keep the one metre allowance for precision and animated water.
    box.min.set(left-1,bottom-1,near-1);
    box.max.set(right+1,top+1,far+1);
    box.min.toArray(bounds,iPage*6);
    box.max.toArray(bounds,iPage*6+3);
    if(iPage%PAGES_PER_BLOCK===0)blocks.push(new Box3());
    blocks[blocks.length-1].union(box);
  }
  // One bit per page in a block. Zero represents an entirely hidden block.
  const visibility=new Uint8Array(blocks.length);
  // One dynamic index per existing mesh. No extra draw per visible sector.
  const packed=original.slice();
  const offsets=new Uint32Array(blocks.length+1);
  index.setUsage(DynamicDrawUsage);
  const positions='data' in p?p.data:p;
  const positionVersion=positions.version;
  let used=0, active=false, selected=-1, indexVersion=index.version, retired=false;
  // Restoring the JS index in finally does not restore the WebGL buffer.
  // Keep track of the last data requested for upload across quality changes.
  let cropped=false;
  const upload=(end:number,start=0)=>{
    // Three consumes ranges only when the mesh reaches a draw. Preserve
    // pending edits if a previous selection was skipped by the renderer.
    if(start || end<used){
      for(const pending of index.updateRanges){
        start=Math.min(start,pending.start);
        end=Math.max(end,Math.min(used,pending.start+pending.count));
      }
    }
    index.clearUpdateRanges();
    index.addUpdateRange(start,end-start);
    index.needsUpdate=true;
    indexVersion=index.version;
  };
  const update=(frustum:Frustum)=>{
    let next=0, changedStart=Infinity, changedEnd=0;
    for(let b=0;b<blocks.length;b++){
      let mask=0;
      if(frustum.intersectsBox(blocks[b])){
        const first=b*PAGES_PER_BLOCK,end=Math.min(first+PAGES_PER_BLOCK,pages);
        for(let i=first;i<end;i++){
          const plane=rejection(frustum,bounds,i*6,lastPlane[i]);
          if(plane<0)mask|=1<<(i-first);
          else lastPlane[i]=plane;
        }
      }
      // A block is reusable once its offset and mask match again, even
      // if earlier blocks swapped pages. Read the old end before writing
      // the next offset. Dropping a suffix only shortens the draw range.
      const aligned=next===offsets[b], previous=visibility[b];
      if(aligned && mask===previous){
        next=offsets[b+1];
        continue;
      }
      offsets[b]=next;
      visibility[b]=mask;
      if(!mask)continue;
      // The last page can be short, so advance by actual range lengths.
      const firstChange=aligned ? (mask^previous)&-(mask^previous) : 1;
      while(mask){
        const flag=mask&-mask;
        const range=ranges[b*PAGES_PER_BLOCK+31-Math.clz32(flag)];
        if(flag>=firstChange){
          changedStart=Math.min(changedStart,next);
          packed.set(range,next);
          changedEnd=next+range.length;
        }
        next+=range.length;
        mask&=mask-1;
      }
    }
    offsets[blocks.length]=used=next;
    if(cropped && changedEnd)upload(changedEnd,changedStart);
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
  // Optional Career-only, non-shadow-casting decorations. Use the exact
  // post-camera, terrain-adjusted frustum of the street meshes.
  overhead?:{selectView(frustum:Frustum):void};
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
    this.overhead?.selectView(this.frustum);
    for(const batch of this.batches)batch.select(this.frustum,this.revision,shadows);
  }
  restore(){
    for(const batch of this.batches)batch.restore();
  }
}
