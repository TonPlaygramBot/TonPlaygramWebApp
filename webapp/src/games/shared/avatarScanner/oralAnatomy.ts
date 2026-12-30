import {BufferGeometry,Float32BufferAttribute,Mesh,MeshStandardMaterial,Color,type Object3D} from 'three'

// Estimated anatomy constrained by the scanner's actual outer/inner lip
// landmarks. A closed neutral photograph does not measure teeth or tongue.
export const upperLip=[78,191,80,81,82,13,312,311,310,415,308]
export const lowerLip=[78,95,88,178,87,14,317,402,318,324,308]
type V={x:number,y:number,z:number}
export type OralFit={width:number;mx:number;mw:number;hingeY:number;hingeZ:number;midline:V[];lower:V[];upper:V[]}
const clamp=(v:number,a:number,b:number)=>Math.max(a,Math.min(b,v))
const smooth=(v:number)=>{const t=clamp(v,0,1);return t*t*(3-2*t)}
export function oralFit(g:BufferGeometry):OralFit|null{
 const p=g.getAttribute('position');if(!p||p.count<468)return null
 const v=(i:number)=>({x:p.getX(i),y:p.getY(i),z:p.getZ(i)})
 const width=Math.abs(v(454).x-v(234).x),mx=(v(78).x+v(308).x)/2,mw=(v(308).x-v(78).x)/2
 const upper=upperLip.map(v),lower=lowerLip.map(v)
 const midline=upper.map((a,i)=>({x:(a.x+lower[i].x)/2,y:(a.y+lower[i].y)/2,z:(a.z+lower[i].z)/2}))
 if(!Number.isFinite(width)||width<80||width>240||mw<width*.07||mw>width*.28||
   midline.some((p,i)=>![p.x,p.y,p.z].every(Number.isFinite)||(i>0&&p.x<=midline[i-1].x))||
   upper.some((a,i)=>a.y<lower[i].y||a.y-lower[i].y>width*.07))return null
 const hingeY=(v(234).y+v(454).y)/2-width*.065,hingeZ=(v(234).z+v(454).z)/2-width*.045
 const lever=midline[5].z-hingeZ
 if(!Number.isFinite(hingeY)||!Number.isFinite(hingeZ)||lever<width*.2||lever>width*.85)return null
 return {width,mx,mw,hingeY,hingeZ,midline,lower,upper}
}
export function atX(points:V[],x:number):V{
 for(let i=1;i<points.length;i++)if(x<=points[i].x){
  const a=points[i-1],b=points[i],t=clamp((x-a.x)/(b.x-a.x||1),0,1)
  return {x,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}
 }
 return {...points.at(-1)!,x}
}
export function jawAngleFor(name:string){
 // Bounded hinge rotation (radians), not linear mouth stretching.
 const angles:Record<string,number>={viseme_aa:.245,jawOpen:.245,viseme_E:.105,viseme_ih:.070,viseme_oh:.155,viseme_ou:.080}
 return angles[name]??0
}
export function jawRigid(fit:OralFit,y:number,z:number,angle:number){
 const py=y-fit.hingeY,pz=z-fit.hingeZ,c=Math.cos(angle),s=Math.sin(angle)
 return [py*c-pz*s-py,py*s+pz*c-pz] as const
}
/** Continuous estimated jaw skin influence outside the oral slit, shared
 * by facial and scalp seam vertices. The lower/upper lip sides separate
 * at the actual cut rim; the mouth corners and cheeks taper smoothly. */
export function jawSkin(fit:OralFit,x:number,y:number,z:number,angle:number){
 if(!angle)return [0,0] as const
 const d=atX(fit.midline,x).y-y,q=Math.abs((x-fit.mx)/fit.mw)
 if(d<=0)return [0,0] as const
 const center=smooth((1-q)/.82),below=smooth(d/(fit.width*.13))
 const side=1-smooth((Math.abs(x-fit.mx)-fit.width*.25)/(fit.width*.23))
 const front=smooth((z-fit.hingeZ)/(fit.width*.18))
 const weight=(1-(1-center)*(1-below))*side*front
 return jawRigid(fit,y,z,angle*weight)
}
export function facialTargetMeshes(root:Object3D,target?:string):Mesh[]{
 const names=new Set(['Portrait','OralCavity','Scalp','UpperTeeth','LowerTeeth','Tongue','NeckJoin'])
 const found:Mesh[]=[]
 root.traverse(n=>{const m=n as Mesh;if(m.isMesh&&names.has(m.name)&&m.morphTargetDictionary&&m.morphTargetInfluences&&
   (target===undefined||m.morphTargetDictionary[target]!==undefined))found.push(m)})
 return found
}
type Buffers={points:number[];indices:number[];color:number[]}
const toothTint=new Color('#e1d8b8')
function point(b:Buffers,x:number,y:number,z:number,tint:Color,shade=1){
 const i=b.points.length/3;b.points.push(x,y,z);b.color.push(tint.r*shade,tint.g*shade,tint.b*shade);return i
}
function crown(b:Buffers,cx:number,cy:number,cz:number,w:number,h:number,d:number,yaw:number,upper:boolean,shade:number,canine:boolean){
 // Rounded enamel crowns: flattened labial surface, rounded rectangular
 // cross-sections and slightly narrower cervical neck; no sphere teeth.
 const segments=12,first=b.points.length/3,sign=upper?1:-1,c=Math.cos(yaw),s=Math.sin(yaw)
 const rings=[[0,.86,.55],[.08,.99,.88],[.23,1,1],[.65,.94,.95],[.91,.77,.76],[1,.58,.61]]
 for(const [t,sx,sz] of rings)for(let i=0;i<segments;i++){
  const a=2*Math.PI*i/segments,cos=Math.cos(a),sin=Math.sin(a)
  const x=Math.sign(cos)*Math.abs(cos)**.62*w*.5*sx,z=Math.sign(sin)*Math.abs(sin)**.70*d*.5*sz
  const cusp=canine&&t<.2?h*.05*(1-Math.abs(cos))*(1-t/.2):0
  point(b,cx+c*x+s*z,cy+sign*(h*t-cusp),cz-s*x+c*z,toothTint,shade*(.96+.04*Math.sin(a)+.015*t))
 }
 for(let j=0;j<rings.length-1;j++)for(let i=0;i<segments;i++){
  const a=first+j*segments+i,k=first+j*segments+(i+1)%segments,c=a+segments,d=k+segments
  b.indices.push(a,k,c,k,d,c)
 }
 for(const ring of [0,rings.length-1]){const start=first+ring*segments
  const center=point(b,cx,cy+sign*h*rings[ring][0],cz,toothTint,shade)
  for(let i=0;i<segments;i++)b.indices.push(center,start+i,start+(i+1)%segments)
 }
}
function meshFrom(b:Buffers,name:string,roughness:number){
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(b.points,3))
 g.setAttribute('color',new Float32BufferAttribute(b.color,3));g.setIndex(b.indices);g.computeVertexNormals()
 const mesh=new Mesh(g,new MeshStandardMaterial({vertexColors:true,roughness,metalness:0,side:2}))
 mesh.name=name;mesh.castShadow=false;mesh.receiveShadow=false;return mesh
}
function toothRow(fit:OralFit,upper:boolean){
 const b:Buffers={points:[],indices:[],color:[]}
 const dimensions=upper?[.82,.96,1.08,1.23,1.23,1.08,.96,.82]:[.88,1,.98,1.12,1.12,.98,1,.88]
 const sum=dimensions.reduce((n,v)=>n+v,0),half=fit.mw*.79
 let cursor=fit.mx-half
 for(let i=0;i<dimensions.length;i++){
  const slot=2*half*dimensions[i]/sum,x=cursor+slot*.5;cursor+=slot
  const p=atX(fit.midline,x),a=atX(fit.midline,x-slot*.25),c=atX(fit.midline,x+slot*.25)
  const yaw=clamp(-Math.atan2(c.z-a.z,c.x-a.x),-.38,.38)
  const canine=i===1||i===6,central=i===3||i===4
  const height=fit.width*(upper?(central?.053:canine?.056:.046):(central?.044:canine?.046:.040))
  const depth=fit.width*(upper?.034:.030)
  const front=p.z-fit.width*(upper?.026:.042)
  const lip=atX(upper?fit.upper:fit.lower,x)
  const tip=lip.y+fit.width*(upper?.003:-.005)
  crown(b,x,tip,front-depth*.5,slot*.86,height,depth,yaw,upper,1-(i%3)*.025,canine)
 }
 return meshFrom(b,upper?'UpperTeeth':'LowerTeeth',.47)
}
function tongueSurface(fit:OralFit){
 const b:Buffers={points:[],indices:[],color:[]},tint=new Color('#8e454b'),seg=16,rows=10
 const p=fit.midline[5],rx=fit.mw*.63,ry=fit.width*.037,rz=fit.width*.058
 const centerY=fit.lower[5].y-fit.width*.020,centerZ=p.z-fit.width*.140
 for(let j=0;j<=rows;j++){
  const t=Math.PI*j/rows,s=Math.sin(t),z=centerZ+Math.cos(t)*rz
  for(let i=0;i<=seg;i++){
   const a=2*Math.PI*i/seg,x=fit.mx+Math.cos(a)*rx*s
   const top=Math.sin(a)>0,groove=top?.12*ry*Math.exp(-12*Math.cos(a)**2)*s:0
   const y=centerY+Math.sin(a)*ry*s-groove-.02*ry*Math.cos(t*2)
   point(b,x,y,z,tint,.93+.09*Math.max(0,Math.sin(a)))
  }
 }
 for(let j=0;j<rows;j++)for(let i=0;i<seg;i++){
  const a=j*(seg+1)+i,k=a+1,c=a+seg+1,d=c+1
  b.indices.push(a,k,c,k,d,c)
 }
 return meshFrom(b,'Tongue',.66)
}
export function makeOralAnatomy(fit:OralFit){return {upper:toothRow(fit,true),lower:toothRow(fit,false),tongue:tongueSurface(fit)}}
export function jawMeshTarget(mesh:Mesh,fit:OralFit,angle:number,scale:number,name:string){
 const p=mesh.geometry.getAttribute('position'),delta=new Float32Array(p.count*3)
 for(let i=0;i<p.count;i++){
  const [dy,dz]=jawRigid(fit,p.getY(i),p.getZ(i),angle)
  delta[3*i+1]=dy*scale;delta[3*i+2]=dz*scale
 }
 const target=new Float32BufferAttribute(delta,3);target.name=name
 return target
}
