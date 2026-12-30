import {BufferGeometry,Color,DataTexture,Float32BufferAttribute,LinearFilter,LinearMipmapLinearFilter,SRGBColorSpace,MathUtils,Mesh,MeshStandardMaterial,Vector3} from 'three'
import type {Calibrated,Photo} from './multiView'
import {wallGradient} from './wallGradient'
import {sourcePatch} from './sourcePatch'

const {lerp,clamp,smoothstep}=MathUtils
type RGB=[number,number,number]
type EarFit={
 height:number,centerY:number,flare:number,lobe:number,breadth:number,setback:number,
 tones:Uint8ClampedArray,oblique:boolean,outline:number[],crest?:number,detail?:Uint8Array,
 detailScale?:number,
 registered?:ReturnType<typeof registeredRim>
}
export type EarFits={left?:EarFit,right?:EarFit}
const cols=16,rows=24,detailWidth=64,detailHeight=96
const median=(a:number[])=>a.sort((a,b)=>a-b)[a.length>>1]
const difference=(a:number[],b:number[])=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2])
function skinTone(rgb:RGB,skin:number[],interior:boolean){
 const light=(rgb[0]+rgb[1]+rgb[2])/(skin[0]+skin[1]+skin[2]+1)
 return light>=(interior ? .18 : .33)&&light<=1.42&&
  Math.hypot(rgb[0]-skin[0]*light,rgb[1]-skin[1]*light,rgb[2]-skin[2]*light)<=52
}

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
 return {points,w,h,rgba,gradient:wallGradient(rgba,w,h),sx:image.width/w,sy:image.height/h}
}
type Frame=NonNullable<ReturnType<typeof frame>>
function trace({points,w,h,rgba,sx,sy,gradient}:Frame,sign:number,skin:number[]){
 const position=(i:number)=>({x:points[i].x*w,y:points[i].y*h})
 const p=position(10),q=position(152)
 const px=Math.hypot(p.x-q.x,p.y-q.y)/178
 if(!(px>.55))return
 const rail=(sign>0?[251,356,454,323,361,288,397]:[21,127,234,93,132,58,172]).map(position)
 const y0=rail[2].y
 const eye=(position(sign>0?263:33).y-y0)/px
 if(rail[2].x<8*px||w-rail[2].x<8*px)return
 const border=Array.from({length:21},(_,i)=>4*(w*Math.round(y0+px*(-34+i*4))+(sign>0?w-3:2)))
 // Transparent RGB is arbitrary. Trust only the alpha outline on that
 // side, even if the encoder stored the ear colour in transparent pixels.
 const cutout=border.every(k=>rgba[k+3]<48)
 const wall=[0,1,2].map(c=>median(border.map(k=>rgba[k+c])))
 const noise=gradient?.noise??median(border.map(k=>difference([rgba[k],rgba[k+1],rgba[k+2]],wall)))
 if(!cutout&&(noise>24||difference(gradient?.at(rail[2].x,y0)??wall,skin)<38))return
 const cutoff=Math.max(22,noise*2.3+8)
 const raw=(x:number,y:number)=>{
  if(x<1||x>w-2||y<1||y>h-2)return
  const u=Math.round(x),v=Math.round(y),k=4*(w*v+u)
  if(rgba[k+3]<225)return
  const rgb:RGB=[rgba[k],rgba[k+1],rgba[k+2]]
  if(cutout||(gradient?gradient.distanceSq(u,v,k)>cutoff**2:difference(wall,rgb)>cutoff))return rgb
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
  const edge=(Math.round(x+sign*end)-sign*.5)*sx
  return {width:end/px,edge,read(u:number,interior=false){
   if(u*px<1.5||u*px>end-2)return
   const rgb=raw(x+sign*u*px,y)
   if(!rgb)return
   // Preserve natural local shading, reject foreground with an unrelated hue.
   if(skinTone(rgb,skin,interior))return rgb
  }}
 }
 const samples=Array.from({length:92},(_,i)=>section(i-34))
 return {eye,y0:y0*sy,px:px*sy,pxX:px*sx,sx,sy,sign,at:(offset:number)=>samples[34+Math.round(offset)]}
}

type Trace=NonNullable<ReturnType<typeof trace>>
function peak(view:Trace,start=-18,end=19){
 let widest=0,level=0
 for(let y=start;y<=end;y++){
  const a=view.at(y-1),b=view.at(y),c=view.at(y+1)
  if(!a||!b||!c)continue
  const breadth=median([a.width,b.width,c.width])
  if(breadth>widest){widest=breadth;level=y}
 }
 return {widest,level}
}

// Follow each frontal rim pixel along its camera ray until it meets the
// near silhouette. This keeps both cheek landmark drift and head roll out
// of the inferred depth. Keep only a few robust bands, never the photos.
function registeredRim(view:Trace,angled:Trace,sign:number,top:number,bottom:number,fit:EarFit,cameras:Calibrated[]){
 const f=cameras.find(c=>c.direction==='front')?.camera
 const a=cameras.find(c=>c.direction===(sign>0?'left':'right'))?.camera
 if(!f||!a||Math.max(f.error,a.error)>6)return
 const baseline=f.w.dot(a.u)
 if(-sign*baseline<.3)return
 const points:{t:number,x:number,depth:number}[]=[]
 for(let i=top+1;i<bottom;i++){
  const row=view.at(i)
  if(!row?.read(row.width-3,true))continue
  const p=f.center.clone().addScaledVector(f.u,(row.edge-f.origin.x)/f.s)
   .addScaledVector(f.v,(-view.y0-i*view.px-f.origin.y)/f.s)
  p.addScaledVector(f.w,(-fit.setback-fit.breadth*.4-p.z)/f.w.z)
  // Pitch and roll move the projected row as the estimate moves in Z.
  for(let step=0;step<3;step++){
   const q=p.clone().sub(a.center)
   const offset=(-a.origin.y-a.s*a.v.dot(q)-angled.y0)/angled.px
   const near=angled.at(offset)
   if(!near?.read(near.width-3,true))break
   const delta=((near.edge-a.origin.x)/a.s-a.u.dot(q))/baseline
   p.addScaledVector(f.w,delta)
   if(Math.abs(delta)<1){
    if(-p.z>5&&-p.z<70)points.push({t:.5+(fit.centerY-p.y)/fit.height,x:p.x*sign,depth:-p.z})
    break
   }
  }
 }
 const crest=points.filter(p=>p.t>.12&&p.t<.4).map(p=>p.depth)
 if(crest.length<6)return
 const depth=median(crest)
 if(median(crest.map(d=>Math.abs(d-depth)))>4)return
 const widths=points.map(p=>({t:p.t,edge:p.x}))
 // The frontal and turned silhouettes generally touch different points
 // on the curled rim. Keep the second support line, not just one depth
 // at the crown. Subtract the common vertical term at each horizontal cut.
 const axisX=a.u.x,axisZ=-sign*a.u.z
 const profile=axisZ>.3?points.map(p=>({t:p.t,edge:p.x*axisX+p.depth*axisZ})):[]
 return {setback:depth-.4*fit.breadth,widths,profile,axisX,axisZ}
}

type SidePhoto=Photo & {yaw?:number}
function fit(front:Frame,skin:number[],sign:number,side?:SidePhoto,cameras?:Calibrated[]):EarFit|undefined{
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
 const centerY=clamp(view.eye-(top+bottom+6)*.5,-36,-13)
 const lower=view.at(lerp(top,bottom,.8))?.width??widest*.5
 const lobe=clamp(lower/widest,.29,.69)
 const profileImage=side&&frame(side)
 const angled=profileImage&&trace(profileImage,sign,skin)
 // A turned view also exposes the hair above the ear. Search the band
 // of the observed frontal crest, not the widest point of the temple.
 const shift=angled?clamp(Math.round(angled.eye-view.eye),-5,5):0
 const extent=angled?peak(angled,Math.max(top+3,level-7)+shift,Math.min(bottom-4,level+8)+shift).widest:0
 // Oblique views reveal the bowl and part of the temporal scalp. Only use
 // the near profile, with a bounded influence on the inferred depth.
 const projected=extent>=widest+4&&extent<49?extent:0
 const tones=new Uint8ClampedArray(rows*cols*4)
 let visible=0,profile=0
 for(let j=0;j<rows;j++){
  const v=(j+.5)/rows,offset=lerp(top,bottom,v)
  const a=view.at(offset),b=angled?.at(offset+shift)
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
 let setback=11,crest:number|undefined
 if(oblique&&yaw>.37&&yaw<1.13){
  const depth=(projected-widest*Math.cos(yaw))/Math.sin(yaw)
  if(depth>7&&depth<62){
   crest=depth-.41*breadth
   setback=clamp(lerp(11,crest,.65),8,25)
  }
 }
 const outline=Array.from({length:13},(_,i)=>{
  const y=lerp(top,bottom,i/12)
  const widths=[-1,0,1].map(d=>view.at(clamp(y+d,top,bottom))?.width??0)
  return clamp(median(widths)/widest,0,1)
 })
 const patch=oblique&&angled&&side?earDetail(angled,skin,top+shift,bottom+shift,breadth,side.image):undefined
 const result:EarFit={height,centerY,flare:clamp(widest,10,21),lobe,breadth,setback,tones,oblique,outline,crest,...patch}
 if(oblique&&angled&&cameras)result.registered=registeredRim(view,angled,sign,top,bottom,result,cameras)
 return result
}

export function scanEars(front:Photo,skin:number[],sides?:{left:SidePhoto,right:SidePhoto},cameras?:Calibrated[]):EarFits{
 const face=frame(front)
 return face?{left:fit(face,skin,1,sides?.left,cameras),right:fit(face,skin,-1,sides?.right,cameras)}:{}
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
// Intersect a normalized height with the same helix outline used by the
// geometry. Photo columns are measured inwards from the visible outer rim.
// Keeping that reference at every height prevents a drifting cheek from
// sliding the ear canal or a second ear onto the lobe.
function span(v:number){
 let lo=1,hi=-1
 for(let i=0;i<contour.length;i++){
  const a=contour[i],b=contour[(i+1)%contour.length]
  if((v-a[1])*(v-b[1])>0||a[1]===b[1])continue
  const x=lerp(a[0],b[0],(v-a[1])/(b[1]-a[1]))
  lo=Math.min(x,lo);hi=Math.max(x,hi)
 }
 return {lo,hi}
}

function earDetail(view:Trace,skin:number[],top:number,bottom:number,breadth:number,image:HTMLCanvasElement){
 // Keep the low-res silhouette for registration. Only a visible near ear
 // gets a temporary full-resolution readback, never the whole photograph.
 const mid=(top+bottom)/2,anchor=view.at(mid)
 const {pxX,px,sx,sy,sign,y0}=view
 const sample=anchor&&Math.min(sx,sy)>=1.25
  ?sourcePatch(image,anchor.edge-sign*pxX*breadth/2,y0+mid*px,65*pxX,(bottom-top+4)*px)
  :undefined
 const detailScale=sample&&pxX*breadth>=96&&px*(bottom-top)>=144?1.5:1
 const w=detailWidth*detailScale,h=detailHeight*detailScale
 const data=new Uint8Array(w*h*4)
 for(let j=0;j<h;j++){
  const t=(j+.5)/h,y=lerp(top,bottom,t)
  const {lo,hi}=span(1-2*t)
  const a=view.at(Math.floor(y)),b=view.at(Math.ceil(y))
  const f=y-Math.floor(y)
  const edge=a&&b?lerp(a.edge,b.edge,f)+sx*.5:0
  for(let i=0;i<w;i++){
   const u=(i+.5)*2/w-1,offset=(hi-u)*breadth*.5
   const k=4*(j*w+i)
   const inside=u>lo&&u<hi
   const p=inside&&a?.read(a.width-offset,true),q=inside&&b?.read(b.width-offset,true)
   // Both bracketing rows must authorize the tap. Thin strands or holes
   // in the larger crop cannot bypass the alpha and pigment checks.
   const rgb=p&&q&&sample?.(edge-sign*offset*pxX,y0+y*px+sy*.5)
   const fine=rgb&&skinTone(rgb,skin,true)?rgb:undefined
   const mix=smoothstep(offset,0,2)*smoothstep(u-lo,0,.16)*.84
   for(let ch=0;ch<3;ch++){
    const color=fine?fine[ch]:p&&q?lerp(p[ch],q[ch],f):p?p[ch]:q?q[ch]:skin[ch]
    data[k+ch]=Math.round(lerp(skin[ch],color,mix))
   }
   data[k+3]=255
  }
 }
 return {detail:data,detailScale}
}

// Fit a smooth lateral envelope to the actual pinna, from crest to lobe.
// The cut through the skin stays embedded. Only the exposed bowl and rim
// can move and both faces of the closed mesh receive the same correction.
function fitOutline(positions:number[],indices:number[],side:number,fit:EarFit,width:number){
 const {centerY,height,outline,flare}=fit,last=outline.length-1
 const envelope=outline.map(()=>-Infinity)
 const band=(y:number)=>clamp((.5+(centerY-y)/height)*last,0,last)
 for(let i=0;i<positions.length;i+=3){
  const j=Math.round(band(positions[i+1]))
  envelope[j]=Math.max(envelope[j],side*positions[i])
 }
 const at=(t:number,values:number[])=>{
  const i=Math.min(last-1,Math.floor(t))
  return lerp(values[i],values[i+1],t-i)
 }
 // Intersect the actual triangles with each measured height. A maximum
 // over nearby vertices biases the extent outward on a steep lobe.
 function sections(project:(offset:number)=>number){
  const cuts=outline.map(()=>-Infinity)
  for(let k=0;k<indices.length;k++){
   const a=indices[k]*3,b=indices[k%3===2?k-2:k+1]*3
   const low=band(positions[a+1]),high=band(positions[b+1])
   for(let i=Math.ceil(low);i<high;i++){
    cuts[i]=Math.max(cuts[i],lerp(project(a),project(b),(i-low)/(high-low)))
   }
  }
  // The two tips have no stable cross section.
  cuts[0]=cuts[1];cuts[last]=cuts[last-1]
  return cuts.every(Number.isFinite)?cuts:undefined
 }
 // Estimate a residual at each sample's actual height before taking
 // a median. A median width alone biases slanted or partly occluded rims.
 function correction(points:{t:number,edge:number}[],cuts:number[],i:number){
  const errors:number[]=[]
  for(const {t,edge} of points){
   const y=t*last
   if(y>=1&&y<last-1&&Math.abs(y-i)<.85&&Number.isFinite(edge))errors.push(edge-at(y,cuts))
  }
  if(errors.length>=3)return median(errors)
 }
 const peak=Math.max(...envelope)
 const lateral=fit.registered&&sections(i=>side*positions[i])
 const adjustment=outline.map((w,i)=>{
  const target=lerp(peak,width+flare,.18)-flare*(1-w)
  const prior=.8*clamp(target-envelope[i],-6,6)
  const delta=lateral&&fit.registered&&correction(fit.registered.widths,lateral,i)
  if(delta===undefined)return prior
  // Keep the lateral displacement monotonic through the attachment.
  return clamp(prior+.92*clamp(delta-prior,-4,4),-6,6)
 })
 for(let i=0;i<positions.length;i+=3){
  const t=band(positions[i+1]),j=Math.min(last-1,Math.floor(t))
  const exposure=smoothstep(positions[i]*side-width,-5,7)
  positions[i]+=side*exposure*lerp(adjustment[j],adjustment[j+1],t-j)
 }
 if(!fit.registered?.profile?.length)return
 const {profile,axisX,axisZ}=fit.registered
 if(!Number.isFinite(axisX)||!Number.isFinite(axisZ)||axisZ<=.3)return
 const project=(i:number)=>side*positions[i]*axisX-positions[i+2]*axisZ
 const depth=sections(project)
 if(!depth)return
 const residual=outline.map((_,i)=>{
  const delta=correction(profile,depth,i)
  return delta===undefined?undefined:clamp(delta/axisZ,-6,6)
 })
 // Avoid treating a missing band as a measured compression. Interpolate
 // a single gap and taper to zero at the two tips. Both surfaces follow
 // the same bounded displacement, fading out at the temple.
 const shift=residual.map((d,i)=>{
  if(i===0||i===last)return 0
  if(d===undefined)return .5*((residual[i-1]??0)+(residual[i+1]??0))
  return .6*d+.2*((residual[i-1]??d)+(residual[i+1]??d))
 })
 for(let i=0;i<positions.length;i+=3){
  const t=band(positions[i+1])
  const exposure=smoothstep(project(i)-at(t,depth),-17,-4)
  positions[i+2]-=exposure*at(t,shift)
 }
}

// The triangulated projection is relative to the measured cheek, which
// need not be on the template's zero-depth plane. Share this placement
// with the scalp's photo mask to keep the ear out of the sideburn.
export function earSetback(fit?:EarFit,cheekZ?:number){
 const prior=fit?.crest!==undefined&&cheekZ!==undefined?
  clamp(lerp(fit.setback,fit.crest-cheekZ,.72),8,37):fit?.setback??11
 return fit?.registered?clamp(prior+.85*clamp(fit.registered.setback-prior,-9,9),8,45):prior
}

const spine=[.97,.89,.68,.44,.22]
export function ear(side:number,skin:number[],width:number,fits?:EarFits,scalp?:BufferGeometry,cheekZ?:number){
 const fit=side>0?fits?.left:fits?.right
 const height=fit?.height??60,centerY=fit?.centerY??-24
 const breadth=fit?.breadth??29,flare=fit?.flare??15
 // The photographed crest can sit behind the widest part of the temple.
 // Anchor the bowl just outside the fitted skull at this depth and adjust
 // its tilt so the posterior rim retains its frontal prominence.
 const setback=earSetback(fit,cheekZ)
 const base=width+3+(flare-15)*.44
 let lift=0
 if(fit&&scalp){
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
 // A single centre anchor can bury the forward folds in a broad temple.
 // Sample the fitted scalp at the front of the bowl from lobe to crest.
 // Tilt the front out locally while leaving the measured outer edge fixed.
 function scalpAt(y:number,z:number){
  if(!fit||!scalp)return
  const p=scalp.getAttribute('position')
  let total=0,lateral=0
  for(let k=0;k<p.count;k++){
   const x=p.getX(k)*side
   if(x<width-16)continue
   const d=(p.getY(k)-y)**2+(p.getZ(k)-z)**2
   if(d>=100)continue
   const weight=(1-d/100)**2
   total+=weight;lateral+=weight*x
  }
  if(total)return lateral/total
 }
 const support=Array.from({length:7},(_,i)=>{
  const v=i/3-1,a=-.29*breadth+v*4.3
  const x=scalpAt(centerY+v*height*.5,-setback-a*along)
  return x===undefined?0:clamp(x+3-(base+lift+a*tilt),0,7)
 })
 // The skull narrows behind the ear. Let the back of the bowl reach
 // just inside it without pulling the measured crest or the folds inward.
 const skull=scalpAt(centerY,-setback-8*tilt)
 const inner=base+lift-8*along+support[3]*(1-smoothstep(0,-.57,.4))
 const inset=skull===undefined?0:clamp(inner-skull+2,0,5)
 const pigment=new Color(skin[0]/255,skin[1]/255,skin[2]/255).convertSRGBToLinear()
 const positions:number[]=[],colors:number[]=[],indices:number[]=[]
 const count=contour.length
 const sample=new Color(),patch=new Color(),uv:number[]=[]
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
  const t=clamp((v+1)*3,0,6),row=Math.min(5,Math.floor(t))
  const seat=lerp(support[row],support[row+1],smoothstep(t-row,0,1))
  const x=base+lift+a*tilt+z*along+seat*(1-smoothstep(u,-.57,.4))
  const anchor=back?inset*rimRound*(1-smoothstep(u,0,.6)):0
  positions.push(side*(x-anchor),centerY+height*v*.5,-setback-a*along+z*tilt)
  const shade=back ? .77 : .90+.07*helix+.074*fold-.23*bowl-.31*canal-.13*upper*hill((r-.72)/.11,0)
  sample.copy(pigment)
  if(fit&&!back&&!fit.oblique){
   const i=clamp(Math.floor((u*.5+.5)*cols),0,cols-1)
   const j=clamp(Math.floor((.5-v*.5)*rows),0,rows-1)
   const k=(j*cols+i)*4,t=fit.tones
   if(t[k+3])sample.lerp(patch.setRGB(t[k]/255,t[k+1]/255,t[k+2]/255).convertSRGBToLinear(),.24)
  }else if(fit?.detail){
   // Collapse each posterior meridian onto its neutral border. Sending
   // the whole first back ring to one UV would stretch the bowl over it.
   const radius=back&&r?r:1
   if(back&&!r)uv.push(0,0)
   else uv.push(clamp(.5+.5*u/radius,0,1),clamp(.5-.5*v/radius,0,1))
   sample.setRGB(1,1,1)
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
 if(fit)fitOutline(positions,indices,side,fit,width)
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
 geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
 geometry.setIndex(indices)
 geometry.computeVertexNormals()
 // The larger triangles on the back pull the shared lobe normals down
 // into a dark line. Blend in the adjacent front ring only on the lobe.
 const normals=geometry.getAttribute('normal'),n=new Vector3(),front=new Vector3()
 const rimStart=end-count*(spine.length+1)
 for(let i=0;i<count;i++){
  const weight=.5*smoothstep(-contour[i][1],.34,.8)
  if(!weight)continue
  const k=rimStart+i
  n.fromBufferAttribute(normals,k).lerp(front.fromBufferAttribute(normals,k-count),weight).normalize()
  normals.setXYZ(k,n.x,n.y,n.z)
 }
 const material=new MeshStandardMaterial({vertexColors:true,roughness:.81})
 if(fit?.detail){
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  const scale=fit.detailScale??1
  const map=new DataTexture(fit.detail,detailWidth*scale,detailHeight*scale)
  map.colorSpace=SRGBColorSpace
  map.magFilter=LinearFilter;map.minFilter=LinearMipmapLinearFilter
  map.generateMipmaps=true;map.needsUpdate=true
  material.map=map
 }
 const result=new Mesh(geometry,material)
 result.name=side>0?'Ear_L':'Ear_R'
 return result
}
