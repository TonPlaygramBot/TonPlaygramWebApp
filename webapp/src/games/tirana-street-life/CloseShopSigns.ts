import * as T from 'three';
import type {ShopFace} from './ReviewedShopFinish';

const rows=4;
type Face = ShopFace & {brand?:string;poster?:string;todiMark?:string};
type Candidate = {index:number;face:Face;distance:number};

/** A small working set of locally typeset boards. Keep the original atlas
 * on every instance for oblique views, missing artwork and distant streets. */
export class CloseShopSigns {
  readonly row:T.InstancedBufferAttribute;
  readonly texture:{value:T.CanvasTexture|null}={value:null};
  private readonly candidates:Candidate[]=[];
  private readonly ids:number[]=Array(rows).fill(-1);
  private ctx?:CanvasRenderingContext2D|null;

  constructor(capacity:number){
    this.row=new T.InstancedBufferAttribute(new Float32Array(capacity),1).setUsage(T.DynamicDrawUsage);
  }

  begin(){
    this.candidates.length=0;
    this.row.array.fill(0);
  }

  consider(index:number,face:Face,distance:number){
    // Preserve physical timetables, paired maps and authored special signs.
    if(distance>13 || face.atlas===undefined || face.poster || face.platform ||
       face.diagramX!==undefined || face.caption==='LINJAT' || face.westMark ||
       face.busMark || face.todiMark || face.s[0]<1.1 || !face.text) return;
    this.candidates.push({index,face,distance});
  }

  finish(paint:(ctx:CanvasRenderingContext2D,face:Face)=>boolean){
    if(!this.candidates.length || this.ctx===null)return;
    if(!this.ctx){
      const canvas=document.createElement('canvas');
      canvas.width=512;canvas.height=96*rows;
      this.ctx=canvas.getContext('2d');
      if(!this.ctx)return;
      const tex=this.texture.value=new T.CanvasTexture(canvas);
      tex.name='Tirana · nearby shop lettering';
      tex.colorSpace=T.SRGBColorSpace;
      tex.anisotropy=2;
    }
    const ctx=this.ctx;
    const selected:number[]=[];
    this.candidates.sort((a,b)=>a.distance-b.distance);
    for(const {face} of this.candidates){
      if(!selected.includes(face.atlas!))selected.push(face.atlas!);
      if(selected.length===rows)break;
    }
    let changed=false;
    for(const {index,face} of this.candidates){
      const id=face.atlas!;
      if(!selected.includes(id))continue;
      let slot=this.ids.indexOf(id);
      if(slot<0){
        slot=this.ids.findIndex(key=>!selected.includes(key));
        ctx.save();
        ctx.translate(0,slot*96);
        ctx.scale(2,2);
        ctx.beginPath();ctx.rect(0,0,256,48);ctx.clip();
        const painted=paint(ctx,face);
        ctx.restore();
        if(!painted)continue;
        this.ids[slot]=id;
        changed=true;
      }
      this.row.setX(index,slot+1);
    }
    if(changed)this.texture.value!.needsUpdate=true;
  }

  dispose(){
    this.texture.value?.dispose();
    this.texture.value=null;
    this.ctx=null;
    this.candidates.length=0;
  }
}
