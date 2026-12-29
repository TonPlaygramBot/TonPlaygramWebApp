import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {humanoidBones} from '../humanoidRig.mjs'

const s=T.MathUtils.smoothstep
const cloth=(color:number,roughness=.85,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness,side:T.DoubleSide})

function refresh(geo:T.BufferGeometry){
 geo.computeVertexNormals()
 geo.computeBoundingSphere()
 geo.computeBoundingBox()
}

// These dimensions belong to the 1.90 m companion in its neutral pose.
// Keep the skinned clothing and attach only the rigid details to the bones.
export function styleAli(ali:T.Group,owned:Set<T.Material>,props:Set<T.BufferGeometry>){
 const rig=humanoidBones(ali),head=rig.get('head'),neck=rig.get('spine2')
 if(!head||!neck||ali.getObjectByName('Ali · hood'))return
 const v=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
 const pi=Math.PI,tau=2*pi
 // Batch by joint and finish. The two mirrored lenses share one draw.
 const parts=new Map<T.Bone,Map<T.MeshStandardMaterial,T.BufferGeometry[]>>()
 function mount(name:string,bone:T.Bone,geo:T.BufferGeometry,material:T.MeshStandardMaterial){
   if(!parts.has(bone))parts.set(bone,new Map())
   const batch=parts.get(bone)!
   const tinted=material===lens
   const shared=tinted?lens:bone===neck?collar:material===acetate?acetate:fleece
   if(!batch.has(shared))batch.set(shared,[])
   geo.name=name
   geo.deleteAttribute('uv')
   if(!tinted){
     const a=new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3)
     for(let i=0;i<a.count;i++)a.setXYZ(i,material.color.r,material.color.g,material.color.b)
     geo.setAttribute('color',a)
   }
   batch.get(shared)!.push(geo)
 }
 function piping(name:string,b:T.Bone,points:T.Vector3[],r:number,material:T.MeshStandardMaterial,closed=false){
  mount(name,b,new T.TubeGeometry(new T.CatmullRomCurve3(points,closed),Math.max(8,points.length),r,5,closed),material)
 }
 ali.traverse(m=>{
   if(!(m instanceof T.SkinnedMesh))return
   const top=m.name.includes('Outfit_Top')
   if(top||m.name.includes('Outfit_Bottom')||m.name.includes('Footwear')){
     m.material=cloth(top?0x202329:m.name.includes('Footwear')?0x15171b:0x191b22)
     owned.add(m.material)
   }
   // Only the privately cloned companion geometry may be modified.
   if(!props.has(m.geometry)||!m.geometry.attributes.color)return
   if(top){
     const pos=m.geometry.attributes.position,c=m.geometry.attributes.color
     for(let i=0;i<pos.count;i++){
       const x=Math.abs(pos.getX(i)),y=pos.getY(i),z=pos.getZ(i)
       const fill=1-s(x,.13,.24)
       pos.setXYZ(i,pos.getX(i)*(1+.073*fill),y,z*(1+.13*fill))
       const hem=y<1.041||(x>.37&&y<1.13)
       const rib=hem?.4:.83+.068*Math.sin(35*y+11*x)+.06*Math.sin(63*y-3*x)
       c.setXYZ(i,rib,rib,rib)
     }
     m.material.vertexColors=true
     refresh(m.geometry)
   }
   if(m.name.includes('Wolf3D_Head')){
     const p=m.geometry.attributes.position,c=m.geometry.attributes.color
     for(let i=0;i<p.count;i++){
       const y=p.getY(i),x=Math.abs(p.getX(i))
       const shade=Math.max(.08,.87-.58*s(1.675+.6*x-y,0,.041)-.42*s(y,1.74,1.81))
       c.setXYZ(i,shade,shade,shade)
     }
   }
 })
 const acetate=cloth(0x111215,.24,.15),lens=cloth(0xffffff,.08,.65),collar=cloth(0xffffff)
 const fleece=cloth(0x22252c),seam=cloth(0x343942),cord=cloth(0x454952)
 // A continuous rolled lip and tapered side panels around the face.
 // Every ring is expressed in the calibrated 1.90 m bind pose.
 const rings=[
  [.080,.125,1.733,.081],[.084,.127,1.733,.106],[.089,.133,1.734,.113],
  [.099,.146,1.742,.110],[.117,.157,1.744,.077],[.128,.174,1.744,.014],
  [.129,.178,1.742,-.053],[.118,.170,1.733,-.113],[.094,.142,1.72,-.158],
  [.055,.089,1.703,-.187],[.0003,.0003,1.693,-.202]]
 const pos:number[]=[],idx:number[]=[],segments=40
 const edge:T.Vector3[]=[]
 for(const [j,[width,h,cy,z]] of rings.entries()){
   for(let i=0;i<segments;i++){
     const angle=i*tau/segments,y=Math.cos(angle),x=Math.sin(angle)
     const low=Math.max(0,-y)
     const wave=(.002*Math.sin(7*angle+.31*j)+.003*Math.sin(11*angle-.48*j))*(j>9?0:.2+low)
     const point=v(x*(width*(1+low*.23)+wave),cy+(h+wave)*y,z+(.009*y+.032*low**4)*Math.max(0,1-j/6))
     pos.push(...point.toArray())
     if(j===2)edge.push(point)
     const a=j*segments+i,b=j*segments+(i+1)%segments
     if(j)idx.push(a-segments,b-segments,a,b-segments,b,a)
   }
 }
 const hood=new T.BufferGeometry()
 hood.setAttribute('position',new T.Float32BufferAttribute(pos,3));hood.setIndex(idx);hood.computeVertexNormals()
 mount('Ali · hood',head,hood,fleece)
 piping('Ali · hood seam',head,edge,.00265,seam,true)
 for(let k=0;k<2;k++){
   const cowl=new T.TorusGeometry(.134-k*.009,.029,8,32)
   cowl.rotateX(pi*.5);cowl.scale(1.06,.84,1.04);cowl.rotateX(.18)
   cowl.translate(0,1.613+.032*k,-.009)
   mount('Ali · gathered collar',neck,cowl,k?fleece:cloth(0x1b1e23))
 }
 for(const side of [-1,1]){
   const y=1.387-.026*side
   piping('Ali · drawcord',neck,[v(side*.054,1.602,.127),v(side*.043,1.554,.139),v(side*.047,1.47,.139),v(side*.042,y,.127)],.0035,cord)
   mount('Ali · cord tip',neck,new T.CylinderGeometry(.0042,.0042,.018,8).translate(side*.042,y-.005,.127),cloth(0x76787c,.46,.35))
 }
 function signed(x:number){return Math.sign(x)*Math.abs(x)**.64}
 for(const side of [-1,1]){
   const vertices:number[]=[],indices:number[]=[],colors:number[]=[],rim:T.Vector3[]=[]
   const cols=24,rows=6
   for(let j=0;j<=rows;j++){
     const r=j/rows
     for(let i=0;i<cols;i++){
       const a=i*tau/cols,x=r*signed(Math.cos(a)),y=r*signed(Math.sin(a))
       const p=v(side*(.040+.0335*x+.0025*y),1.791+.0228*y+.002*x,.108-.009*x-.003*r*r)
       const t=y-.09*x
       const sky=s(t,-.07,.1)*(1-s(t,.24,1.03))
       const glint=Math.exp(-Math.pow((y-.46-.36*x)*9,2))*s(-x,-.5,.4)
       const color=new T.Color(0x111822).lerp(new T.Color(0x486577),sky*.85).lerp(new T.Color(0xb6dce9),glint*.5)
       vertices.push(...p.toArray());colors.push(color.r,color.g,color.b)
       if(j===rows)rim.push(p)
       const u=j*cols+i,w=j*cols+(i+1)%cols
       if(j)indices.push(u-cols,u,w-cols,w-cols,u,w)
     }
   }
   const geo=new T.BufferGeometry()
   geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geo.setAttribute('color',new T.Float32BufferAttribute(colors,3))
   geo.setIndex(indices);geo.computeVertexNormals()
   mount('Ali · smoked mirror lens',head,geo,lens)
   piping('Ali · sunglasses rim',head,rim,.0032,acetate,true)
   piping('Ali · sunglasses arm',head,[v(side*.073,1.802,.099),v(side*.08,1.802,.078),v(side*.089,1.796,-.006)],.0037,acetate)
 }
 piping('Ali · sunglasses bridge',head,[v(-.012,1.801,.116),v(0,1.805,.119),v(.012,1.801,.116)],.0031,acetate)

 for(const [bone,batches] of parts)for(const [material,geos] of batches){
    const geo=mergeGeometries(geos)
    material.color.set(0xffffff)
    material.vertexColors=true
    props.add(geo)
    owned.add(material)
    const mesh=new T.Mesh(geo,material)
    mesh.name=geos[0].name
    ali.add(mesh)
    bone.attach(mesh)
 }
}

export function styleReporter(media:T.Group,owned:Set<T.Material>,props:Set<T.BufferGeometry>){
 // The journalist keeps his original hand, phone, grip and media patch.
 media.traverse(m=>{
   if(m.name==='Jacket badge'){m.position.z+=.006;return}
   if(!(m instanceof T.SkinnedMesh))return
   if(m.name.includes('Outfit_Top')||m.name.includes('Outfit_Bottom')){
     m.geometry=m.geometry.clone();props.add(m.geometry)
     const p=m.geometry.attributes.position
     for(let i=0;i<p.count;i++){
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       const belt=s(y,.31,.97)*(1-s(y,1.18,1.59))*(1-s(Math.abs(x),.17,.304))
       p.setXYZ(i,x*(1+.115*belt),y,z*(1+.16*belt)+.009*belt)
     }
     refresh(m.geometry)
   }
   styleBeard(m,owned,props)
 })
}

// These two media rigs share the same neutral head coordinates. Groom before
// animation, on a private copy so the ordinary city residents remain intact.
export function styleBeard(m:T.SkinnedMesh,owned:Set<T.Material>,props:Set<T.BufferGeometry>){
   if(m.name.includes('Beard')){
     m.material=cloth(0x302522);owned.add(m.material)
     m.geometry=m.geometry.clone();props.add(m.geometry)
     // Shorten the tips and set the moustache against the cheek.
     const p=m.geometry.attributes.position
     for(let i=0;i<p.count;i++){
       const x=p.getX(i),y=p.getY(i),z=p.getZ(i)
       p.setXYZ(i,x*.92,1.674+(y-1.672)*.74,z-.005-.013*s(Math.abs(x),.022,.056))
     }
     refresh(m.geometry)
   }
   if(!m.name.includes('Wolf3D_Head'))return
   if(!props.has(m.geometry)||!m.geometry.attributes.color)return
   const p=m.geometry.attributes.position,c=m.geometry.attributes.color
   for(let i=0;i<p.count;i++){
     const X=p.getX(i),x=Math.abs(X),y=p.getY(i),z=p.getZ(i)
     const cheek=s(x,.022,.078)
     const stubble=(1-s(y,1.631+.061*cheek,1.648+.081*cheek))*s(z,.005,.069)
     const chin=(1-s(y,1.609,1.653))*s(z,.039,.104)
     const moustache=s(y,1.664,1.672)*(1-s(y,1.677,1.686))*(1-s(x,.032,.044))
     const beard=Math.max(stubble,.76*moustache)*(.75+.24*chin)
     const grain=.91+.08*Math.sin(i*65.621)
     const shadow=Math.max(.014,(1-.98*beard)**2.3)*grain
     const fade=.035+.965*(1-s(y,1.755-.37*x,1.79-.31*x))
     const a=Math.min(c.getX(i),shadow,fade)
     c.setXYZ(i,a,a*(1-.083*beard),a*(1-.105*beard))
     p.setXYZ(i,X*(1+.062*stubble),y-.020*chin,z+.007*chin)
   }
   refresh(m.geometry)
}
