import {markObservedPortrait} from './portraitTextureBudget'
import {ear,type EarFits} from './earFit'
import {anatomicalSection} from './anatomicalSection'
import * as T from 'three'
import {columns,rows,oval,type CrownFit,type NeckFit} from './outline'
import topology from './topology'
import {faceMesh,joinRim,rimSegments} from './faceMesh'
import {installScannedFacialRig} from './facialRig'
import {taperScalpAtlas} from './scalpAtlas'
import {unwrapScalpCap} from './scalpCap'
import {observedHairConfidence} from './hairlineEvidence'
import {decodeNeckAtlas,neckProjection,neckSetbackFactor,neckSurfaceNormal,sampleNeck} from './neckWrap'
import type {Shell} from './headVolume'
export type Point={x:number,y:number,z:number}
export type Hair='photo'|'crop'|'short'|'bare'
// Low-resolution head-space color and confidence, never a source photo.
export type RearRegistration={cx:number,top:number,width:number,height:number,aspect:number}
export type RearFit={size:number,field:Uint8ClampedArray,breadth:number,registration?:RearRegistration}
export type Surface={ears?:EarFits,shell?:Shell,crown?:CrownFit,neck?:NeckFit,rear?:RearFit,face:T.CanvasTexture, points:T.Vector3[], uv:number[], rim:number[][], skin:number[], detail:number}
export {oval}
const clamp=(v:number,a=0,b=1)=>Math.max(a,Math.min(b,v))
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t
const fade=(a:number,b:number,v:number)=>T.MathUtils.smoothstep(v,a,b)
const V=(x:number,y:number,z:number)=>new T.Vector3(x,y,z)
export function sheet(w:number,h:number) {
 const c=document.createElement('canvas');c.width=w;c.height=h;return c
}
function texture(c:HTMLCanvasElement){
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;t.userData.mimeType='image/jpeg';return t
}

// Stretch the actual projected texels with the cheek UVs. The shift is
// horizontal, so one immutable scanline suffices even for a 2048px atlas.
function unwrapCheeks(pixels:Uint8ClampedArray,size:number,uv:number[],shift:number[]){
 const x=shift.map((_,i)=>uv[i*2]*size-.5),y=shift.map((_,i)=>(1-uv[i*2+1])*size-.5)
 const rows=Array.from({length:size},()=>[] as number[])
 const {faces}=topology
 for(let k=0;k<faces.length;k+=3){
  const a=faces[k],b=faces[k+1],c=faces[k+2]
  if(!shift[a]&&!shift[b]&&!shift[c])continue
  const bottom=Math.min(size-1,Math.max(y[a],y[b],y[c]))
  for(let j=Math.max(0,Math.ceil(Math.min(y[a],y[b],y[c])));j<=bottom;j++)rows[j].push(k)
 }
 const line=new Uint8ClampedArray(size*4)
 rows.forEach((triangles,j)=>{
  if(!triangles.length)return
  const offset=j*size*4
  line.set(pixels.subarray(offset,offset+line.length))
  for(const k of triangles){
   const a=faces[k],b=faces[k+1],c=faces[k+2]
   const dx=x[b]-x[a],dy=y[b]-y[a],ex=x[c]-x[a],ey=y[c]-y[a],d=dx*ey-ex*dy
   if(d>=-.01)continue
   const end=Math.min(size-1,Math.max(x[a],x[b],x[c]))
   for(let i=Math.max(0,Math.ceil(Math.min(x[a],x[b],x[c])));i<=end;i++){
    const u=((i-x[a])*ey-(j-y[a])*ex)/d,v=((j-y[a])*dx-(i-x[a])*dy)/d
    if(u<0||v<0||u+v>1)continue
    const sx=clamp(i-size*(shift[a]*(1-u-v)+shift[b]*u+shift[c]*v),0,size-1)
    const left=Math.min(size-2,Math.floor(sx))
    for(let ch=0;ch<3;ch++)pixels[offset+4*i+ch]=lerp(line[4*left+ch],line[4*left+4+ch],sx-left)
   }
  }
 })
}
export function makeSurface(input:HTMLCanvasElement,p:Point[],aligned?:T.Vector3[],profiles=false):Surface{
 if(p.length<468)throw Error('No face found. Use a clear front portrait.')
 const W=input.width,H=input.height
 const raw=p.slice(0,468).map(a=>V(a.x*W,a.y*H,a.z*W))
 const object=aligned?.map(q=>V(q.x,-q.y,-q.z))??raw
 const origin=object[33].clone().lerp(object[263],.5)
 const slope=object[263].clone().sub(object[33]), a=Math.atan2(slope.y,slope.x)
 const rel=object.map(q=>q.clone().sub(origin).applyAxisAngle(V(0,0,1),-a))
 const span=rel[454].x-rel[234].x, height=rel[152].y-rel[10].y
 if(span<100||height<130)throw Error('Move closer so your face fills more of the frame.')
 if(oval.some(i=>p[i].x<0||p[i].x>1||p[i].y<0||p[i].y>1))throw Error('Include your whole forehead, cheeks and chin.')
 const yaw=(rel[1].x-(rel[454].x+rel[234].x)*.5)/span
 if(Math.abs(yaw)>.13||Math.abs(slope.z)>.18*span||Math.abs(a)>.54||rel[1].y/height<.09||rel[1].y/height>.39)
   throw Error('Keep your head upright and look straight at the camera.')
 // A single metric scale preserves subject-specific width/height. The
 // old independent height clamp compressed unusual but valid face ratios.
 // Absolute head size cannot be recovered from uncalibrated photos.
 const ratio=span/height
 if(ratio<.57||ratio>1.16)throw Error('The face proportions could not be registered. Use a straight portrait without lens distortion.')
 const scale=clamp(178/height,118/span,192/span), factorY=scale
 const edge=(rel[234].z+rel[454].z)*.5, sideSlope=(rel[454].z-rel[234].z)/span
 const pts=rel.map((u,i)=>{
  const base=topology.base[i], bx=base[0]*10,by=(base[1]-2.664)*10,bz=(base[2]+2.43)*10
  return V(lerp(u.x*scale,bx,.05),lerp(-u.y*factorY,by,.06),lerp((edge-u.z+sideSlope*u.x)*scale,bz,.33))
 })
 const xs=raw.map(q=>q.x),ys=raw.map(q=>q.y)
 const left=Math.min(...xs),top=Math.min(...ys),ww=Math.max(...xs)-left,hh=Math.max(...ys)-top
 const side=Math.max(ww,hh)*1.035,x0=left+(ww-side)/2,y0=top+(hh-side)/2
 const N=Math.min(2048,Math.max(512,T.MathUtils.ceilPowerOfTwo(side))),c=sheet(N,N)
 const ctx=c.getContext('2d',{willReadFrequently:true})!
 const uv=raw.flatMap(b=>[(b.x-x0)/side,1-(b.y-y0)/side])
 // Only the facial oval and a small edge padding go into the GLB.
 ctx.fillStyle='#826458';ctx.fillRect(0,0,N,N)
 ctx.save();ctx.beginPath()
 for(let k=0;k<oval.length;k++){const i=oval[k];const x=N*uv[2*i],y=N*(1-uv[2*i+1]);k?ctx.lineTo(x,y):ctx.moveTo(x,y)}
 ctx.closePath();ctx.clip();ctx.drawImage(input,-N*x0/side,-N*y0/side,W*N/side,H*N/side);ctx.restore()
 const img=ctx.getImageData(0,0,N,N),src=img.data
 const sample=(u:number,v:number,r:number)=>{
  const s=[0,0,0];let n=0
  for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
   const i=4*(clamp(Math.round(u*N)+x,0,N-1)+N*clamp(Math.round((1-v)*N)+y,0,N-1))
   if(src[i]===130&&src[i+1]===100&&src[i+2]===88)continue
   for(let j=0;j<3;j++)s[j]+=src[i+j];n++
  }
  return n?s.map(q=>q/n):[156,113,85]
 }
 const color=(i:number,w:number,r:number)=>sample(lerp(uv[2*i],uv[2],w),lerp(uv[2*i+1],uv[3],w),r)
 const samples=[50,280,205,425,116,345,151,118,347].map(i=>color(i,0,Math.round(N*.011)))
 const skin=[0,1,2].map(j=>samples.map(s=>s[j]).sort((a,b)=>a-b)[4])
 const rim=oval.map((i,k)=>{
  const n=Math.min(k,36-k)
  const surface=color(i,.095,Math.ceil(N*.012))
  return surface.map((v,t)=>lerp(v,skin[t],n>=6&&n<=12?.76:.34))
 })
 // Feather a narrow edge to reduce background contamination and stretch at the temples.
 for(let i=0;i<36;i++){
  const j=(i+1)%36,l=2*oval[i],r=2*oval[j],thick=N*(Math.min(i,35-i)>=5&&Math.min(i,35-i)<=11?.070:.036)
  const u=uv[l]*N,v=(1-uv[l+1])*N,u1=uv[r]*N,v1=(1-uv[r+1])*N
  const dx=u1-u,dy=v1-v,d=dx*dx+dy*dy||1
  const bottom=Math.min(N-1,Math.max(v,v1)+thick),end=Math.min(N-1,Math.max(u,u1)+thick)
  for(let y=Math.max(0,Math.floor(Math.min(v,v1)-thick));y<=bottom;y++){
   for(let x=Math.max(0,Math.floor(Math.min(u,u1)-thick));x<=end;x++){
    const f=clamp(((x-u)*dx+(y-v)*dy)/d)
    const distance=Math.sqrt((x-u-f*dx)**2+(y-v-f*dy)**2)
    // Pad the entire outside of each cheek with its local tone so grazing
    // views sample skin rather than the square texture background.
    const weight=dx*(y-v)-dy*(x-u)<0?0:fade(thick*.12,thick,distance)
    if(weight>=1)continue
    for(let t=0;t<3;t++){
     const idx=(y*N+x)*4+t
     src[idx]=lerp(lerp(rim[i][t],rim[j][t],f),src[idx],weight)
    }
   }
  }
 }
 // Unwrap foreshortened cheeks into free atlas space. In projection the
 // ear-side vertices may be less than one texel apart despite centimetres
 // of actual depth. Keep the eyes, nose, mouth and chin in their original UVs.
 const shift=pts.map(({x,y,z},i)=>{
  const padding=Math.min(profiles ? .065 : .048,Math.max(0,Math.min(uv[i*2],1-uv[i*2])-.009))
  const t=(1-fade(0,38,z))*fade(47,66,Math.abs(x))*(1-fade(profiles?64:40,profiles?95:64,Math.abs(y)))
  const dx=Math.sign(x)*padding*t
  uv[i*2]+=dx
  return dx
 })
 unwrapCheeks(src,N,uv,shift)
 ctx.putImageData(img,0,0)
 const detail=Math.round(Math.min(ww,hh)),face=texture(c)
 markObservedPortrait(face,detail)
 return {face,points:pts,uv,rim,skin,detail}
}
function geo(pos:number[],uv:number[],idx:number[]){
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 if(uv.length)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();return g
}
function surfaceMesh(g:T.BufferGeometry,map:T.Texture,name:string){
 const m=new T.Mesh(g,new T.MeshStandardMaterial({map,roughness:.87,side:T.DoubleSide}))
 m.name=name;return m
}
// Posterior depths in 5 mm sections of Turi multi-view head (c99d2b79),
// relative to the eye line and mesh centre used in gameAdapter. Transfer
// only the curvature, never the face. y = -70, -55, ... +35 mm.
const occiput=[89,92,95,102,109,116,122,123]
function guideNape(pos:number[],C:number,R:number,depth:number){
 // Measure the sized ellipsoid along its sagittal meridian from the chin
 // through the rear pole to the crown. Fit to the 76 mm neck socket.
 const line:number[]=[]
 for(let j=0;j<=R;j++)line.push(3*(j*(C+1)+C/2))
 for(let j=R-1;j>=0;j--)line.push(3*j*(C+1))
 const gain=(119*depth-76)/(occiput[occiput.length-1]-occiput[0])
 const scales:number[]=[]
 let k=0
 for(let y=-96;y<=36;y++){
  while(k+1<line.length-1&&pos[line[k+1]+1]<y)k++
  const a=line[k],b=line[k+1]
  const t=clamp((y-pos[a+1])/Math.max(.001,pos[b+1]-pos[a+1]))
  const reach=-lerp(pos[a+2],pos[b+2],t)
  const guide=anatomicalSection(occiput,(y+70)/15)
  // Tuck the underside into the neck even on a tall or deep head.
  const target=76+(guide-occiput[0])*gain-.06*Math.min(0,y+70)**2
  const weight=fade(-96,-83,y)*(1-fade(18,36,y))
  scales.push(lerp(1,clamp(target/Math.max(1,reach),.66,1.10),weight))
 }
 // Deform each section coherently, avoiding a flat cut behind the ears.
 // Lock the facial rim and blend out before the measured crown.
 for(let i=3*(C+1);i<pos.length;i+=3){
  const y=pos[i+1],z=pos[i+2]
  if(y<=-96||y>=36||z>=-38)continue
  const row=Math.floor(y)+96
  const scale=lerp(scales[row],scales[row+1],y-Math.floor(y))
  pos[i+2]*=lerp(1,scale,fade(38,82,-z))
 }
}

export function scalpGrid(s:Surface,style:Hair){
 const {points,rear}=s
 const crown=style==='photo'?s.crown:undefined
 // Meridians from the fitted face to the occiput. Half-rings in millimetres.
 const A=[[0,98,45],[29,93,43],[50,81,40],[66,67,32],[75,53,21],[79,36,10],[80,19,0],[81,3,-11],[80,-16,-17],[78,-32,-18],[75,-49,-19],[71,-63,-18],[66,-78,-15],[59,-88,-9],[50,-97,0],[40,-104,10],[30,-109,17],[17,-112,21],[0,-113,23]]
 const B=[[0,113,-17],[29,108,-18],[49,99,-19],[65,83,-21],[76,65,-24],[81,45,-26],[83,24,-29],[82,6,-34],[79,-11,-36],[76,-26,-37],[72,-40,-39],[68,-51,-40],[62,-62,-39],[54,-70,-37],[46,-79,-32],[36,-85,-30],[25,-90,-26],[13,-92,-24],[0,-93,-23]]
 // Extrapolate the unobserved profile from the fitted cheek span, facial
 // height and nose projection. Keep the back within a plausible head envelope.
 const breadth=clamp((points[454].x-points[234].x)/153,.77,1.25)
 const rise=clamp((points[10].y-points[152].y)/177,.82,1.18)
 const projection=clamp((points[1].z-(points[234].z+points[454].z)/2)/99,.8,1.2)
 const depth=.45*breadth+.35*rise+.2*projection
 const rearWidth=rear?lerp(breadth,rear.breadth,.48):breadth
 const curves=oval.map((j,i)=>{
  const h=Math.min(i,36-i),sgn=i>18?-1:1,at=(v:number[])=>V(sgn*v[0],v[1],v[2])
  const r=points[j],one=at(A[h]),two=at(B[h])
  one.x*=breadth;two.x*=lerp(breadth,rearWidth,.5)
  one.y*=rise;two.y*=rise;two.z*=depth
  if(crown){
   // Blend the measured sagittal rise into the fitted temples. Keep
   // the forehead join fixed and avoid bulging at the rear pole.
   const lift=(points[10].y+crown.rise-113*rise)*(1-fade(0,6,h))
   one.y+=lift*.73;two.y+=lift
   const spread=fade(0,3,h)*(1-fade(3,6,h))
   one.x+=sgn*spread*5;two.x+=sgn*spread*5
   one.z+=9*(1-fade(1,5,h))
  }
  // A turned head can leave the cheek farther back than the first
  // scalp ring. Keep the meridian receding behind the real silhouette.
  if(h>=5&&h<=13){
   one.z=Math.min(one.z,r.z-6)
   two.z=Math.min(two.z,one.z-6)
  }
  if(h>4&&h<12)one.x=sgn*Math.max(Math.abs(one.x),Math.abs(r.x)+1)
  const theta=Math.PI*i/18
  const third=V(67*Math.sin(theta)*rearWidth,(11+79*Math.cos(theta))*rise,(-78+9*Math.cos(theta))*depth)
  if(crown)third.y+=(points[10].y+crown.rise-113*rise)*.42*(1-fade(0,6,h))
  const fourth=V(39*Math.sin(theta)*rearWidth,(8+45*Math.cos(theta))*rise,(-107+2*Math.cos(theta))*depth)
  return new T.CatmullRomCurve3([r,one,two,third,fourth,V(0,8*rise,-119*depth)],false,'catmullrom',.48)
 })
 const hairAt=(u:number,v:number,y:number)=>{
  if(style==='bare')return 0
  const k=Math.min(u,36-u)
  const threshold=k<4? .037+Math.sin(k*1.9)*.009 : k<7?lerp(.04,.105,(k-4)/3):lerp(.105,.49,clamp((k-7)/4))
  const edge=crown?lerp(.075,.47,fade(3,10,k)):threshold+(style==='short'?0:.035)
  if(crown){
   // The back image supplies the transition to the neck when visible.
   const feather=lerp(.023,.126,fade(3,8,k))
   return fade(edge-feather,edge+feather,v)*fade(-69,-11,y)
  }
  return fade(edge-.025,edge+.014,v)*fade(-82,-67,y)
 }
 const C=oval.length*rimSegments,R=50,pos:number[]=[],uv:number[]=[],id:number[]=[]
 // Sample each meridian once per row. A periodic cubic B-spline rounds
 // the joins across the temples, fading to the exact linear portrait edge.
 const ring=curves.map(()=>V(0,0,0)),soft=V(0,0,0),q=V(0,0,0)
 for(let j=0;j<=R;j++)for(let i=0;i<=C;i++){
  const u=i/rimSegments,v=j/R,k=Math.floor(u)%ring.length,t=u%1
  if(i===0)curves.forEach((curve,n)=>curve.getPoint(v,ring[n]))
  const a=ring[(k+ring.length-1)%ring.length],b=ring[k],c=ring[(k+1)%ring.length],d=ring[(k+2)%ring.length]
  q.copy(b).lerp(c,t)
  const f=1-t
  soft.copy(a).multiplyScalar(f**3/6).addScaledVector(b,(4-6*t*t+3*t**3)/6)
   .addScaledVector(c,(4-6*f*f+3*f**3)/6).addScaledVector(d,t**3/6)
  q.lerp(soft,fade(0,.14,v)*fade(34,60,Math.abs(q.x)))
  const thickness=hairAt(u,v,q.y)*(crown?3:style==='short'?6:.95)
  // Keep relief continuous where meridians converge at the back.
  const tuft=Math.sin(q.x*.34+q.y*.073)*Math.sin(q.z*.16-q.y*.08)
  q.addScaledVector(q.clone().normalize(),thickness*(1+.042*tuft))
  pos.push(q.x,q.y,q.z);uv.push(i/C,1-v)
  if(i<C&&j<R){const a=j*(C+1)+i,b=a+C+1;id.push(a,a+1,b,a+1,b+1,b)}
 }
 guideNape(pos,C,R,depth)
 return {pos,uv,id,C,R,hairAt,rise,depth,rearWidth}
}
// Read the final, blended portrait along the same linear UV edge the GPU
// uses. Per-landmark colours alone miss narrow sideburns between landmarks.
export function templeEdge(image:HTMLCanvasElement,uv:number[],width:number){
 const n=image.width
 const data=image.getContext('2d')!.getImageData(0,0,n,n).data
 const strip=new Float32Array(3*width)
 for(let i=0;i<width;i++){
  const u=i*oval.length/(width-1),k=Math.floor(u)
  const h=Math.min(u,oval.length-u)
  if(h<=1)continue
  const a=oval[k]*2,b=oval[k+1]*2
  const x=clamp(lerp(uv[a],uv[b],u-k)*n-.5,0,n-1)
  const y=clamp((1-lerp(uv[a+1],uv[b+1],u-k))*n-.5,0,n-1)
  const ix=Math.min(n-2,Math.floor(x)),iy=Math.min(n-2,Math.floor(y))
  for(let c=0;c<3;c++){
   const p=4*(ix+iy*n)+c,q=p+4*n
   strip[3*i+c]=lerp(lerp(data[p],data[p+4],x-ix),lerp(data[q],data[q+4],x-ix),y-iy)
  }
 }
 return strip
}
function skull(s:Surface,style:Hair,hair:string){
 const {skin,rim,rear}=s
 const crown=style==='photo'?s.crown:undefined
 const shell=style==='photo'?s.shell:undefined
 const pigment=crown?.rgb??new T.Color(hair).convertLinearToSRGB().toArray().map(v=>v*255)
 const {pos:template,uv,id,C,R,hairAt,rise,depth,rearWidth}=scalpGrid(s,style)
 const pos=shell?.pos??template
 const geometry=geo(pos,uv,id)
 // Weld shading across duplicate UV seam vertices and the pole.
 const normal=geometry.getAttribute('normal')
 const along=V(0,0,0),other=V(0,0,0)
 for(let row=1;row<R;row++){
  const a=row*(C+1),b=a+C
  along.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize()
  normal.setXYZ(a,along.x,along.y,along.z);normal.setXYZ(b,along.x,along.y,along.z)
 }
 // Weld the pole using the local fitted surface normal, not a fixed -Z
 // direction which creates a dimple on differently shaped skulls.
 along.set(0,0,0)
 for(let i=0;i<C;i++)along.add(other.fromBufferAttribute(normal,R*(C+1)+i))
 if(along.lengthSq()<1e-8)along.set(0,0,-1);else along.normalize()
 for(let i=0;i<=C;i++)normal.setXYZ(R*(C+1)+i,along.x,along.y,along.z)
 // The scalp curves under the skull, while the separate neck socket
 // faces out. Match their normals only along the covered nape, never
 // along the facial rim or the underside of the chin.
 const wrap=style==='photo'?s.neck?.wrap:undefined
 const atlas=wrap?decodeNeckAtlas(s.neck?.atlas):undefined
 const projectNeck=wrap&&s.neck?neckProjection(s.neck):undefined
 const collarNormal=atlas&&s.neck?neckSurfaceNormal(s.neck):undefined
 const collar=[0,0,0]
 const setback=wrap?s.neck?.setback??0:0
 // Continue the nape around each side, without brightening the beard or
 // changing the centre of the back. Use the same band for light and colour.
 const sideJoin=(x:number,y:number,z:number)=>atlas||setback?
  fade(33,51,Math.abs(x))*fade(40,74,-y)*fade(1,20,-z)*(1-fade(38,62,-z)):0
 if(wrap)for(let i=C+1;i<R*(C+1);i++){
  const x=pos[3*i],y=pos[3*i+1],z=pos[3*i+2]
  const mix=Math.max(fade(24,72,-y)*fade(8,49,-z),sideJoin(x,y,z))
  if(!mix)continue
  if(collarNormal&&projectNeck)collarNormal(other,projectNeck(x,y,z),y)
  else other.set(x,0,z+17+setback*neckSetbackFactor(y)).normalize()
  along.fromBufferAttribute(normal,i).lerp(other,mix).normalize()
  normal.setXYZ(i,along.x,along.y,along.z)
 }
 const w=1024,h=512,c=sheet(w,h),ctx=c.getContext('2d')!,pixels=ctx.createImageData(w,h)
 const seam=shell&&shell.views>1?templeEdge(s.face.image,s.uv,w):undefined
 let seed=73213
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const wave=Array.from({length:w-1},()=>next()-.5)
 // In a rear camera the subject's +X points left on screen. Project the
 // masked field onto the actual skull, not a rectangle in the UV atlas.
 // Premultiply confidence so a rejected sample cannot darken a nearby pixel.
 const tint=rear?new Float32Array(rear.field.length):undefined
 if(rear&&tint){
  const {field}=rear
  for(let i=0;i<field.length;i+=4){
   const weight=field[i+3]/255
   for(let ch=0;ch<3;ch++)tint[i+ch]=field[i+ch]*weight
   tint[i+3]=weight
  }
 }
 for(let i=0;i<w;i++){
  const u=i*36/(w-1),k=Math.floor(u)%36,a=i*C/(w-1)
  const x=Math.floor(a),x1=Math.ceil(a),fx=a-x
  const signed=u>18?u-36:u,templeFalloff=1-(shell&&shell.views>1?fade(3.3,5.2,Math.abs(signed)):fade(4.6,6.95,Math.abs(signed)))
  const col=clamp(Math.floor((signed+7)*columns/14),0,columns-1)
  const horizon=lerp(.29,.19,fade(1,6,Math.abs(signed)))
  for(let j=0;j<h;j++){
   const v=j/(h-1),row=v*R
   const lo=Math.floor(row)*(C+1),hi=Math.ceil(row)*(C+1)
   const fy=row%1,p00=lo+x,p10=lo+x1,p01=hi+x,p11=hi+x1
   const f=lerp(lerp(pos[3*p00+1],pos[3*p10+1],fx),lerp(pos[3*p01+1],pos[3*p11+1],fx),fy)
   const lateral=lerp(lerp(pos[3*p00],pos[3*p10],fx),lerp(pos[3*p01],pos[3*p11],fx),fy)
   const rand=next()-.5
   const temple=wave[(i+Math.floor(5*Math.sin(v*6+u*Math.PI/18))+w-1)%(w-1)]
   const back=wave[clamp(Math.floor(512+lateral*4+4*Math.sin(f*.065+lateral*.03)),0,w-2)]
   const tuft=lerp(temple,back,fade(.42,.72,v))
   // A ray from the forehead reaches the image contour much too
   // early at the temples. Prefer the registered oblique views there,
   // and feather only the unobserved part behind the separate ear.
   const earBand=shell&&rear?fade(52,72,Math.abs(lateral))*(1-fade(-25,22,f)):0
   const hairMix=hairAt(u,v+.013*rand+.005*tuft,f)*(1-.88*earBand)
   const along=v/horizon
   const texel=4*(col+columns*clamp(Math.round(along*(rows-1)),0,rows-1))
   const observed=crown?templeFalloff*fade(0,.045,v)*(1-fade(.80,1.02,along))*crown.strip[texel+3]/255:0
   // Use the texture sample's position, not the nearest scalp vertex.
   // At the back pole many UVs share one vertex. Vertex tint smears a
   // complete swirl of hair into a few wide, radial triangles there.
   let weight=0,rx=0,ry=0,start=0
   const z=lerp(lerp(pos[3*p00+2],pos[3*p10+2],fx),lerp(pos[3*p01+2],pos[3*p11+2],fx),fy)
   // Continue the measured cylindrical neck texture up to the
   // hairline. Both meshes sample the same periodic angle at the join.
   const join=wrap?Math.max(fade(17,70,-f)*fade(7,44,-z),sideJoin(lateral,f,z))*fade(.03,.22,v):0
   if(wrap&&join&&projectNeck){
    const turn=projectNeck(lateral,f,z)
    sampleNeck(wrap,atlas,turn,(-46-f)/107,collar)
   }
   const edgeWeight=seam&&v<.032?fade(1,2,Math.abs(signed))*(1-fade(.004,.032,v)):0
   if(rear&&tint&&v>.22){
    weight=fade(30,87,-z/depth)*(crown ? .82 : .15+.62*hairMix)*(1-.6*earBand)
    const reg=rear.registration
    const breadth=(reg?164:172)*rearWidth
    const tx=clamp(.5-lateral/breadth)*(rear.size-1)
    const top=crown?s.points[10].y+crown.rise:113*rise
    const ty=clamp(reg?(top-f)*reg.aspect/breadth:.5-(f/rise-10)/202)*(rear.size-1)
    const ix=Math.min(rear.size-2,Math.floor(tx)),iy=Math.min(rear.size-2,Math.floor(ty))
    start=4*(ix+iy*rear.size);rx=tx-ix;ry=ty-iy
   }
   const at=4*(i+w*j)
   const sampledHair=shell&&crown&&z<-24&&f>-90?
    observedHairConfidence([shell.paint[at],shell.paint[at+1],shell.paint[at+2]],pigment,skin)*fade(.40,.85,shell.paint[at+3]/255):0
   for(let t=0;t<3;t++){
    const edge=lerp(rim[k][t],rim[(k+1)%36][t],u%1)
    const shade=lerp(edge,skin[t]*.945,.72*fade(0,.23,v)+.28*fade(.23,.68,v))
    let tone=lerp(shade+rand*9,pigment[t]*(.88+tuft*.35+rand*.50)+rand*14,hairMix)
    if(observed&&crown)tone=lerp(tone,crown.strip[texel+t],observed)
    if(weight&&tint&&rear){
     const k=start,l=k+4,m=k+4*rear.size,n=m+4
     const top=lerp(tint[k+t]-tone*tint[k+3],tint[l+t]-tone*tint[l+3],rx)
     const bottom=lerp(tint[m+t]-tone*tint[m+3],tint[n+t]-tone*tint[n+3],rx)
     tone+=lerp(top,bottom,ry)*weight
    }
    if(shell){
     const at=4*(i+w*j)
     tone=lerp(tone,shell.paint[at+t],shell.paint[at+3]/255)
    }
    // Keep high-confidence photographed hair at the real nape edge.
    // The skin atlas should cover skin, not erase the hair from a photo.
    if(join)tone=lerp(tone,collar[t]*.97+(atlas?0:rand*7),join*(1-sampledHair))
    if(seam&&edgeWeight)tone=lerp(tone,seam[3*i+t],edgeWeight)
    pixels.data[(j*w+i)*4+t]=tone
   }
   pixels.data[(j*w+i)*4+3]=255
  }
 }
 if(shell&&rear?.registration){
  const chart=unwrapScalpCap(geometry,C,R,pixels.data,w,h)
  if(chart){
   c.height=h*2;const expanded=ctx.createImageData(w,h*2);expanded.data.set(chart);ctx.putImageData(expanded,0,0)
   return surfaceMesh(geometry,texture(c),'Scalp')
  }
  taperScalpAtlas(uv,C,R,pixels.data,w,h)
  geometry.getAttribute('uv').array.set(uv)
 }
 ctx.putImageData(pixels,0,0)
 return surfaceMesh(geometry,texture(c),'Scalp')
}
export function createHead(s:Surface,hair:Hair,hue:string){
 const root=new T.Group();root.name='TPG_Head'
 const mm=new T.Group();mm.name='HeadGeometry';mm.scale.setScalar(.001);root.add(mm)
 const portrait=faceMesh(s.points,s.uv,s.detail)
 const face=surfaceMesh(portrait.geometry,s.face,'Portrait')
 const back=skull(s,hair,hue)
 joinRim(portrait,back.geometry)
 if(s.neck)mm.userData.neckFit=s.neck
 mm.add(face,back)
 for(const side of [-1,1]){
  const cheek=s.points[side<0?234:454]
  mm.add(ear(side,s.skin,Math.abs(cheek.x),s.ears,back.geometry,cheek.z))
 }
 installScannedFacialRig(root)
 return root
}
