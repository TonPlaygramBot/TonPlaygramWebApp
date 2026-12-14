import * as T from 'three';
import type {Car} from '../shared/engine.mjs';
import {busVisit} from '../shared/streetTransit.mjs';

/** One shared front / pavement display per visible bus. Textures are refreshed
 * only when the bus changes service or a new stop is announced. */
export class TransitDisplay {
  private readonly panel=new T.PlaneGeometry(1.97,.31);
  private readonly canvas=document.createElement('canvas');
  private readonly texture=new T.CanvasTexture(this.canvas);
  private readonly pixels=new T.MeshBasicMaterial({map:this.texture,toneMapped:false});
  private readonly strip=new T.BoxGeometry(.025,.064,1.21);
  private readonly light=new T.MeshBasicMaterial({toneMapped:false});
  private last='';
  constructor(root:T.Group,rear?:T.Object3D){
    this.canvas.width=384;this.canvas.height=60;
    this.texture.colorSpace=T.SRGBColorSpace;
    const front=new T.Mesh(this.panel,this.pixels),side=front.clone();
    front.name='Route · front';front.position.set(0,2.875,-9.117);front.rotation.y=Math.PI;
    side.name='Route · curb';side.position.set(1.3,2.875,-5.15);side.rotation.y=Math.PI/2;
    root.add(front,side);
    for(const [parent,z] of [[root,-7.45],[root,-.15],[rear,5.2]] as const){
      if(!parent)continue;
      const lamp=new T.Mesh(this.strip,this.light);
      lamp.name='Door status';lamp.position.set(1.31,2.87,z);parent.add(lamp);
    }
  }
  update(bus:Car,time:number){
    const phase=busVisit(bus,time);
    // A bus may enter the camera after its doors open, or be reused after
    // a restart. The simulation owns the platform name for the entire visit.
    const station=phase==='approach'?bus.stopTarget?.name:
      phase==='open'||phase==='opening'||phase==='closing'?bus.berthedAt:undefined;
    const text=(station||bus.routeName||'Tiranë').toUpperCase();
    if(text!==this.last){
      const ctx=this.canvas.getContext('2d');
      if(ctx){
        ctx.fillStyle='#0a141b';ctx.fillRect(0,0,384,60);
        ctx.fillStyle='#ffb233';ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.font='bold 43px sans-serif';ctx.fillText(text,192,33,366);
        ctx.fillStyle='rgba(10,20,27,.45)';
        for(let i=0;i<60;i+=4)ctx.fillRect(0,i,384,1);
        for(let i=0;i<384;i+=4)ctx.fillRect(i,0,1,60);
        this.texture.needsUpdate=true;
      }
      this.last=text;
    }
    this.light.color.setHex(phase==='open'?0x67ec99:phase==='closing'||phase==='opening'?0xffad35:0x1b2532);
    return phase==='opening'||phase==='open';
  }
  dispose(){
    this.panel.dispose();this.strip.dispose();this.light.dispose();this.texture.dispose();this.pixels.dispose();
  }
}
