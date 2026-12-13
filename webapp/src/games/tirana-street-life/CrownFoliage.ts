import * as T from 'three';
import type {ImportedTree} from './ImportedTreeLayer';

type Spray={x:number;y:number;z:number;w:number;h:number;shade:number};
const hash=(n:number)=>{const v=Math.sin(317.51*n+73.97)*45781.26;return v-Math.floor(v);};

// A set of drooping outer sprays, shoulder sprays and a broken sunlit crown.
// Trunk coordinates, heights and spread come from the existing tree owner.
export function crownSprays(upright:boolean){
 const sprays:Spray[]=[];
 for(let i=0;i<58;i++){
  const t=i/58,a=i*2.39996+(upright?1.2:0);
  const r=(.16+hash(61+i)*.195)*Math.sqrt(1-t*t*.95);
  const x=r*Math.cos(a),z=r*Math.sin(a);
  const y=(upright?.59:.44)+t*(upright?.28:.43)+(hash(i+100)-.5)*.085+.055*Math.cos(a*3);
  const w=.098+hash(i+53)*.048,h=(upright?.082:.108)+.03*hash(i+24);
  sprays.push({x,y:Math.min(.998-h,y),z,w,h,shade:.57+.28*t+hash(i+12)*.18});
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

const tones=['#283a24','#314522','#3c5029','#495f30','#566c36','#637b3d','#778948','#8c9b4f','#a2ab60'];
// Cluster the leaves along short sprays, retaining small gaps between them.
// The four distant views are projections of the same volumes used up close.
function leaves(ctx:CanvasRenderingContext2D,x:number,y:number,w:number,h:number,seed:number,shade:number,dense:boolean){
 const count=dense?39:9;
 for(let j=0;j<count;j++){
  const k=seed+j*23,angle=2.4*j,rad=.18+hash(k+121)*.58;
  const cx=x+w*Math.cos(angle)*rad,cy=y+h*Math.sin(angle)*rad;
  const light=shade+.19*(y-cy)/h+.17*(hash(k+29)-.55);
  for(let i=0;i<(dense?7:5);i++){
   const t=k+i*5,a=hash(t)*Math.PI*2;
   const size=(dense?.068:.124)+hash(t+8)*(dense?.065:.105);
   const spread=i===0?0:dense?.143:.24;
   const tone=Math.max(0,Math.min(8,Math.floor((light-.46)*9+(hash(t+15)-.5)*3+(i===0?-1:1))));
   ctx.fillStyle=tones[tone];
   ctx.beginPath();
   ctx.ellipse(cx+Math.cos(a)*w*spread,cy+Math.sin(a)*h*spread,w*size*(i===0?1.95:1),h*size*(i===0?1.4:.55),a,0,Math.PI*2);
   ctx.fill();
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
 const twig=canvasTexture(128,ctx=>leaves(ctx,64,64,65,65,74,.91,true));
 return {atlas,twig,owners:0};
}
let shared:ReturnType<typeof makeMaps>|undefined;

export function crownGeometry(upright:boolean){
 const vertices:number[]=[],uv:number[]=[],indices:number[]=[],colors:number[]=[],normals:number[]=[];
 for(const [i,q] of crownSprays(upright).entries()){
  for(let j=0;j<3;j++){
   const theta=i*2.4+j*Math.PI/3;
   const n=vertices.length/3;
   const pitch=(hash(i+j+33)-.5)*1.25;
   for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const x=q.x+q.w*u*Math.cos(theta)+q.h*v*Math.sin(theta)*Math.sin(pitch);
    const y=q.y+q.h*v*Math.cos(pitch);
    const z=q.z+q.w*u*Math.sin(theta)-q.h*v*Math.cos(theta)*Math.sin(pitch);
    vertices.push(x,y,z);uv.push(u*.5+.5,v*.5+.5);
    const light=q.shade*(v>0?1.23:.74);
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
 private maps=shared??=makeMaps();
 readonly atlas=this.maps.atlas;
 readonly twig=this.maps.twig;
 private material=new T.MeshStandardMaterial({map:this.twig,vertexColors:true,alphaTest:.27,roughness:1,side:T.DoubleSide});
 private transform=new T.Object3D();
 private batches=new Map<boolean,T.InstancedMesh>();
 private dead=false;
 constructor(private group:T.Group){this.maps.owners++;}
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
  mesh.setMatrixAt(mesh.count++,this.transform.matrix);
 }
 end(){
  for(const mesh of this.batches.values()){
   mesh.visible=mesh.count>0;
   if(!mesh.count)continue;
   mesh.instanceMatrix.clearUpdateRanges();
   mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);mesh.instanceMatrix.needsUpdate=true;
  }
 }
 dispose(){
  if(this.dead)return;
  this.dead=true;
  for(const mesh of this.batches.values()){mesh.removeFromParent();mesh.dispose();mesh.geometry.dispose();}
  this.batches.clear();this.material.dispose();
  if(--this.maps.owners===0){this.maps.atlas.dispose();this.maps.twig.dispose();shared=undefined;}
 }
}
