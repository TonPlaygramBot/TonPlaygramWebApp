import {Matrix4, type InstancedMesh} from 'three';
import type {FacadeBay} from './facadeCore.mjs';

/** One family of parts, all sharing a nearest-first order. The layer caches
 * each bay after resolving its final elevation. Moving the viewer can change
 * the order or the selected subset, but an existing bay's pose is constant.
 * Replacing the baked kit creates a fresh batch with its own local offsets. */
export class FacadeMatrices {
  private readonly slots:FacadeBay[]=[];
  private readonly composed=new Matrix4();
  private first=Infinity;
  private end=0;
  count=0;
  constructor(readonly parts:InstancedMesh[], private readonly offsets?:Matrix4[]){
    // Three allocates a new GPU buffer with bufferData, which consumes the
    // full array but leaves updateRanges intact. Drop that first range too.
    for(const mesh of parts){
      const matrix=mesh.instanceMatrix;
      const previous=matrix.onUploadCallback;
      matrix.onUpload(()=>{
        matrix.clearUpdateRanges();
        matrix.onUpload(previous);
        previous.call(matrix);
      });
    }
  }

  add(bay:FacadeBay, transform:Matrix4){
    const i=this.count++;
    if(this.slots[i]===bay)return;
    this.slots[i]=bay;
    this.first=Math.min(this.first,i);
    this.end=i+1;
    for(let part=0;part<this.parts.length;part++){
      const local=this.offsets?.[part];
      this.parts[part].setMatrixAt(i,local?this.composed.multiplyMatrices(transform,local):transform);
    }
  }

  flush(){
    this.slots.length=this.count;
    for(const mesh of this.parts){
      mesh.count=this.count;
      mesh.visible=this.count>0;
      if(!this.end)continue;
      // Three clears ranges only after upload. Another simulation update
      // before that draw must carry pending slots forward. A single span
      // bounds bufferSubData calls even while turning through a dense block.
      const matrix=mesh.instanceMatrix;
      let first=this.first*matrix.itemSize,end=this.end*matrix.itemSize;
      for(const range of matrix.updateRanges){
        first=Math.min(first,range.start);
        end=Math.max(end,range.start+range.count);
      }
      matrix.clearUpdateRanges();
      matrix.addUpdateRange(first,Math.min(end,this.count*matrix.itemSize)-first);
      matrix.needsUpdate=true;
    }
    this.count=this.end=0;
    this.first=Infinity;
  }
}
