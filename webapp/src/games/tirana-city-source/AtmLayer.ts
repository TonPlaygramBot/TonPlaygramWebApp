import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {ATM_MOUNTS} from './bankServiceData.mjs';

import {ATM_ATLAS_SIZE,ATM_HEADER_ROWS,ATM_SCREEN_ROWS,ATM_SOLID_UV,paintAtmArtwork} from './atmArtwork.mjs';

// The documented wall mounts stay fixed. This is an original unbranded
// fitment, not a claim that each mapped machine looks exactly like the reference.
function terminal(){
 const canvas=document.createElement('canvas');
 canvas.width=canvas.height=ATM_ATLAS_SIZE;
 const ctx=canvas.getContext('2d');
 if(ctx)paintAtmArtwork(ctx);
 const map=new T.CanvasTexture(canvas);
 map.colorSpace=T.SRGBColorSpace;
 const metal=0xb3b7b8,edge=0x465058,shadow=0x151c22;
 const pieces:T.BufferGeometry[]=[];
 function part(color:number,x:number,y:number,z:number,w:number,h:number,d:number,screen?:readonly [number,number]){
  const shape=d?new T.BoxGeometry(w,h,d):new T.PlaneGeometry(w,h);
  shape.translate(x,y,z);
  const uv=shape.getAttribute('uv'),rgb=new T.Color(color);
  const colors=new T.Float32BufferAttribute(new Float32Array(uv.count*3),3);
  for(let i=0;i<uv.count;i++){
   if(screen)uv.setXY(i,.01+.98*uv.getX(i),1-(screen[1]+(screen[0]-screen[1])*uv.getY(i))/ATM_ATLAS_SIZE);
   else uv.setXY(i,ATM_SOLID_UV[0],ATM_SOLID_UV[1]);
   colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
  }
  shape.setAttribute('color',colors);
  pieces.push(shape);
 }
 part(edge,0,1.29,.078,.82,1.65,.15);
 part(0x747d80,0,1.28,.14,.75,1.57,.044);
 part(metal,0,2.034,.167,.74,.055,.112); // sill above the fascia
 part(0xffffff,0,1.916,.165,.70,.156,0,ATM_HEADER_ROWS);
 part(shadow,0,1.50,.177,.714,.54,.024);
 part(0xffffff,0,1.50,.191,.50,.31,0,ATM_SCREEN_ROWS);
 for(const side of [-1,1])for(let i=0;i<4;i++)part(metal,side*.304,1.39+.074*i,.197,.065,.044,.015);
 part(edge,-.17,1.06,.18,.284,.243,.039);
 for(let i=0;i<12;i++)part(metal,-.245+.074*(i%3),1.14-.051*Math.floor(i/3),.207,.056,.032,.022);
 part(shadow,.172,1.12,.192,.212,.084,.04);
 part(0x66ef9a,.172,1.12,.214,.163,.017,.006);
 part(edge,0,.81,.183,.54,.125,.032);
 part(shadow,0,.81,.203,.456,.053,.012);
 part(metal,0,.755,.212,.54,.025,.048); // shallow metal tray lip
 part(edge,0,.588,.165,.66,.128,.012); // flush lower apron break
 const geometry=mergeGeometries(pieces);
 for(const p of pieces)p.dispose();
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.58,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.025});
 const mesh=new T.InstancedMesh(geometry,material,8);
 mesh.name='Tirana:wall-ATMs';
 mesh.count=0;
 return mesh;
}
type Viewer={x:number;z:number};
/** One draw on approach only. No source requests, world obstacles or jobs. */
export class AtmLayer{
 private near;
 private mesh?:ReturnType<typeof terminal>;
 private pose=new T.Object3D();
 private last=-Infinity;
 private dead=false;
 constructor(private group:T.Group,blocked?:(x:number,z:number,r:number)=>boolean){
  this.near=nearbyIndex(ATM_MOUNTS.filter(s=>!blocked?.(s.x,s.z,1.5)));
 }
 update(time:number,viewer?:Viewer,battery=false,force=false){
  if(this.dead||!viewer||(!force&&time>=this.last&&time-this.last<.22))return;
  this.last=time;
  const sites=this.near(viewer,battery?43:82,battery?4:8);
  if(!sites.length){if(this.mesh)this.mesh.visible=false;return;}
  if(!this.mesh){this.mesh=terminal();this.group.add(this.mesh);}
  this.mesh.visible=true;
  this.mesh.count=0;
  for(const s of sites){
   this.pose.position.set(s.x,groundHeight(s.x,s.z)+.12,s.z);
   this.pose.rotation.y=s.yaw;
   this.pose.updateMatrix();
   this.mesh.setMatrixAt(this.mesh.count++,this.pose.matrix);
  }
  this.mesh.instanceMatrix.needsUpdate=true;
  this.mesh.computeBoundingSphere();
 }
 retire(){this.dead=true;}
 dispose(){
  this.retire();
  if(!this.mesh)return;
  this.mesh.removeFromParent();
  this.mesh.material.map?.dispose();
  this.mesh.material.dispose();
  this.mesh.geometry.dispose();
  this.mesh.dispose();
  this.mesh=undefined;
 }
}
