import * as T from 'three';
import {bashkiaSouthPortal} from './bashkiaSouth.mjs';

// Original lettering for the small blue plate left of the administration door.
// Beyond reading distance the baked blue face in BashkiaFront is sufficient.
export class BashkiaPlaque {
  private plate?:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>;
  private attempted=false;
  private readonly portal;
  constructor(private owner:T.Group, p:number[][],private height:number){
    this.portal=bashkiaSouthPortal(p);
  }
  update(viewer:{x:number;z:number},battery:boolean){
    if(!this.portal)return;
    const {x,z,nx,nz}=this.portal;
    const dx=viewer.x-x,dz=viewer.z-z;
    const visible=dx*nx+dz*nz>.8 && dx*dx+dz*dz<(battery?100:256);
    if(this.plate){this.plate.visible=visible;return;}
    if(!visible||this.attempted||typeof document==='undefined')return;
    this.attempted=true;
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=192;
    const c=canvas.getContext('2d');
    if(!c)return;
    c.fillStyle='#2864b2';c.fillRect(0,0,192,192);
    c.fillStyle='#aad3f5';c.fillRect(0,0,12,192);
    c.fillStyle='#fff';c.font='bold 15px sans-serif';
    c.fillText('BASHKIA E TIRANËS',21,29,164);
    c.font='bold 25px sans-serif';c.fillText('Hyrja',21,114);
    c.font='16px sans-serif';c.fillText('për Administratën',21,137,121);
    // Draw the boxed arrow, even on WebViews without the arrow glyph.
    for(const edge of [149,179]){
      c.fillRect(edge,106,2,32);c.fillRect(149,edge-43,32,2);
    }
    c.fillRect(157,113,17,4);c.fillRect(170,113,4,17);
    for(let i=0;i<15;i++)c.fillRect(155+i,127-i,4,4);
    const texture=new T.CanvasTexture(canvas);
    texture.colorSpace=T.SRGBColorSpace;
    const scale=this.height/9.6;
    const plate=this.plate=new T.Mesh(new T.PlaneGeometry(.565,.556*scale),
      new T.MeshStandardMaterial({map:texture,roughness:.55}));
    plate.position.set(x-1.30*nz+.816*nx,2.535*scale,z+1.30*nx+.816*nz);
    plate.rotation.y=Math.atan2(nx,nz);
    plate.name='Bashkia · Hyrja për Administratën';
    plate.receiveShadow=true;
    this.owner.add(plate);
  }
  dispose(){
    const plate=this.plate;
    if(!plate)return;
    plate.removeFromParent();
    plate.geometry.dispose();
    plate.material.map?.dispose();
    plate.material.dispose();
    this.plate=undefined;
  }
}
