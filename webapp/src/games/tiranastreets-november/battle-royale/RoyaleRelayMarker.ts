import * as T from 'three';
import {RELAY_RADIUS,type RoyaleRelayView} from './royaleRelay.mjs';

// All three stages reuse the same meshes. Depth testing keeps the beacon
// behind buildings and the geometry is entirely local to the VS AI renderer.
export class RoyaleRelayMarker {
 readonly group=new T.Group();
 private readonly rim=new T.Mesh(
  new T.RingGeometry(RELAY_RADIUS-.08,RELAY_RADIUS,48),
  new T.MeshBasicMaterial({color:0x43e3d7,transparent:true,opacity:.86,depthWrite:false,side:T.DoubleSide})
 );
 private readonly progress=new T.Mesh(
  new T.RingGeometry(RELAY_RADIUS-.24,RELAY_RADIUS-.11,48,1,Math.PI/2),
  new T.MeshBasicMaterial({color:0xf7fff4,side:T.DoubleSide})
 );
 private readonly beacon:T.Mesh<T.ShapeGeometry,T.MeshBasicMaterial>;
 private active=false;
 constructor(){
  this.group.name='Royale · recovery relay';
  this.rim.rotation.x=this.progress.rotation.x=-Math.PI/2;
  this.rim.position.y=this.progress.position.y=.045;
  // Stacked mint chevrons match the icon on the mini-map.
  const shapes=[0,.27].map(y=>{
   const path=new T.Shape();
   path.moveTo(-.39,y+.2);path.lineTo(0,y);path.lineTo(.39,y+.2);
   path.lineTo(.39,y+.05);path.lineTo(0,y-.15);path.lineTo(-.39,y+.05);
   path.closePath();
   return path;
  });
  this.beacon=new T.Mesh(new T.ShapeGeometry(shapes),new T.MeshBasicMaterial({color:0x65ffe3,side:T.DoubleSide}));
  this.beacon.position.y=2.2;
  this.group.add(this.rim,this.progress,this.beacon);
  this.group.visible=false;
 }
 set(view:RoyaleRelayView|null){
  this.active=!!view&&!view.claimed;
  if(!this.active||!view){this.group.visible=false;return;}
  this.group.position.set(view.x,view.y,view.z);
  this.progress.geometry.setDrawRange(0,6*Math.floor(48*view.progress));
  this.progress.visible=view.progress>0;
  this.beacon.visible=!view.near;
 }
 update(camera:T.Camera,playing:boolean){
  this.group.visible=playing&&this.active;
  if(this.group.visible)this.beacon.quaternion.copy(camera.quaternion);
 }
 dispose(){
  this.group.removeFromParent();
  for(const part of [this.rim,this.progress,this.beacon]){
   part.geometry.dispose();part.material.dispose();
  }
 }
}
