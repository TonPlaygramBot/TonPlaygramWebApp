import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {TPG_ICON} from '../../shared/arenaGraphics.js';
import {pyramidConcreteUV} from '../../tirana-landmarks/PyramidConcrete';
import {STEPS} from './pyramidWalk.mjs';

type Anchor={x:number;z:number;groundY:number;yaw:number};

/** Career fixtures on the mapped shell. No changes to the racing landmark,
 * no point lights and no per-frame texture uploads. */
export class PyramidCrown {
  readonly group=new T.Group();
  private rotor=new T.Group();
  private enamel=new T.MeshStandardMaterial({color:0xffffff,roughness:.55,emissive:0xffffff});
  private rim=new T.MeshStandardMaterial({color:0x162735,metalness:.62,roughness:.33,emissive:0x29b9ac});
  private stone=new T.MeshStandardMaterial({color:0xe1dfd4,roughness:.91});
  private triangles=new Set<T.BufferGeometry>();
  private image?:HTMLImageElement;

  constructor(anchor:Anchor,concrete?:T.Texture) {
    this.group.name='Career · Piramida';
    this.group.position.set(anchor.x,anchor.groundY,anchor.z);
    this.group.rotation.y=anchor.yaw;
    const place=(parent:T.Group,geometry:T.BufferGeometry,m:T.Material,x:number,y:number,z:number)=>{
      this.triangles.add(geometry);
      const mesh=new T.Mesh(geometry,m);
      mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);
      return mesh;
    };
    const lips:T.BufferGeometry[]=[];
    for(let side=0;side<8;side++){
      // The eastern slope is the slide. The SE landing has a kiosk.
      if(side===2)continue;
      const yaw=side*Math.PI/4, diagonal=side%2?Math.SQRT2:1,width=side%2?3.1:5.7;
      STEPS.forEach(({radius,y,cap},i)=>{
        if(!cap && i!==0)return;
        const next=STEPS[i+1]?.radius??7.5;
        const depth=(radius-next)*diagonal;
        const h=i===0 ? .2 : y-STEPS[i-1].y+.04;
        lips.push(new T.BoxGeometry(width,h,depth).translate(0,y-h/2,radius*diagonal-depth/2).rotateY(yaw));
      });
    }
    const stairs=mergeGeometries(lips);
    lips.forEach(g=>g.dispose());
    if(stairs){
      if(concrete){
        this.stone.color.setHex(0xf2f1ea);
        this.stone.map=this.stone.bumpMap=concrete;
        this.stone.bumpScale=.014;
        stairs.setAttribute('uv',pyramidConcreteUV({
          positions:stairs.getAttribute('position').array,normals:stairs.getAttribute('normal').array
        }));
      }
      place(this.group,stairs,this.stone,0,0,0);
    }
    // A two-sided medallion on the existing coral pavilion, clear of the walkable deck.
    // The mounting post ends in the rim, below both printed faces.
    place(this.rotor,new T.CylinderGeometry(.105,.14,.52,12),this.rim,0,-1.92,0);
    this.rotor.position.set(-5,25.06,-3.4);this.group.add(this.rotor);
    place(this.rotor,new T.CylinderGeometry(1.69,1.69,.22,48).rotateX(Math.PI/2),this.rim,0,0,0);
    const face=new T.CircleGeometry(1.6,48);
    place(this.rotor,face,this.enamel,0,0,.114);
    place(this.rotor,face,this.enamel,0,0,-.114).rotation.y=Math.PI;
    this.rotor.visible=false;
    this.group.visible=false;
  }
  private load(){
    if(this.image||typeof Image==='undefined')return;
    const source=this.image=new Image();
    source.decoding='async';
    source.onload=()=>{
      const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
      const ctx=canvas.getContext('2d');
      if(!ctx||this.image!==source)return;
      ctx.fillStyle='#102534';ctx.fillRect(0,0,256,256);
      ctx.drawImage(source,0,0,256,256);
      const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
      this.enamel.map=this.enamel.emissiveMap=map;
      this.enamel.needsUpdate=true;
      this.rotor.visible=true;
      source.onload=null;
      this.image=undefined;
    };
    source.src=TPG_ICON;
  }
  update(player:{x:number;z:number},time:number,night:number,reducedMotion:boolean){
    const distance=Math.hypot(player.x-this.group.position.x,player.z-this.group.position.z);
    this.group.visible=distance<265;
    if(!this.group.visible)return;
    if(!this.enamel.map)this.load();
    this.rotor.rotation.y=reducedMotion?-Math.PI/2:time*.32;
    const factor=T.MathUtils.clamp(night,0,1);
    this.enamel.emissiveIntensity=.16+1.22*factor;
    this.rim.emissiveIntensity=.04+.95*factor;
  }
  dispose(){
    this.group.removeFromParent();
    if(this.image)this.image.onload=null;
    this.image=undefined;
    this.triangles.forEach(g=>g.dispose());this.triangles.clear();
    this.enamel.map?.dispose();
    this.enamel.dispose();this.rim.dispose();this.stone.dispose();
  }
}
