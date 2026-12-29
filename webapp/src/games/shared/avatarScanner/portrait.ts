import * as T from 'three'
import topology from './topology'
export type Point={x:number,y:number,z:number}
export type Hair='crop'|'short'|'bare'
// Low-resolution head-space color and confidence, never a source photo.
export type RearFit={size:number,field:Uint8ClampedArray,breadth:number}
export type Surface={rear?:RearFit,face:T.CanvasTexture, points:T.Vector3[], uv:number[], rim:number[][], skin:number[], detail:number}
export const oval=[10,338,297,332,284,251,389,356,454,323,361,288,397,365,379,378,400,377,152,148,176,149,150,136,172,58,132,93,234,127,162,21,54,103,67,109]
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
export function makeSurface(input:HTMLCanvasElement,p:Point[]):Surface{
 if(p.length<468)throw Error('No face found. Use a clear front portrait.')
 const W=input.width,H=input.height
 const raw=p.slice(0,468).map(a=>V(a.x*W,a.y*H,a.z*W))
 const origin=raw[33].clone().lerp(raw[263],.5)
 const slope=raw[263].clone().sub(raw[33]), a=Math.atan2(slope.y,slope.x)
 const rel=raw.map(q=>q.clone().sub(origin).applyAxisAngle(V(0,0,1),-a))
 const span=rel[454].x-rel[234].x, height=rel[152].y-rel[10].y
 if(span<100||height<130)throw Error('Move closer so your face fills more of the frame.')
 if(oval.some(i=>p[i].x<0||p[i].x>1||p[i].y<0||p[i].y>1))throw Error('Include your whole forehead, cheeks and chin.')
 const yaw=(rel[1].x-(rel[454].x+rel[234].x)*.5)/span
 if(Math.abs(yaw)>.13||Math.abs(slope.z)>.18*span||Math.abs(a)>.54||rel[1].y/height<.09||rel[1].y/height>.39)
   throw Error('Keep your head upright and look straight at the camera.')
 const scale=clamp(178/height,144/span,166/span), factorY=clamp(scale*height,164,194)/height
 const edge=(rel[234].z+rel[454].z)*.5, sideSlope=(rel[454].z-rel[234].z)/span
 const pts=rel.map((u,i)=>{
  const base=topology.base[i], bx=base[0]*10,by=(base[1]-2.664)*10,bz=(base[2]+2.43)*10
  return V(lerp(u.x*scale,bx,.11),lerp(-u.y*factorY,by,.13),lerp((edge-u.z+sideSlope*u.x)*scale,bz,.33))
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
    const weight=fade(thick*.025,thick,Math.sqrt((x-u-f*dx)**2+(y-v-f*dy)**2))
    if(weight>=1)continue
    for(let t=0;t<3;t++){
     const idx=(y*N+x)*4+t
     src[idx]=lerp(lerp(rim[i][t],rim[j][t],f),src[idx],weight)
    }
   }
  }
 }
 ctx.putImageData(img,0,0)
 return {face:texture(c),points:pts,uv,rim,skin,detail:Math.round(Math.min(ww,hh))}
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
function smooth(pts:T.Vector3[],uv:number[],tri:number[]){
 // Smooth the depth between landmarks while preserving the exact projected photo coordinates.
 const edges=new Map<string,number[]>(),out:number[]=[]
 for(let t=0;t<tri.length;t+=3){
  for(let i=0;i<3;i++){
   let a=tri[t+i],b=tri[t+(i+1)%3],c=tri[t+(i+2)%3]
   const key=Math.min(a,b)+'-'+Math.max(a,b)
   if(!edges.has(key))edges.set(key,[a,b,pts.length+edges.size])
   edges.get(key)!.push(c)
  }
 }
 for(const [a,b,i,c,d] of edges.values()){
  const P=pts[a].clone().lerp(pts[b],.5)
  if(d!==undefined)P.z=lerp(P.z,(pts[c].z+pts[d].z)/2,.105)
  pts[i]=P
  uv.push((uv[2*a]+uv[2*b])*.5,(uv[2*a+1]+uv[2*b+1])*.5)
 }
 const mid=(a:number,b:number)=>edges.get(Math.min(a,b)+'-'+Math.max(a,b))![2]
 for(let t=0;t<tri.length;t+=3){
  const a=tri[t],b=tri[t+1],c=tri[t+2],x=mid(a,b),y=mid(b,c),z=mid(c,a)
  out.push(a,x,z,x,b,y,z,y,c,x,y,z)
 }
 return geo(pts.flatMap(p=>p.toArray()),uv,out)
}
function skull(s:Surface,style:Hair,hair:string){
 const {points,skin,rim,rear}=s
 const pigment=new T.Color(hair).convertLinearToSRGB().toArray().map(v=>v*255)
 // Meridians from the fitted face to the occiput. Half-rings in millimetres.
 const A=[[0,98,45],[29,93,43],[50,81,40],[66,67,32],[75,53,21],[79,36,10],[80,19,0],[81,3,-11],[80,-16,-17],[78,-32,-18],[75,-49,-19],[71,-63,-18],[66,-78,-15],[59,-88,-9],[50,-97,0],[40,-104,10],[30,-109,17],[17,-112,21],[0,-113,23]]
 const B=[[0,113,-17],[29,108,-18],[49,99,-19],[65,83,-21],[76,65,-24],[81,45,-26],[83,24,-29],[82,6,-34],[79,-11,-36],[76,-26,-37],[72,-40,-39],[68,-51,-40],[62,-62,-39],[54,-70,-37],[46,-79,-32],[36,-85,-30],[25,-90,-26],[13,-92,-24],[0,-93,-23]]
 // Extrapolate the unobserved profile from the fitted cheek span, facial
 // height and nose projection. Keep the back within a plausible head envelope.
 const breadth=clamp((points[454].x-points[234].x)/153,.92,1.08)
 const rise=clamp((points[10].y-points[152].y)/177,.92,1.09)
 const projection=clamp((points[1].z-(points[234].z+points[454].z)/2)/99,.8,1.2)
 const depth=.45*breadth+.35*rise+.2*projection
 const rearWidth=rear?lerp(breadth,rear.breadth,.48):breadth
 const curves=oval.map((j,i)=>{
  const h=Math.min(i,36-i),sgn=i>18?-1:1,at=(v:number[])=>V(sgn*v[0],v[1],v[2])
  const r=points[j],one=at(A[h]),two=at(B[h])
  one.x*=breadth;two.x*=lerp(breadth,rearWidth,.5)
  one.y*=rise;two.y*=rise;two.z*=depth
  if(h>4&&h<12)one.x=sgn*Math.max(Math.abs(one.x),Math.abs(r.x)+1)
  const theta=Math.PI*i/18
  const third=V(67*Math.sin(theta)*rearWidth,(11+79*Math.cos(theta))*rise,(-78+9*Math.cos(theta))*depth)
  const fourth=V(39*Math.sin(theta)*rearWidth,(8+45*Math.cos(theta))*rise,(-107+2*Math.cos(theta))*depth)
  return new T.CatmullRomCurve3([r,one,two,third,fourth,V(0,8*rise,-119*depth)],false,'catmullrom',.48)
 })
 const hairAt=(u:number,v:number,y:number)=>{
  if(style==='bare')return 0
  const k=Math.min(u,36-u)
  const threshold=k<4? .037+Math.sin(k*1.9)*.009 : k<7?lerp(.04,.105,(k-4)/3):lerp(.105,.49,clamp((k-7)/4))
  const edge=threshold+(style==='short'?0:.035)
  return fade(edge-.025,edge+.014,v)*fade(-82,-67,y)
 }
 const C=144,R=50,pos:number[]=[],uv:number[]=[],id:number[]=[]
 const grid=(u:number,v:number)=>{
  const index=Math.floor(u)%36,t=u%1
  const q=curves[index].getPoint(v).lerp(curves[(index+1)%36].getPoint(v),t)
  if(v>.001){
   const soft=curves[(index+35)%36].getPoint(v).lerp(curves[(index+2)%36].getPoint(v),.5)
   q.lerp(soft,fade(0,.14,v)*.025)
  }
  return q
 }
 for(let j=0;j<=R;j++)for(let i=0;i<=C;i++){
  const u=i*36/C,v=j/R,q=grid(u,v)
  const thickness=hairAt(u,v,q.y)*(style==='short'?6:.95)
  // Keep relief continuous where meridians converge at the back.
  const tuft=Math.sin(q.x*.34+q.y*.073)*Math.sin(q.z*.16-q.y*.08)
  q.addScaledVector(q.clone().normalize(),thickness*(1+.042*tuft))
  pos.push(q.x,q.y,q.z);uv.push(i/C,1-v)
  if(i<C&&j<R){const a=j*(C+1)+i,b=a+C+1;id.push(a,a+1,b,a+1,b+1,b)}
 }
 const geometry=geo(pos,uv,id)
 // Weld shading across duplicate UV seam vertices and the pole.
 const normal=geometry.getAttribute('normal')
 const along=V(0,0,0),other=V(0,0,0)
 for(let row=1;row<R;row++){
  const a=row*(C+1),b=a+C
  along.fromBufferAttribute(normal,a).add(other.fromBufferAttribute(normal,b)).normalize()
  normal.setXYZ(a,along.x,along.y,along.z);normal.setXYZ(b,along.x,along.y,along.z)
 }
 for(let i=0;i<=C;i++)normal.setXYZ(R*(C+1)+i,0,0,-1)
 const w=1024,h=512,c=sheet(w,h),ctx=c.getContext('2d')!,pixels=ctx.createImageData(w,h)
 let seed=73213
 const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const wave=Array.from({length:w-1},()=>next()-.5)
 // In a rear camera the subject's +X points left on screen. Project the
 // masked field onto the actual skull, not a rectangle in the UV atlas.
 // Premultiply confidence so a rejected sample cannot darken a nearby pixel.
 const tint=rear?new Float32Array((C+1)*(R+1)*4):undefined
 if(rear&&tint){
  const {size,field}=rear
  for(let i=0;i<pos.length/3;i++){
   const x=clamp(.5-pos[3*i]/(172*rearWidth))*(size-1)
   const y=clamp(.5-(pos[3*i+1]/rise-10)/202)*(size-1)
   const k=4*(Math.round(x)+size*Math.round(y))
   const weight=field[k+3]/255*fade(30,87,-pos[3*i+2]/depth)
   for(let ch=0;ch<3;ch++)tint[4*i+ch]=field[k+ch]*weight
   tint[4*i+3]=weight
  }
 }
 for(let i=0;i<w;i++){
  const u=i*36/(w-1),k=Math.floor(u)%36,a=i*C/(w-1)
  const x=Math.floor(a),x1=Math.ceil(a),fx=a-x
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
   const hairMix=hairAt(u,v+.013*rand+.005*tuft,f)
   for(let t=0;t<3;t++){
    const edge=lerp(rim[k][t],rim[(k+1)%36][t],u%1)
    const shade=lerp(edge,skin[t]*.945,.72*fade(0,.23,v)+.28*fade(.23,.68,v))
    let tone=lerp(shade+rand*9,pigment[t]*(.88+tuft*.35+rand*.50)+rand*14,hairMix)
    if(tint){
     const k=4*p00,l=4*p10,m=4*p01,n=4*p11
     const top=lerp(tint[k+t]-tone*tint[k+3],tint[l+t]-tone*tint[l+3],fx)
     const bottom=lerp(tint[m+t]-tone*tint[m+3],tint[n+t]-tone*tint[n+3],fx)
     tone+=lerp(top,bottom,fy)*(.15+.62*hairMix)
    }
    pixels.data[(j*w+i)*4+t]=tone
   }
   pixels.data[(j*w+i)*4+3]=255
  }
 }
 ctx.putImageData(pixels,0,0)
 return surfaceMesh(geometry,texture(c),'Scalp')
}
function ear(side:number,skin:number[],width:number){
 const pos:number[]=[],id:number[]=[],col:number[]=[],N=52
 const pigment=new T.Color(...skin.map(v=>v/255) as [number,number,number]).convertSRGBToLinear()
 // Sculpt the lobule, helix and concha as a continuous surface.
 const rows=[[.01,-4,.62],[.21,-3,.64],[.36,.4,.83],[.52,2,.96],[.67,-.3,.73],[.76,-1,.68],[.86,2,1.03],[.94,3,1.06],[1,0,.9],[.88,-4,.77],[.03,-7,.72]]
 for(const [k,[r,z,v]] of rows.entries())for(let i=0;i<N;i++){
  const t=2*Math.PI*i/N,sy=Math.cos(t),sx=Math.sin(t)
  const a=r*(sx*(12+sy*2)+sy*3),y=r*31*sy
  pos.push(side*(width+5+a*.79+z*.6),y-24,-3-a*.65+z*.79-y*.16)
  col.push(pigment.r*v,pigment.g*v*.91,pigment.b*v*.91)
  if(k>0){const b=k*N+i,e=k*N+(i+1)%N;id.push(b-N,b,e,e,e-N,b-N)}
 }
 const g=geo(pos,[],side>0?id:id.reverse());g.setAttribute('color',new T.Float32BufferAttribute(col,3))
 const m=new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.8,side:T.DoubleSide}))
 m.name=side>0?'Ear_L':'Ear_R';return m
}
export function createHead(s:Surface,hair:Hair,hue:string){
 const root=new T.Group();root.name='TPG_Head'
 const mm=new T.Group();mm.name='HeadGeometry';mm.scale.setScalar(.001);root.add(mm)
 const face=surfaceMesh(smooth(s.points.slice(),s.uv.slice(),topology.faces),s.face,'Portrait')
 const back=skull(s,hair,hue)
 const fn=face.geometry.getAttribute('normal'),bn=back.geometry.getAttribute('normal')
 const normal=V(0,0,0)
 for(let i=0;i<144;i++){
  const f=i%144/4,q=Math.floor(f)
  const read=(index:number)=>V(0,0,0).fromBufferAttribute(fn,oval[index%36])
  const mix=(index:number)=>read(index).add(V(0,0,0).fromBufferAttribute(bn,(index%36)*4)).normalize()
  normal.copy(mix(q)).lerp(mix(q+1),f%1).normalize()
  if(i%4===0)fn.setXYZ(oval[q],normal.x,normal.y,normal.z)
  bn.setXYZ(i,normal.x,normal.y,normal.z)
 }
 bn.setXYZ(144,bn.getX(0),bn.getY(0),bn.getZ(0))
 mm.add(face,back)
 for(const side of [-1,1])mm.add(ear(side,s.skin,Math.abs(s.points[side<0?234:454].x)))
 return root
}
