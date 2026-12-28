import * as T from 'three';

/** A small scenic background effect, not a source of fire or gameplay
 * hazards. No objects are ignited and nothing enters a navigation grid.
 * Single reusable alpha texture with a fixed six-sprite budget. */
export class SquareFlagHaze {
 readonly group=new T.Group();
 private readonly texture:T.CanvasTexture;
 private readonly puffs:T.Sprite[]=[];
 constructor(){
  this.group.name='Fictional civic display · theatre haze';
  const canvas=document.createElement('canvas');canvas.width=128;canvas.height=128;
  const ctx=canvas.getContext('2d')!;
  const blobs=[[64,65,57],[35,70,28],[85,43,35],[90,90,30],[48,32,23]];
  for(const [x,y,r] of blobs){
   const g=ctx.createRadialGradient(x,y,0,x,y,r);
   g.addColorStop(0,'rgba(190,193,198,0.37)');
   g.addColorStop(.48,'rgba(150,155,161,0.2)');
   g.addColorStop(1,'rgba(124,130,138,0)');
   ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  this.texture=new T.CanvasTexture(canvas);this.texture.colorSpace=T.SRGBColorSpace;
  for(let i=0;i<6;i++){
   const sprite=new T.Sprite(new T.SpriteMaterial({map:this.texture,color:0x9fadb7,transparent:true,depthWrite:false,opacity:.3}));
   sprite.name='Scenic haze';this.puffs.push(sprite);this.group.add(sprite);
  }
 }
 update(time:number,calm:boolean){
  const clock=calm?0:Math.max(0,Number.isFinite(time)?time:0);
  for(let i=0;i<this.puffs.length;i++){
   const a=(clock*.085+i*.167)%1, p=this.puffs[i];
   const s=2.4+2.8*a;
   p.position.set((i%3-1)*.85+Math.sin(i+clock*.22)*.22,2.15+a*4.25,1.7+(i%2)*.5);
   p.scale.set(s,s*.86,1);
   p.material.opacity=.19*Math.sin(Math.PI*a)+.035;
  }
 }
 dispose(){this.group.removeFromParent();for(const p of this.puffs)p.material.dispose();this.texture.dispose();this.group.clear();}
}
