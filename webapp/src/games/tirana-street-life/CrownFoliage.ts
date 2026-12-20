import * as T from 'three';
import {lightLeafCards,softenCanopySun} from './leafCardShape';
import {CanopyBreeze} from './CanopyBreeze';
export {foldLeafCards,lightLeafCards,softenCanopySun} from './leafCardShape';
import {updateActiveTreeInstances} from './DistantBroadleafLayer';
import type {ImportedTree} from './ImportedTreeLayer';

type Spray={x:number;y:number;z:number;w:number;h:number;shade:number};
const hash=(n:number)=>{const v=Math.sin(317.51*n+73.97)*45781.26;return v-Math.floor(v);};

// Colour shifts for art direction, not a botanical survey. The existing form
// and location always win. Adjacent street trees share a palette, with a small
// deterministic variation that follows the same trunk across all LODs.
function palette(r:number,g:number,b:number){
 return [0,1,2,3,4,5,6].map(i=>new T.Color(
  r*(.88+.24*hash(i+30)),g*(.91+.18*hash(i+52)),b*(.84+.32*hash(i+6))));
}
const tonesByHabit={
 upright:palette(1.04,1.02,.94),garden:palette(.84,1.01,1.13),
 column:palette(.63,.85,1.03),umbrella:palette(.93,.96,1.09),
 bank:palette(.82,1.04,1.23),avenue:palette(1.12,1.04,.91),
};
export function canopyTint(shape:string,zone:string,seed:number){
 const palette=shape==='column'?tonesByHabit.column
  :zone==='lana-verge'?tonesByHabit.bank
  :zone==='boulevard'||zone==='myslym-shyri'?tonesByHabit.avenue
  :shape==='umbrella'?tonesByHabit.umbrella:shape==='garden'?tonesByHabit.garden:tonesByHabit.upright;
 return palette[Math.abs(Math.floor(seed))%palette.length];
}

// Alternate long and short limbs instead of distributing identical balls
// around a spiral. Three neighbouring sprays share a branch, leaving gaps
// at the outer edge and between the shoulders of the crown.
export function crownSprays(upright:boolean){
 const sprays:Spray[]=[];
 for(let i=0;i<58;i++){
  const branch=Math.floor(i/3),twig=i%3,t=branch/19;
  const a=branch*2.39996+(upright?1.2:0)+(twig-1)*(.24+.31*hash(i));
  const r=(.22+hash(61+branch)*.105+.033*twig)*Math.sqrt(1-t*t*.97);
  const x=r*Math.cos(a),z=r*Math.sin(a);
  const y=(upright?.565:.45)+t*(upright?.32:.43)+(hash(i+100)-.5)*.08+.052*Math.cos(a*3)-.024*(twig-1);
  const w=.106+hash(i+53)*.05,h=(upright?.085:.104)+.034*hash(i+24);
  sprays.push({x,y:Math.min(.998-h,y),z,w,h,shade:.59+.36*t+hash(i+12)*.22});
 }
 return sprays;
}

function canvasTexture(size:number,paint:(ctx:CanvasRenderingContext2D)=>void){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const ctx=canvas.getContext('2d');
 if(ctx)paint(ctx);
 const texture=new T.CanvasTexture(canvas);
 texture.colorSpace=T.SRGBColorSpace;
 return texture;
}

const tones=['#1e3522','#284426','#36532d','#435f30','#527039','#648240','#7b944b','#94a75a','#adb964'];
// A forked shoot with pairs of leaves attached to the twigs. Shade one
// side of each blade at close range. At card scale paint only its silhouette.
function leaves(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,seed:number,shade:number,dense:boolean){
 const arms=dense?12:6,pairs=dense?6:3,leavesPerTwig=dense?8:3;
 const fine=dense&&typeof ctx.quadraticCurveTo==='function';
 function stem(x1:number,y1:number,x2:number,y2:number,width:number){
  if(!fine)return;
  ctx.strokeStyle='#483e24';ctx.lineWidth=width;
  ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
 }
 for(let j=0;j<arms;j++){
  const k=seed+j*121,angle=j*2.4+.27*hash(k),rad=.53+.30*hash(k+121);
  const dx=Math.cos(angle)*w*rad,dy=Math.sin(angle)*h*rad;
  stem(x,y,x+dx,y+dy,1.3);
  for(let i=0;i<pairs;i++){
   const f=(i+1)/pairs,t=k+i*19;
   const a=angle+(i%2?1:-1)*(.67+.77*hash(t+4));
   const tw=(dense?.1:.13)+(1-f*.53)*.21*hash(t+5);
   const cx=x+dx*f,cy=y+dy*f;
   stem(cx,cy,cx+w*tw*Math.cos(a),cy+h*tw*Math.sin(a),.65);
   const light=shade+.26*(y-cy)/h+.27*(hash(t+3)-.56);
   for(let l=0;l<leavesPerTwig;l++){
    const s=t+l,b=a+(l%2?1:-1)*(.54+hash(s+9)*1.23);
    const length=(dense?.064:.14)*(1+.87*hash(s+3));
    const bx=cx+w*tw*l/leavesPerTwig*Math.cos(a),by=cy+h*tw*l/leavesPerTwig*Math.sin(a);
    const tone=T.MathUtils.clamp(Math.floor((light-.41)*9+(hash(s+15)-.5)*4),0,8);
    ctx.fillStyle=tones[tone];ctx.beginPath();
    if(fine){
     const vx=w*length*Math.cos(b),vy=h*length*Math.sin(b),midX=bx+.5*vx,midY=by+.5*vy;
     // Distinct curled blades catch light on alternating sides of a shoot.
     const curl=(.45+.38*hash(s+6))*(l%2?1:-1);
     ctx.moveTo(bx,by);ctx.quadraticCurveTo(midX-vy*curl,midY+vx*curl,bx+vx,by+vy);
     ctx.quadraticCurveTo(midX+vy*curl*.72,midY-vx*curl*.72,bx,by);ctx.fill();
     ctx.fillStyle=tones[Math.min(8,tone+2)];ctx.beginPath();ctx.moveTo(bx,by);
     ctx.quadraticCurveTo(midX-vy*curl,midY+vx*curl,bx+vx,by+vy);
    }else{
     ctx.ellipse(bx,by,w*length*.64,h*length*.36,b,0,Math.PI*2);
    }
    ctx.fill();
   }
  }
 }
}

function paintView(ctx:CanvasRenderingContext2D,upright:boolean,side:boolean){
 const list=crownSprays(upright);
 const depth=(q:Spray)=>side?q.x:q.z;
 const unit=256/(upright?1.1:1.04);
 for(const q of list.sort((a,b)=>depth(a)-depth(b))){
  const x=(side?384:128)+unit*(side?-q.z:q.x);
  const y=(upright?0:256)+128+unit*(.5-q.y);
  leaves(ctx,x,y,q.w*unit,q.h*unit,Math.floor(752*q.y),q.shade-.04,false);
 }
}

function makeMaps(){
 const atlas=canvasTexture(512,ctx=>{
  for(const upright of [true,false])for(const side of [false,true])paintView(ctx,upright,side);
 });
 const twig=canvasTexture(256,ctx=>leaves(ctx,128,128,122,122,74,.92,true));
 twig.anisotropy=2;
 return {atlas,twig,owners:0};
}
let shared:ReturnType<typeof makeMaps>|undefined;

export function crownGeometry(upright:boolean){
 const vertices:number[]=[],uv:number[]=[],indices:number[]=[],colors:number[]=[],normals:number[]=[];
 for(const [i,q] of crownSprays(upright).entries()){
  for(let j=0;j<3;j++){
   const theta=i*2.4+j*Math.PI/3;
   const n=vertices.length/3;
   const pitch=(hash(i*3+j+33)-.5)*1.65;
   for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const x=q.x+q.w*u*Math.cos(theta)+q.h*v*Math.sin(theta)*Math.sin(pitch);
    const y=q.y+q.h*v*Math.cos(pitch);
    const z=q.z+q.w*u*Math.sin(theta)-q.h*v*Math.cos(theta)*Math.sin(pitch);
    vertices.push(x,y,z);uv.push((j===1?-u:u)*.5+.5,v*.5+.5);
    const light=q.shade*(v>0?1.35:.72);
    colors.push(light,light,light);
    const normal=new T.Vector3(x,.16+(y-.6)*.7,z).normalize();
    normals.push(normal.x,normal.y,normal.z);
   }
   indices.push(n,n+1,n+2,n,n+2,n+3);
  }
 }
 const geometry=new T.BufferGeometry();
 for(const [attr,data,size] of [['position',vertices,3],['normal',normals,3],['uv',uv,2],['color',colors,3]] as const){
  geometry.setAttribute(attr,new T.Float32BufferAttribute(data,size));
 }
 geometry.setIndex(indices);
 return geometry;
}

/** One leaf-only instanced batch per imported profile. The original model
 * owns every trunk, the close/medium distance decision and all shadows. */
export class CrownFoliage {
 readonly breeze=new CanopyBreeze();
 private maps=shared??=makeMaps();
 readonly atlas=this.maps.atlas;
 readonly twig=this.maps.twig;
 private material=new T.MeshStandardMaterial({map:this.twig,vertexColors:true,alphaTest:.27,roughness:1,side:T.DoubleSide});
 private transform=new T.Object3D();
 private batches=new Map<boolean,T.InstancedMesh>();
 private dead=false;
 constructor(private group:T.Group,leafLight=false){
  this.maps.owners++;
  lightLeafCards(this.material);
  if(leafLight)softenCanopySun(this.material);
  this.breeze.paint(this.material);
 }
 begin(){for(const mesh of this.batches.values())mesh.count=0;}
 add(t:ImportedTree){
  if(this.dead||t.shape==='column')return;
  const upright=t.shape==='upright';
  let mesh=this.batches.get(upright);
  if(!mesh){
   mesh=new T.InstancedMesh(crownGeometry(upright),this.material,8);
   mesh.name='Tirana · '+(upright?'upright':'spreading')+' leaf sprays';
   mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
   mesh.count=0;mesh.frustumCulled=false;mesh.receiveShadow=true;
   this.batches.set(upright,mesh);this.group.add(mesh);
  }
  if(mesh.count>=mesh.instanceMatrix.count)return;
  this.transform.position.set(t.x,t.y??.12,t.z);
  this.transform.rotation.y=t.seed*2.399;
  this.transform.scale.set(t.crown,t.height,t.crown);
  this.transform.updateMatrix();
  mesh.setColorAt(mesh.count,t.tint??canopyTint(t.shape,t.zone??'',t.seed));
  mesh.setMatrixAt(mesh.count++,this.transform.matrix);
 }
 end(){
  for(const mesh of this.batches.values()){
   mesh.visible=mesh.count>0;
   updateActiveTreeInstances(mesh);
  }
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  for(const mesh of this.batches.values()){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();}
  this.batches.clear();this.breeze.dispose();this.material.dispose();
  if(--this.maps.owners===0){this.maps.atlas.dispose();this.maps.twig.dispose();shared=undefined;}
 }
}
