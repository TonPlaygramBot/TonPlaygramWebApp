import type {BufferAttribute,InstancedMesh} from 'three';
import type {StreetPart} from './streetModels.mjs';

type BatchSource={parts:StreetPart[];trim?:StreetPart[]};

// The nearest selection can change every tick. Size for the worst possible
// selection of each primitive, even if those shops are on opposite sides of
// town. Close-up trim has its own allowance, independent of primary frames.
function largestSum(counts:number[],limit:number){
 let total=0;
 for(let n=counts.length-1;n>0&&limit>0;n--){
  if(!counts[n])continue;
  const used=Math.min(counts[n],limit);
  total+=used*n;
  limit-=used;
 }
 return total;
}
function population(models:BatchSource[],limit:number){
 const histogram=new Map<string,number[]>();
 const trim:number[]=[];
 for(const model of models){
  const counts=new Map<string,number>();
  for(const p of model.parts){
   if(p.surface===undefined)counts.set(p.shape,(counts.get(p.shape)??0)+1);
  }
  for(const [shape,n] of counts){
   const bins=histogram.get(shape)??[];
   bins[n]=(bins[n]??0)+1;
   histogram.set(shape,bins);
  }
  const n=model.trim?.length??0;
  if(n)trim[n]=(trim[n]??0)+1;
 }
 return {shape:(key:string)=>largestSum(histogram.get(key)??[],limit),trim};
}

export function retailCapacity(models:BatchSource[],arterial:BatchSource[],labelsOnly:boolean){
 const base=population(models,labelsOnly?48:96);
 const extra=population(arterial,12);
 // Trims draw into the box batch regardless of what the base geometry uses.
 const trims=base.trim.slice();
 extra.trim.forEach((count,n)=>{trims[n]=(trims[n]??0)+count;});
 const close=largestSum(trims,14);
 return (shape:string,legacyLimit:number)=>Math.max(1,Math.min(legacyLimit,
   base.shape(shape)+extra.shape(shape)+(shape==='box'?close:0)));
}

function activeRange(attribute:BufferAttribute,count:number){
 // A second update may run before Three has rendered the last one.
 // Every batch rebuilds a contiguous prefix, so only the last range matters.
 attribute.clearUpdateRanges();
 if(!count)return;
 attribute.addUpdateRange(0,count*attribute.itemSize);
 attribute.needsUpdate=true;
}

export function uploadRetailBatch(mesh:InstancedMesh,...fields:BufferAttribute[]){
 mesh.visible=mesh.count>0;
 activeRange(mesh.instanceMatrix,mesh.count);
 if(mesh.instanceColor)activeRange(mesh.instanceColor,mesh.count);
 for(const field of fields)activeRange(field,mesh.count);
}

// The street selection runs at 5 Hz even for a stationary camera (shutters,
// clocks and animation continue). Keep only the active prefix per attribute.
// An unchanged version leaves any pending upload in Three intact.
export class RetailChanges {
 private readonly seen=new WeakMap<BufferAttribute,{count:number;data:Float32Array}>();

 private upload(field:BufferAttribute,count:number) {
  const length=count*field.itemSize;
  const values=field.array;
  let last=this.seen.get(field);
  if(!length || !(values instanceof Float32Array)){
   if(last)last.count=0;
   activeRange(field,count);
   return;
  }
  if(last && last.count===length){
   let i=0;
   while(i<length && last.data[i]===values[i])i++;
   if(i===length)return;
  }
  if(!last||last.data.length<length){
   // Geometric growth avoids allocating for every new shop on approach.
   const capacity=Math.min(values.length,Math.max(length,(last?.data.length??0)*2));
   last={count:0,data:new Float32Array(capacity)};
   this.seen.set(field,last);
  }
  last.data.set(values.subarray(0,length));
  last.count=length;
  activeRange(field,count);
 }

 commit(mesh:InstancedMesh,...fields:BufferAttribute[]) {
  mesh.visible=mesh.count>0;
  this.upload(mesh.instanceMatrix,mesh.count);
  if(mesh.instanceColor)this.upload(mesh.instanceColor,mesh.count);
  for(const field of fields)this.upload(field,mesh.count);
 }
}
