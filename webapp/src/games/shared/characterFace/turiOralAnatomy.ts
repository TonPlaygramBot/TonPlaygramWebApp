import {BufferGeometry,Float32BufferAttribute,Uint16BufferAttribute,MeshStandardMaterial,SkinnedMesh,Color,Vector3,Box3,Sphere,type Mesh,type Object3D} from 'three'

/** Independently modeled oral interior for the exact canonical Turi head.
 * Only the visible lip contour is measured. Teeth, tongue and palate shape
 * are anatomical estimates; this is NOT a dental scan or identity evidence. */
export type OralV={x:number;y:number;z:number}
export type TuriOralPose={upper:readonly OralV[];lower:readonly OralV[];jawAngle:number;tongueOut?:number}
export type TuriOralFit={upper:readonly OralV[];lower:readonly OralV[];hingeY:number;hingeZ:number;poses:Readonly<Record<string,TuriOralPose>>}
type Part='TuriOralCavity'|'TuriUpperTeeth'|'TuriLowerTeeth'|'TuriTongue'
type B={positions:number[];indices:number[];colors:number[]}
const make=():B=>({positions:[],indices:[],colors:[]})
const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x))
const valid=(p:OralV)=>[p.x,p.y,p.z].every(Number.isFinite)&&p.x>=-.055&&p.x<=.065&&p.y>=1.50&&p.y<=1.57&&p.z>=.045&&p.z<=.11
const sample=(v:readonly OralV[],x:number)=>{
 for(let i=1;i<v.length;i++)if(v[i].x>=x){
  const a=v[i-1],b=v[i],t=clamp((x-a.x)/Math.max(1e-7,b.x-a.x),0,1)
  return {x,y:a.y+(b.y-a.y)*t,z:a.z+(b.z-a.z)*t}
 }
 return {...v[v.length-1],x}
}
const interp=(p:OralV,q:OralV,t:number)=>({x:p.x+(q.x-p.x)*t,y:p.y+(q.y-p.y)*t,z:p.z+(q.z-p.z)*t})
function bounds(fit:TuriOralFit){const x0=Math.max(fit.upper[0].x,fit.lower[0].x),x1=Math.min(fit.upper.at(-1)!.x,fit.lower.at(-1)!.x);return {x0,x1,mx:(x0+x1)/2,width:x1-x0}}
export function validTuriOralFit(fit:TuriOralFit){
 const validRim=(a:readonly OralV[],len?:number)=>a.length>=5&&a.length<=128&&(len===undefined||len===a.length)&&a.every((p,i)=>valid(p)&&(!i||p.x>=a[i-1].x-1e-7))
 if(!validRim(fit.upper)||!validRim(fit.lower,fit.upper.length))return false
 const {width}=bounds(fit)
 if(width<.035||width>.075||fit.upper.some((v,i)=>v.y-fit.lower[i].y>.006||fit.lower[i].y-v.y>.005))return false
 if(!Number.isFinite(fit.hingeY)||!Number.isFinite(fit.hingeZ)||fit.hingeY<1.54||fit.hingeY>1.62||fit.hingeZ<-.03||fit.hingeZ>.065)return false
 const poses=Object.entries(fit.poses)
 if(poses.length<1||poses.length>24)return false
 return poses.every(([name,pose])=>/^(?:jawOpen|viseme_[a-zA-Z]+|mouth[A-Za-z]+|tongueOut)$/.test(name)&&
  validRim(pose.upper,fit.upper.length)&&validRim(pose.lower,fit.lower.length)&&
  Number.isFinite(pose.jawAngle)&&pose.jawAngle>=0&&pose.jawAngle<=.35&&
  (pose.tongueOut===undefined||Number.isFinite(pose.tongueOut)&&pose.tongueOut>=0&&pose.tongueOut<=.005)&&
  pose.upper.every((v,i)=>v.y-pose.lower[i].y<=.035))
}
function append(b:B,x:number,y:number,z:number,c:Color,shade=1){const k=b.positions.length/3;b.positions.push(x,y,z);b.colors.push(c.r*shade,c.g*shade,c.b*shade);return k}
function joinRings(b:B,start:number,n:number,count:number){for(let j=0;j<count-1;j++)for(let i=0;i<n;i++){
 const a=start+j*n+i,k=start+j*n+(i+1)%n,c=a+n,d=k+n;b.indices.push(a,k,c,k,d,c)
}}
function cap(b:B,start:number,n:number,x:number,y:number,z:number,c:Color){const k=append(b,x,y,z,c);for(let i=0;i<n;i++)b.indices.push(k,start+i,start+(i+1)%n)}
const enamel=new Color('#eee2c8'),gum=new Color('#99545a'),tongueColor=new Color('#9b555a'),inner=new Color('#491d23')
function crown(b:B,cx:number,tip:number,front:number,w:number,h:number,d:number,yaw:number,upper:boolean,shade:number,canine:boolean){
 const seg=12,start=b.positions.length/3,sign=upper?1:-1,c=Math.cos(yaw),s=Math.sin(yaw),cz=front-d*.5
 const rings=[[0,.84,.64],[.08,.99,.88],[.23,1,1],[.65,.93,.95],[.91,.77,.76],[1,.60,.60]]
 for(const [t,sx,sz] of rings)for(let i=0;i<seg;i++){
  const a=2*Math.PI*i/seg,cos=Math.cos(a),sin=Math.sin(a)
  const x=Math.sign(cos)*Math.abs(cos)**.77*w*.5*sx,z=Math.sign(sin)*Math.abs(sin)**.83*d*.5*sz
  const cusp=canine&&t<.2?h*.07*(1-Math.abs(cos))*(1-t/.2):0
  append(b,cx+c*x+s*z,tip+sign*(h*t-cusp),cz-s*x+c*z,enamel,shade*(.96+.04*sin+.015*t))
 }
 joinRings(b,start,seg,rings.length)
 cap(b,start,seg,cx,tip,cz,enamel);cap(b,start+seg*(rings.length-1),seg,cx,tip+sign*h,cz,enamel)
}
function toothRow(fit:TuriOralFit,upper:boolean){
 const {mx,width}=bounds(fit);const b=make(),lip=upper?fit.upper:fit.lower
 const widths=upper?[.8,1,1.05,1.23,1.23,1.05,1,.8]:[.82,.97,1,1.12,1.12,1,.97,.82]
 const total=widths.reduce((a,v)=>a+v,0),rowWidth=width*(upper?.76:.70)
 let cursor=mx-rowWidth*.5
 for(let i=0;i<8;i++){
  const slot=rowWidth*widths[i]/total,x=cursor+slot*.5;cursor+=slot
  const p=sample(lip,x),a=sample(lip,x-slot*.3),c=sample(lip,x+slot*.3)
  const yaw=clamp(-Math.atan2(c.z-a.z,c.x-a.x),-.44,.44)
  const canine=i===1||i===6,central=i===3||i===4
  const h=width*(upper?(central?.137:canine?.143:.118):(central?.101:canine?.113:.097)),d=width*(upper?.093:.084)
  const stagger=[.0002,-.0001,.00015,-.00015,.0001,.0003,-.0002,.0001][i]
  const tip=p.y+(upper?-.0032:.0010)+stagger,front=p.z-(upper?.0042:.0124)
  crown(b,x,tip,front,slot*.93,h,d,yaw,upper,1-(i%3)*.02,canine)
 }
 // Narrow gingival backing joins all individual crowns at their roots.
 const seg=10,start=b.positions.length/3,sign=upper?1:-1
 for(let j=0;j<=16;j++){
  const x=mx+(j/16-.5)*rowWidth*1.05,p=sample(lip,x),cy=p.y+sign*width*(upper?.137:.116),cz=p.z-width*(upper?.17:.20)
  for(let i=0;i<seg;i++){
   const a=2*Math.PI*i/seg
   append(b,x,cy+Math.sin(a)*width*.032,cz+Math.cos(a)*width*.036,gum,.96)
  }
 }
 // Along-x tube, ring caps completely behind the lips.
 joinRings(b,start,seg,17)
 const left=sample(lip,mx-rowWidth*.525),right=sample(lip,mx+rowWidth*.525)
 cap(b,start,seg,left.x,left.y+sign*width*(upper?.137:.116),left.z-width*(upper?.17:.2),gum)
 cap(b,start+16*seg,seg,right.x,right.y+sign*width*(upper?.137:.116),right.z-width*(upper?.17:.2),gum)
 return b
}
function tongue(fit:TuriOralFit){
 const {mx,width}=bounds(fit),b=make(),p=sample(fit.lower,mx),rz=width*.215,rx=width*.22,ry=width*.084
 const cy=p.y-width*.055,cz=p.z-width*.54
 const seg=18,rows=12
 for(let j=0;j<=rows;j++){
  const theta=Math.PI*j/rows,s=Math.sin(theta),z=cz+Math.cos(theta)*rz
  for(let i=0;i<seg;i++){
   const a=2*Math.PI*i/seg,x=mx+rx*Math.cos(a)*s*(.88-.12*Math.cos(theta))
   const top=Math.sin(a)>0,groove=top?.14*ry*Math.exp(-13*Math.cos(a)**2)*s:0
   const y=cy+Math.sin(a)*ry*s-groove-.02*ry*Math.cos(theta*2)
   append(b,x,y,z,tongueColor,.92+.12*Math.max(0,Math.sin(a)))
  }
 }
 joinRings(b,0,seg,rows+1)
 return b
}
function cavity(fit:TuriOralFit,pose?:TuriOralPose){
 const {mx,width}=bounds(fit),b=make(),upper=pose?.upper??fit.upper,lower=pose?.lower??fit.lower,n=upper.length+lower.length
 const rim=[...upper,...[...lower].reverse()]
 const center=interp(sample(upper,mx),sample(lower,mx),.5)
 for(let ring=0;ring<3;ring++)for(let i=0;i<n;i++){
  const p=rim[i],upperSide=i<upper.length,vertical=upperSide?1:-1
  // Following measured slit exactly, with a tiny rearward setback. A deeper
  // oval closes the view inside the mouth; no open black plate over the face.
  if(ring===0)append(b,p.x,p.y,p.z-.0012,inner,1.05)
  if(ring===1)append(b,mx+(p.x-mx)*1.08,p.y+vertical*width*.16,p.z-width*.255,inner,.78)
  if(ring===2)append(b,mx+(p.x-mx)*.68,center.y+vertical*width*.13,center.z-width*.65,inner,.55)
 }
 joinRings(b,0,n,3)
 cap(b,2*n,n,mx,center.y-.001,center.z-width*.71,inner)
 return b
}
export function rotateTuriOralJaw(v:OralV,fit:TuriOralFit,angle:number):OralV{
 const y=v.y-fit.hingeY,z=v.z-fit.hingeZ,c=Math.cos(angle),s=Math.sin(angle)
 return {x:v.x,y:fit.hingeY+y*c-z*s,z:fit.hingeZ+y*s+z*c}
}
function posed(base:B,fit:TuriOralFit,pose:TuriOralPose,part:Part){
 if(part==='TuriOralCavity')return cavity(fit,pose).positions
 if(part==='TuriUpperTeeth')return base.positions
 const out:number[]=[]
 for(let i=0;i<base.positions.length;i+=3){
  let p=rotateTuriOralJaw({x:base.positions[i],y:base.positions[i+1],z:base.positions[i+2]},fit,pose.jawAngle)
  if(part==='TuriTongue'&&pose.tongueOut){const {mx}=bounds(fit),z=sample(fit.lower,mx).z,w=clamp((base.positions[i+2]-(z-.025))/.015,0,1);p={...p,z:p.z+pose.tongueOut*w,y:p.y+pose.tongueOut*w*.26}}
  out.push(p.x,p.y,p.z)
 }
 return out
}
export const TURI_ORAL_PARTS=['TuriOralCavity','TuriUpperTeeth','TuriLowerTeeth','TuriTongue'] as const
export function createTuriOralGeometry(fit:TuriOralFit,part:Part){
 if(!validTuriOralFit(fit))throw Error('Turi oral fit is outside the measured head bounds.')
 const b=part==='TuriOralCavity'?cavity(fit):part==='TuriUpperTeeth'?toothRow(fit,true):part==='TuriLowerTeeth'?toothRow(fit,false):tongue(fit)
 const g=new BufferGeometry();g.setAttribute('position',new Float32BufferAttribute(b.positions,3));g.setAttribute('color',new Float32BufferAttribute(b.colors,3));g.setIndex(b.indices);g.computeVertexNormals()
 const box=new Box3().setFromBufferAttribute(g.getAttribute('position') as Float32BufferAttribute)
 const targets:Float32BufferAttribute[]=[]
 if(part!=='TuriUpperTeeth')for(const [name,pose] of Object.entries(fit.poses)){
  const p=posed(b,fit,pose,part),d=new Float32Array(p.length);let active=false
  for(let i=0;i<p.length;i+=3){
   d[i]=p[i]-b.positions[i];d[i+1]=p[i+1]-b.positions[i+1];d[i+2]=p[i+2]-b.positions[i+2]
   box.expandByPoint(new Vector3(p[i],p[i+1],p[i+2]));active ||= Math.abs(d[i])+Math.abs(d[i+1])+Math.abs(d[i+2])>1e-8
  }
  if(active){const target=new Float32BufferAttribute(d,3);target.name=name;targets.push(target)}
 }
 if(targets.length){g.morphTargetsRelative=true;g.morphAttributes.position=targets}
 g.boundingBox=box;g.boundingSphere=box.getBoundingSphere(new Sphere())
 return g
}
/** Preserve source geometry and bones. The canonical original head is rigidly
 * weighted 100% to mixamorigHead; oral surfaces use the identical shared
 * skeleton/bind matrix and morph target names as the head's surgical rig. */
const openingThreshold=.008
function actualOpening(head:SkinnedMesh,angles:Readonly<Record<string,number>>){
 return Object.entries(angles).reduce((sum,[name,angle])=>sum+angle*clamp(head.morphTargetInfluences?.[head.morphTargetDictionary?.[name]??-1]??0,0,1),0)
}
/** Call after each facial mixer update and reset, including preview/export
 * reimport playback. The GLB cannot serialize this runtime visibility rule. */
export function updateTuriOralVisibility(head:SkinnedMesh){
 for(const child of head.children){
  if(!TURI_ORAL_PARTS.includes(child.name as Part)||!child.userData.estimatedOralAnatomy)continue
  child.visible=actualOpening(head,child.userData.oralJawAngles??{})>openingThreshold
 }
}
export function attachTuriOralAnatomy(head:SkinnedMesh,fit:TuriOralFit):readonly SkinnedMesh[]|null{
 if(Array.isArray(head.material)||head.material.name!=='Turi multi-view head'||!validTuriOralFit(fit))return null
 const bone=head.skeleton?.bones.findIndex(b=>/^(?:mixamorig:?Head)$/.test(b.name))??-1
 if(bone<0||Object.keys(fit.poses).some(n=>head.morphTargetDictionary?.[n]===undefined))return null
 if(head.children.some(c=>TURI_ORAL_PARTS.includes(c.name as Part)))return null
 const result:SkinnedMesh[]=[]
 const angles=Object.fromEntries(Object.entries(fit.poses).map(([name,pose])=>[name,pose.jawAngle]))
 try{
  for(const part of TURI_ORAL_PARTS){
   const g=createTuriOralGeometry(fit,part),n=g.getAttribute('position').count,si=new Uint16Array(n*4),sw=new Float32Array(n*4)
   for(let i=0;i<n;i++){si[i*4]=bone;sw[i*4]=1}
   g.setAttribute('skinIndex',new Uint16BufferAttribute(si,4));g.setAttribute('skinWeight',new Float32BufferAttribute(sw,4))
   const mat=new MeshStandardMaterial({vertexColors:true,roughness:part.includes('Teeth')?.42:part.includes('Tongue')?.64:.80,side:2})
   mat.name='Turi estimated oral anatomy: '+part
   const mesh=new SkinnedMesh(g,mat);mesh.name=part;mesh.bind(head.skeleton,head.bindMatrix.clone());mesh.bindMode=head.bindMode
   mesh.castShadow=false;mesh.receiveShadow=false;mesh.visible=false
   mesh.userData.estimatedOralAnatomy=true;mesh.userData.oralJawAngles=angles
   // Defense in depth: if a consumer forgets the visibility reset, suppress
   // a stale draw while the slit is closed. Restore range after each draw.
   const drawCount=g.index!.count
   mesh.onBeforeRender=()=>g.setDrawRange(0,actualOpening(head,angles)>openingThreshold?drawCount:0)
   mesh.onAfterRender=()=>g.setDrawRange(0,drawCount)
   head.add(mesh);result.push(mesh)
  }
  return result
 }catch(e){
  disposeTuriOralAnatomy(head);throw e
 }
}
export function disposeTuriOralAnatomy(head:Object3D){
 const children=head.children.filter(c=>TURI_ORAL_PARTS.includes(c.name as Part)&&c.userData.estimatedOralAnatomy)
 for(const obj of children){const mesh=obj as Mesh;mesh.geometry.dispose();if(!Array.isArray(mesh.material))mesh.material.dispose();head.remove(obj)}
}
