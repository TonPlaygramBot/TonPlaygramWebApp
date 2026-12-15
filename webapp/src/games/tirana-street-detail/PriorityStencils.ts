import {paintDepth} from './paintJoins.mjs';
import * as T from 'three';
import type {Decal} from './roadDetailCore.mjs';

export const crossingKey=(p:Decal)=>p.node??p.evidence??p;
export const signalPaint=['crossing-bed','zebra','stop'];

// Group once at load, including race cuts. A grazing barrier invalidates the
// whole crossing, even if it touches only the final stripe in the array.
export function paintBatches(paint:readonly Decal[],skip:readonly string[],
  blocked?:(x:number,z:number,pad:number)=>boolean){
  const groups=new Map<string,Decal[]>(),excluded=new Set<ReturnType<typeof crossingKey>>();
  const excludedSignals=new Set<string|number>();
  for(const p of paint){
    const run=p.kind==='way-zebra'||p.kind==='node-zebra'||p.kind==='marked-walk';
    if(run&&p.node==null)continue;
    const kind=run?'mapped-zebra':p.kind==='stop-stencil'&&p.w>4?'stop-wide':p.kind;
    if(skip.includes(kind))continue;
    if(blocked?.(p.x,p.z,Math.hypot(p.w,paintDepth(p))/2)){
      if(kind==='mapped-zebra')excluded.add(crossingKey(p));
      if(p.signal!=null)excludedSignals.add(p.signal);
      continue;
    }
    let batch=groups.get(kind);
    if(!batch)groups.set(kind,batch=[]);
    batch.push(p);
  }
  const bars=groups.get('mapped-zebra');
  if(bars&&excluded.size)groups.set('mapped-zebra',bars.filter(p=>!excluded.has(crossingKey(p))));
  if(excludedSignals.size)for(const kind of signalPaint){
    const parts=groups.get(kind);
    if(parts)groups.set(kind,parts.filter(p=>p.signal==null||!excludedSignals.has(p.signal)));
  }
  return groups;
}

// Local lettering, independent of device fonts. The top of the canvas is
// downstream on the ground plane. Keep a normal-size word on a wider arm
// while the limit line still spans the full width of the approach.
export function priorityTexture(kind:string){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=384;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  ctx.fillStyle=ctx.strokeStyle='#ffffff';
  if(kind==='yield-stencil'){
    for(let i=0;i<5;i++)ctx.fillRect(1+i*53,4,42,33);
    ctx.lineWidth=15;
    ctx.beginPath();ctx.moveTo(26,104);ctx.lineTo(230,104);ctx.lineTo(128,342);
    ctx.closePath();ctx.stroke();
  }else{
    ctx.fillRect(1,4,254,33);
    const width=kind==='stop-wide'?116:228;
    ctx.translate((256-width)/2,100);ctx.scale(width/230,1);
    ctx.lineWidth=14;ctx.lineJoin='bevel';
    for(const line of [
      [46,56,46,17,36,7,17,7,7,17,7,98,46,147,46,233,36,243,17,243,7,233,7,194],
      [59,7,111,7],[85,7,85,250],
      [137,7,157,7,167,17,167,233,157,243,137,243,127,233,127,17,137,7],
      [187,250,187,7,217,7,226,16,226,115,217,124,187,124]
    ]){
      ctx.beginPath();ctx.moveTo(line[0],line[1]);
      for(let i=2;i<line.length;i+=2)ctx.lineTo(line[i],line[i+1]);
      ctx.stroke();
    }
  }
  const map=new T.CanvasTexture(canvas);
  map.name='Tirana approach paint '+kind;
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
}
