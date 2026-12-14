import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {groundHeight} from '../tirana-east/terrainCore.mjs';
import {nearbyIndex} from '../tirana-street-life/streetModels.mjs';
import {ATM_MOUNTS} from './bankServiceData.mjs';

// Original, unbranded fitment. The luminous header and welcome screen share
// one small canvas. The remaining triangles sample its white corner.
function terminal(){
 const canvas=document.createElement('canvas');
 canvas.width=256;canvas.height=256;
 const ctx=canvas.getContext('2d');
 if(ctx){
  ctx.fillStyle='white';ctx.fillRect(0,0,256,256);
  ctx.textAlign='center';
  ctx.fillStyle='#00796d';ctx.fillRect(0,0,256,84);
  ctx.font='bold 65px Arial';ctx.fillStyle='#fff';ctx.fillText('ATM',128,65);
  ctx.fillStyle='#074061';ctx.fillRect(0,86,256,151);
  ctx.font='bold 23px Arial';ctx.fillStyle='#e3ffff';ctx.fillText('Mirë se vini',128,147);
  ctx.fillStyle='#2e9496';ctx.fillRect(11,174,112,37);ctx.fillRect(133,174,112,37);
  ctx.font='bold 17px Arial';ctx.fillStyle='#fff';
  ctx.fillText('Shqip',67,199);ctx.fillText('English',189,199);
 }
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
 const metal=0xb3bdc4,edge=0x485a63,shadow=0x142831;
 const pieces:T.BufferGeometry[]=[];
 function part(color:number,x:number,y:number,z:number,w:number,h:number,d:number,screen?:[number,number]){
  const shape=d?new T.BoxGeometry(w,h,d):new T.PlaneGeometry(w,h);
  shape.translate(x,y,z);
  const uv=shape.getAttribute('uv'),rgb=new T.Color(color);
  const colors=new T.Float32BufferAttribute(new Float32Array(uv.count*3),3);
  for(let i=0;i<uv.count;i++){
   if(screen)uv.setXY(i,.01+.98*uv.getX(i),1-(screen[1]+(screen[0]-screen[1])*uv.getY(i))/256);
   else uv.setXY(i,.5,.972);
   colors.setXYZ(i,rgb.r,rgb.g,rgb.b);
  }
  shape.setAttribute('color',colors);
  pieces.push(shape);
 }
 part(edge,0,1.29,.078,.82,1.65,.15);
 part(metal,0,1.28,.148,.75,1.57,.044);
 part(0xffffff,0,1.93,.171,.74,.239,0,[2,81]);
 part(shadow,0,1.5,.177,.714,.54,.024);
 part(0xffffff,0,1.5,.191,.5,.31,0,[88,234]);
 for(const side of [-1,1])for(let i=0;i<4;i++)part(metal,side*.304,1.39+.074*i,.197,.065,.044,.015);
 part(edge,-.17,1.06,.18,.284,.243,.039);
 for(let i=0;i<12;i++)part(metal,-.245+.074*(i%3),1.14-.051*Math.floor(i/3),.207,.056,.032,.022);
 part(shadow,.172,1.12,.192,.212,.084,.04);
 part(0x66ef9a,.172,1.12,.214,.163,.017,.006);
 part(edge,0,.81,.183,.54,.125,.032);
 part(shadow,0,.81,.203,.456,.053,.012);
 part(metal,0,.755,.212,.54,.025,.048);
 const geometry=mergeGeometries(pieces);
 for(const p of pieces)p.dispose();
 const material=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.58,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.09});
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
