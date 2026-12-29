import {BufferGeometry,Color,Float32BufferAttribute,MathUtils,Mesh,MeshStandardMaterial} from 'three'
import type {Photo} from './multiView'

const {lerp,clamp,smoothstep}=MathUtils
type RGB=[number,number,number]
type EarFit={
 height:number,centerY:number,flare:number,lobe:number,breadth:number,setback:number,
 tones:Uint8ClampedArray,oblique:boolean
}
export type EarFits={left?:EarFit,right?:EarFit}
const cols=16,rows=24
const median=(a:number[])=>a.sort((a,b)=>a-b)[a.length>>1]
const difference=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])

// Face landmarks end at the cheek. Trace outward from the actual cheek
// line to the first clean wall pixel. Do this once when fitting the head.
function frame(photo:Photo){
 const {image,points}=photo
 const scale=Math.min(1,640/Math.max(image.width,image.height))
 const w=Math.round(image.width*scale),h=Math.round(image.height*scale)
 if(Math.min(w,h)<140)return
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const ctx=canvas.getContext('2d',{willReadFrequently:true})!
 ctx.drawImage(image,0,0,w,h)
 const rgba=ctx.getImageData(0,0,w,h).data
 canvas.width=canvas.height=1
 return {points,w,h,rgba}
}
type Frame=NonNullable<ReturnType<typeof frame>>
function trace({points,w,h,rgba}:Frame,sign:number,skin:number[]){
 const position=(i:number)=>({x:points[i].x*w,y:points[i].y*h})
 const p=position(10),q=position(152)
 const px=Math.hypot(p.x-q.x,p.y-q.y)/178
 if(!(px>.55))return
 const rail=(sign>0?[251,356,454,323,361,288,397]:[21,127,234,93,132,58,172]).map(position)
 const y0=rail[2].y
 const eye=(position(sign>0?263:33).y-y0)/px
 if(rail[2].x<8*px||w-rail[2].x<8*px)return
 const color=(x:number,y:number):RGB=>{
  const k=4*(w*Math.round(y)+Math.round(x))
  return [rgba[k],rgba[k+1],rgba[k+2]]
 }
 const border=Array.from({length:21},(_,i)=>color(sign>0?w-3:2,y0+px*(-34+i*4)))
 const wall=[0,1,2].map(c=>median(border.map(rgb=>rgb[c])))
 const noise=median(border.map(rgb=>difference(rgb,wall)))
 if(noise>24||difference(wall,skin)<38)return
 const cutoff=Math.max(22,noise*2.3+8)
 const raw=(x:number,y:number)=>{
  if(x<1||x>w-2||y<1||y>h-2||rgba[4*(w*Math.round(y)+Math.round(x))+3]<225)return
  const rgb=color(x,y)
  if(difference(wall,rgb)>cutoff)return rgb
 }
 function section(offset:number){
  const y=y0+offset*px
  const i=rail.findIndex(p=>p.y>=y)
  if(i<1)return
  const a=rail[i-1],b=rail[i]
  const x=lerp(a.x,b.x,(y-a.y)/(b.y-a.y))
  let end=0
  while(end<58*px&&raw(x+sign*end,y))end++
  const outer=x+sign*(end+3)
  if(outer<1||outer>w-2||end>=58*px||raw(outer,y))return
  return {width:end/px,read(u:number){
   if(u*px<1.5||u*px>end-2)return
   const rgb=raw(x+sign*u*px,y)
   if(!rgb)return
   // Preserve natural local shading, reject foreground with an unrelated hue.
   const light=(rgb[0]+rgb[1]+rgb[2])/(skin[0]+skin[1]+skin[2]+1)
   if(light<.33||light>1.42||difference(rgb,skin.map(v=>v*light))>52)return
   return rgb
  }}
 }
 const samples=Array.from({length:92},(_,i)=>section(i-34))
 return {eye,at:(offset:number)=>samples[34+Math.round(offset)]}
}

type Trace=NonNullable<ReturnType<typeof trace>>
function peak(view:Trace){
 let widest=0,level=0
 for(let y=-18;y<=19;y++){
  const a=view.at(y-1),b=view.at(y),c=view.at(y+1)
  if(!a||!b||!c)continue
  const breadth=median([a.width,b.width,c.width])
  if(breadth>widest){widest=breadth;level=y}
 }
 return {widest,level}
}

type SidePhoto=Photo & {yaw?:number}
function fit(front:Frame,skin:number[],sign:number,side?:SidePhoto):EarFit|undefined{
 const view=trace(front,sign,skin)
 if(!view)return
 const {widest,level}=peak(view)
 if(widest<6||widest>27)return
 // A visible pinna bulges outward and narrows again towards the lobe.
 // Reject straight cheeks, hoods, cropped edges and hair over the ear.
 const cutoff=Math.max(2.5,widest*.32)
 let top=level,bottom=level
 while(top>-34&&(view.at(top-1)?.width??0)>cutoff)top--
 while(bottom<56&&(view.at(bottom+1)?.width??0)>cutoff)bottom++
 if(top<=-34||top>2||bottom>=56||bottom-top<28||bottom-top>74)return
 const height=clamp(bottom-top+8,51,68)
 const centerY=clamp(view.eye-(top+bottom+4)*.5,-34,-13)
 const lower=view.at(lerp(top,bottom,.8))?.width??widest*.5
 const lobe=clamp(lower/widest,.29,.69)
 const profileImage=side&&frame(side)
 const angled=profileImage&&trace(profileImage,sign,skin)
 const extent=angled?peak(angled).widest:0
 // Oblique views reveal the bowl and part of the temporal scalp. Only use
 // the near profile, with a bounded influence on the inferred depth.
 const projected=extent>=widest+4&&extent<49?extent:0
 const tones=new Uint8ClampedArray(rows*cols*4)
 let visible=0,profile=0
 for(let j=0;j<rows;j++){
  const v=(j+.5)/rows,offset=lerp(top,bottom,v)
  const a=view.at(offset),b=angled?.at(offset)
  if(!a)continue
  for(let i=0;i<cols;i++){
   const u=(i+.5)/cols
   const near=a.read(a.width*u)
   const turned=projected&&b?b.read(b.width-(1-u)*projected*.86):undefined
   if(near)visible++
   if(turned)profile++
   if(!near&&!turned)continue
   const k=4*(j*cols+i)
   for(let c=0;c<3;c++)tones[k+c]=near&&turned?lerp(near[c],turned[c],.75):(turned??near)![c]
   tones[k+3]=255
  }
 }
 if(visible<cols*rows*.38)return
 const oblique=profile>cols*rows*.42
 const breadth=oblique?clamp(29+(projected-31)*.38,26,35):29
 // The front gives the lateral prominence. Subtract its foreshortened
 // component from the turned outline to recover the helix's depth behind
 // the cheek. Subtract the crest-to-centre distance along the tilted ear.
 const yaw=-sign*(side?.yaw??0)*Math.PI/180
 let setback=11
 if(oblique&&yaw>.37&&yaw<1.13){
  const crest=(projected-widest*Math.cos(yaw))/Math.sin(yaw)
  if(crest>7&&crest<62)setback=clamp(lerp(11,crest-.41*breadth,.65),8,25)
 }
 return {height,centerY,flare:clamp(widest,10,21),lobe,breadth,setback,tones,oblique}
}

export function scanEars(front:Photo,skin:number[],sides?:{left:SidePhoto,right:SidePhoto}):EarFits{
 const face=frame(front)
 return face?{left:fit(face,skin,1,sides?.left),right:fit(face,skin,-1,sides?.right)}:{}
}

// A single closed surface in millimetres per side. The cartilage profile
// is an anatomical prior. The outline, shade and prominence use the fit.
// Local +u points posteriorly and +v towards the crown.
const rim=[
 [.03,1],[.55,.97],[.90,.78],[1,.51],[.96,.26],[.84,.03],
 [.69,-.17],[.58,-.42],[.45,-.68],[.22,-.90],[-.07,-1],
 [-.40,-.97],[-.61,-.81],[-.64,-.60],[-.66,-.39],[-.82,-.18],
 [-.94,.10],[-.99,.37],[-.89,.63],[-.66,.84],[-.35,.96]
]
const hill=(x:number,y:number)=>Math.exp(-(x*x+y*y))
// Halfway points on a closed Catmull-Rom curve keep the crest smooth.
const contour=rim.flatMap((p,i)=>{
 const at=(offset:number)=>rim[(i+offset+rim.length)%rim.length]
 return [p,p.map((x,k)=>(9*(x+at(1)[k])-at(-1)[k]-at(2)[k])/16)]
})
const spine=[.97,.89,.68,.44,.22]
export function ear(side:number,skin:number[],width:number,fits?:EarFits,scalp?:BufferGeometry){
 const fit=side>0?fits?.left:fits?.right
 const height=fit?.height??60,centerY=fit?.centerY??-24
 const breadth=fit?.breadth??29,flare=fit?.flare??15
 // The photographed crest can sit behind the widest part of the temple.
 // Anchor the bowl just outside the fitted skull at this depth and adjust
 // its tilt so the posterior rim retains its frontal prominence.
 const setback=fit?.setback??11
 const base=width+3+(flare-15)*.44
 let lift=0
 if(fit?.oblique&&scalp){
  const p=scalp.getAttribute('position')
  let closest=Infinity
  for(let i=0;i<p.count;i++){
   if(side*p.getX(i)<0)continue
   const d=(p.getY(i)-centerY)**2+(p.getZ(i)+setback)**2
   if(d>=closest)continue
   closest=d
   lift=clamp(side*p.getX(i)+4.5-base,0,4)
  }
 }
 const tilt=.57-lift/(breadth*.5+4),along=Math.sqrt(1-tilt*tilt)
 const pigment=new Color(skin[0]/255,skin[1]/255,skin[2]/255).convertSRGBToLinear()
 const positions:number[]=[],colors:number[]=[],indices:number[]=[]
 const count=contour.length
 const sample=new Color(),patch=new Color()
 function point(u:number,v:number,r:number,back:boolean){
  const upper=smoothstep(v,-.69,-.17)
  const lobe=1+((fit?.lobe??.47)-.47)*(1-upper)
  const helix=upper*smoothstep(u+.65*v,-.92,-.35)*hill((r-.88)/.095,0)
  const bowl=hill((u+.14)/.40,(v+.11)/.33)
  const stem=hill((u-.33+.15*v)/.15,(v-.04)/.53)
  const fork=hill((v-.32+.35*u)/.12,(u-.03)/.42)+hill((u-.08+.67*(v-.41))/.13,(v-.46)/.26)
  const tragus=hill((u+.52)/.18,(v+.10)/.18)
  const antitragus=hill((u+.03)/.19,(v+.43)/.13)
  const crus=hill((v-.12+.31*u)/.09,(u+.47)/.32)
  const canal=hill((u+.31)/.13,(v+.19)/.12)
  const fold=stem+fork*.68+tragus*1.21+antitragus*.82+crus*.81
  const rimRound=Math.sqrt(Math.max(0,1-r**4))
  const z=back?-8*rimRound:(1.2+fold*3.3+helix*5-bowl*2.8-canal*1.1)*rimRound
  const a=u*breadth*.5*lobe+v*4.3
  const x=base+lift+a*tilt+z*along
  positions.push(side*x,centerY+height*v*.5,-setback-a*along+z*tilt)
  const shade=back ? .77 : .90+.07*helix+.074*fold-.23*bowl-.31*canal-.13*upper*hill((r-.72)/.11,0)
  sample.copy(pigment)
  if(fit&&!back&&!fit.oblique){
   const i=clamp(Math.floor((u*.5+.5)*cols),0,cols-1)
   const j=clamp(Math.floor((.5-v*.5)*rows),0,rows-1)
   const k=(j*cols+i)*4,t=fit.tones
   if(t[k+3])sample.lerp(patch.setRGB(t[k]/255,t[k+1]/255,t[k+2]/255).convertSRGBToLinear(),.24)
  }else if(fit&&!back){
   // Sample the measured bowl continuously. Ignore absent taps instead
   // of stamping hard-edged colour cells around the helix.
   const x=clamp((u*.5+.5)*cols-.5,0,cols-1),y=clamp((.5-v*.5)*rows-.5,0,rows-1)
   const i=Math.min(cols-2,Math.floor(x)),j=Math.min(rows-2,Math.floor(y))
   let weight=0,red=0,green=0,blue=0
   const t=fit.tones
   for(let a=i;a<=i+1;a++)for(let b=j;b<=j+1;b++){
    const k=4*(b*cols+a)
    const w=(1-Math.abs(x-a))*(1-Math.abs(y-b))*t[k+3]/255
    weight+=w;red+=t[k]*w;green+=t[k+1]*w;blue+=t[k+2]*w
   }
   if(weight){
    patch.setRGB(red/(weight*255),green/(weight*255),blue/(weight*255)).convertSRGBToLinear()
    sample.lerp(patch,weight*.65)
   }
  }
  // The neck adapter reads vertex zero as the unmodified inner-ear tone.
  if(positions.length===3)colors.push(.62*pigment.r,.62*.91*pigment.g,.62*.91*pigment.b)
  else colors.push(sample.r*shade,sample.g*shade*.91,sample.b*shade*.91)
 }
 point(0,0,0,false)
 let previous=0
 for(let j=1;j<=25;j++){
  const back=j>20,r=back?spine[j-21]:j/20
  const start=positions.length/3
  for(let i=0;i<count;i++){
   const [u,v]=contour[i]
   point(r*u,r*v,r,back)
   const x=start+i,y=start+(i+1)%count
   if(!previous)indices.push(0,y,x)
   else{
    const p=previous+i,q=previous+(i+1)%count
    indices.push(p,q,x,q,y,x)
   }
  }
  previous=start
 }
 const end=positions.length/3
 point(0,0,0,true)
 for(let i=0;i<count;i++)indices.push(end,previous+i,previous+(i+1)%count)
 if(side<0)indices.reverse()
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
 geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
 geometry.setIndex(indices)
 geometry.computeVertexNormals()
 const result=new Mesh(geometry,new MeshStandardMaterial({vertexColors:true,roughness:.81}))
 result.name=side>0?'Ear_L':'Ear_R'
 return result
}
