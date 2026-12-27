// A sports-only open snow course. The caller supplies an existing validated
// raceCatalog track and its ground sampler; this module never edits WORLD.
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
const finite=Number.isFinite;
const lerp=(a,b,t)=>a+(b-a)*t;
const length2=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
function validPoint(p){return p&&finite(p.x)&&finite(p.z)&&finite(p.width)&&p.width>0;}
function normalized(x,z){let n=Math.hypot(x,z);if(!(n>1e-8))throw new RangeError('Degenerate snow course heading');return [x/n,z/n];}
function smooth(t){t=clamp(t,0,1);return t*t*(3-2*t);}
function indexAt(rows,s){let lo=0,hi=rows.length-1;while(lo+1<hi){const m=(lo+hi)>>1;if(rows[m]<=s)lo=m;else hi=m;}return Math.min(lo,rows.length-2);}
export function selectSnowSledOpenSlice(track,{minWidth=4.8,targetLength=210,minLength=100,maxPointGap=8}={}){
 if(!track||!Array.isArray(track.points)||track.points.length<3||!track.passingAudit||
    !finite(minWidth)||!finite(targetLength)||!finite(minLength)||!finite(maxPointGap)||minWidth<=0||minLength<=0||targetLength<minLength||maxPointGap<=0)
  throw new TypeError('Use a validated raceCatalog track');
 const pts=track.points;
 // Fail closed on malformed samples. No invented position or width.
 if(pts.some(p=>!validPoint(p)))throw new RangeError('Invalid race sample');
 const closedLength=pts.reduce((sum,p,i)=>sum+length2(p,pts[(i+1)%pts.length]),0);
 const cap=Math.min(targetLength,closedLength*.72);
 if(cap<minLength)throw new RangeError('Circuit too short for open sled sprint');
 let best=null;
 for(let start=0;start<pts.length-1;start++){
  if(pts[start].width<minWidth)continue;
  let run=0,minimum=pts[start].width;
  for(let end=start+1;end<pts.length;end++){
   const delta=length2(pts[end-1],pts[end]);
   if(delta<=1e-5||delta>maxPointGap||pts[end].width<minWidth)break;
   const add=Math.min(delta,cap-run);
   if(add<=0)break;
   run+=add;minimum=Math.min(minimum,pts[end].width);
   if(run>=minLength&&(!best||run>best.length+1e-4||(Math.abs(run-best.length)<1e-4&&minimum>best.minimum))){
    best={start,end,length:run,minimum,tail:add/delta};
   }
   if(run>=cap-1e-6)break;
  }
 }
 if(!best)throw new RangeError('No continuous wide road segment for sled sprint');
 const points=pts.slice(best.start,best.end+1).map(p=>({x:p.x,z:p.z,width:p.width}));
 if(best.tail<1-1e-9){const a=points.at(-2),b=points.at(-1);points[points.length-1]={x:lerp(a.x,b.x,best.tail),z:lerp(a.z,b.z,best.tail),width:lerp(a.width,b.width,best.tail)};}
 return {points,length:best.length,sourceId:track.id??null};
}
export function buildSnowSledRoute(track,groundAt,options={}){
 if(typeof groundAt!=='function')throw new TypeError('Pass the existing city ground sampler');
 const chosen=selectSnowSledOpenSlice(track,options),centers=chosen.points;
 const distance=[0];for(let i=1;i<centers.length;i++)distance.push(distance[i-1]+length2(centers[i-1],centers[i]));
 const length=distance.at(-1),berms=options.berms===true,cols=berms?24:12;
 // The original footprint, lane centre and longitudinal profile stay exact.
 // More cross-section samples are reserved only for the optional banked ribbon.
 const bankInner=1/3,bankCrest=7/12,bankOuter=11/12;
 // One-metre maximum longitudinal spacing; visual and simulation use the same grid.
 const baseRows=Math.max(2,Math.ceil(length));
 const humps=options.humps===true?Object.freeze([length*.35,length*.68]):[];
 const halfCrest=3.4;
 const baseStations=Array.from({length:baseRows+1},(_,i)=>i*length/baseRows);
 // Preserve every original station and refine only the existing snow ribbon
 // around the optional virtual crest. No added city footprint.
 const stations=[baseStations[0]];
 for(let i=1;i<baseStations.length;i++){const a=baseStations[i-1],b=baseStations[i],refine=humps.some(c=>b>=c-halfCrest-.4&&a<=c+halfCrest+.4);const n=refine?Math.ceil((b-a)/.15):1;for(let j=1;j<=n;j++)stations.push(j===n?b:lerp(a,b,j/n));}
 const rows=stations.length-1;
 const half=[],positions=new Float32Array((rows+1)*(cols+1)*3),uvs=new Float32Array((rows+1)*(cols+1)*2);
 const indices=new Uint32Array(rows*cols*6);
 const tangents=centers.map((p,i)=>{
  const a=centers[Math.max(0,i-1)],b=centers[Math.min(centers.length-1,i+1)];
  return normalized(b.x-a.x,b.z-a.z);
 });
 function center(s){
  s=clamp(s,0,length);const i=indexAt(distance,s),f=(s-distance[i])/(distance[i+1]-distance[i]);
  const a=centers[i],b=centers[i+1],tx=lerp(tangents[i][0],tangents[i+1][0],f),tz=lerp(tangents[i][1],tangents[i+1][1],f),heading=normalized(tx,tz);
  return {x:lerp(a.x,b.x,f),z:lerp(a.z,b.z,f),width:lerp(a.width,b.width,f),tx:heading[0],tz:heading[1]};
 }
 // Keep snow volume inside the already-checked race corridor and leave curb margin.
 const margin=finite(options.shoulderMargin)?clamp(options.shoulderMargin,.15,.65):.30;
 const maxDrop=finite(options.maxDrop)?clamp(options.maxDrop,.5,8):7;
 const drop=Math.min(maxDrop,length*.045);
 const finishDepth=.14,edgeDepth=.045;
 // Optional virtual sports contour. The original city footprint and snow edge remain unchanged.
 const humpAt=s=>humps.reduce((sum,c,i)=>{const rise=i===0?3.2:3.1,fall=i===0?.80:1.55,height=i===0?.36:.48;return sum+(s<c?height*smooth((s-c+rise)/rise):height*(1-smooth((s-c)/fall)));},0);
 function depth(s,u,h){
  const t=clamp(s/length,0,1),rolling=t+.70/(4*Math.PI)*Math.sin(4*Math.PI*t);
  const envelope=1-smooth((Math.abs(u)-.54)/.46);
  const base=edgeDepth+(finishDepth-edgeDepth+drop*(1-rolling))*envelope+humpAt(s)*envelope;
  if(!berms)return base;
  const a=Math.abs(u);if(a<=bankInner||a>=bankOuter)return base;
  // Dense compacted interior and powder berm outside the original centre lanes.
  // The C1 rise/fall meets the stock surface with zero change in gradient.
  // Height scales conservatively by the validated half-width; no map widening.
  const peak=clamp(h*.22,.60,1.05);
  const rise=smooth((a-bankInner)/(bankCrest-bankInner));
  const fall=1-smooth((a-bankCrest)/(bankOuter-bankCrest));
  return base+peak*rise*fall;
 }
 const nper=cols+1;
 for(let r=0;r<=rows;r++){
  const s=stations[r],p=center(s),h=p.width*.5-margin;
  if(!(h>1.3))throw new RangeError('Snow shoulder clearance too narrow');
  half.push(h);
  for(let c=0;c<=cols;c++){
   const u=2*c/cols-1,l=h*u,x=p.x-p.tz*l,z=p.z+p.tx*l,base=groundAt(x,z);
   if(!finite(base))throw new RangeError('Nonfinite city terrain sample');
   const i=r*nper+c;
   positions[3*i]=x;positions[3*i+1]=base+depth(s,u,h);positions[3*i+2]=z;
   uvs[2*i]=x/2;uvs[2*i+1]=z/2;
  }
 }
 let offset=0;
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
  const a=r*nper+c,b=a+nper,c1=a+1,d=b+1;
  indices.set([a,c1,b,b,c1,d],offset);offset+=6;
 }
 // Exact face normals and triangle-based height: no independent visual physics surface.
 function normal(i,j,k,out){
  const ax=positions[3*j]-positions[3*i],ay=positions[3*j+1]-positions[3*i+1],az=positions[3*j+2]-positions[3*i+2];
  const bx=positions[3*k]-positions[3*i],by=positions[3*k+1]-positions[3*i+1],bz=positions[3*k+2]-positions[3*i+2];
  const x=ay*bz-az*by,y=az*bx-ax*bz,z=ax*by-ay*bx,n=Math.hypot(x,y,z);
  if(!(n>1e-9)||!(y>0))throw new RangeError('Snow ribbon folded or degenerate');
  out.normalX=x/n;out.normalY=y/n;out.normalZ=z/n;
 }
 for(let i=0;i<indices.length;i+=3)normal(indices[i],indices[i+1],indices[i+2],{});
 function widthAt(s){s=clamp(s,0,length);const r=indexAt(stations,s),a=(s-stations[r])/(stations[r+1]-stations[r]);return 2*lerp(half[r],half[r+1],a);}
 function triangleSample(i,j,k,u,v,w,out){out.x=positions[3*i]*u+positions[3*j]*v+positions[3*k]*w;out.y=positions[3*i+1]*u+positions[3*j+1]*v+positions[3*k+1]*w;out.z=positions[3*i+2]*u+positions[3*j+2]*v+positions[3*k+2]*w;normal(i,j,k,out);return out;}
 function samplePoint(s,lateral,out={}){
  s=clamp(s,0,length);const r=indexAt(stations,s),a=(s-stations[r])/(stations[r+1]-stations[r]),h=lerp(half[r],half[r+1],a);
  lateral=clamp(lateral,-h,h);const cell=(lateral/h+1)*cols*.5,c=Math.min(cols-1,Math.floor(cell)),b=cell-c;
  const i=r*nper+c,j=i+nper,k=i+1,m=j+1;
  if(a+b<=1)triangleSample(i,k,j,1-a-b,b,a,out);
  else triangleSample(j,k,m,1-b,1-a,a+b-1,out);
  out.s=s;out.lateral=lateral;out.width=2*h;
  return out;
 }
 function sample(s,lateral=0,out={}){
  if(!finite(s)||!finite(lateral))throw new RangeError('Invalid sled coordinates');
  samplePoint(s,lateral,out);
  const lo=samplePoint(Math.max(0,out.s-.1),out.lateral),hi=samplePoint(Math.min(length,out.s+.1),out.lateral),h=Math.hypot(hi.x-lo.x,hi.z-lo.z);
  out.tangentX=h>0?(hi.x-lo.x)/h:0;out.tangentZ=h>0?(hi.z-lo.z)/h:1;
  out.slope=h>0?(hi.y-lo.y)/h:0;return out;
 }
 function project(x,z){
  if(!finite(x)||!finite(z))return null;
  let best=null;
  for(let i=0;i<centers.length-1;i++){
   const a=centers[i],b=centers[i+1],dx=b.x-a.x,dz=b.z-a.z,d2=dx*dx+dz*dz,t=clamp(((x-a.x)*dx+(z-a.z)*dz)/d2,0,1);
   const px=a.x+t*dx,pz=a.z+t*dz,d=Math.hypot(x-px,z-pz);
   if(!best||d<best.distance)best={s:lerp(distance[i],distance[i+1],t),lateral:((x-px)*-dz+(z-pz)*dx)/Math.sqrt(d2),distance:d};
  }return best;
 }
 function sampleWorld(x,z,out={}){
  const p=project(x,z);if(!p)return null;
  const row=indexAt(stations,p.s),r0=humps.length?indexAt(stations,Math.max(0,p.s-4)):Math.max(0,row-4),r1=humps.length?indexAt(stations,Math.min(length,p.s+4)):Math.min(rows-1,row+4);
  for(let r=r0;r<=r1;r++)for(let c=0;c<cols;c++){
   const q=(r*cols+c)*6;
   for(let t=0;t<2;t++){
    const i=indices[q+t*3],j=indices[q+t*3+1],k=indices[q+t*3+2];
    const ax=positions[3*i],az=positions[3*i+2],bx=positions[3*j],bz=positions[3*j+2],cx=positions[3*k],cz=positions[3*k+2];
    const det=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(Math.abs(det)<1e-10)continue;
    const u=((bz-cz)*(x-cx)+(cx-bx)*(z-cz))/det,v=((cz-az)*(x-cx)+(ax-cx)*(z-cz))/det,w=1-u-v;
    if(Math.min(u,v,w)<-1e-6)continue;
    triangleSample(i,j,k,u,v,w,out);out.s=p.s;out.lateral=p.lateral;out.width=widthAt(p.s);
    const direction=sample(p.s,p.lateral);out.tangentX=direction.tangentX;out.tangentZ=direction.tangentZ;out.slope=direction.slope;return out;
   }
  }return null;
 }
 // End skirts close the launch/finish cross-section against existing ground.
 const capPositions=[],capUvs=[],capIndices=[];
 for(const r of [0,rows])for(let c=0;c<cols;c++){
  const a=r*nper+c,b=a+1,base=capPositions.length/3;
  for(const i of [a,b,b,a]){
   const x=positions[3*i],z=positions[3*i+2],y=capPositions.length/3-base<2?positions[3*i+1]:groundAt(x,z)+.01;
   capPositions.push(x,y,z);const lateral=half[r]*(2*(i-r*nper)/cols-1);capUvs.push(lateral/2,y/2);
  }
  if(r===0)capIndices.push(base,base+2,base+1,base,base+3,base+2);else capIndices.push(base,base+1,base+2,base,base+2,base+3);
 }
 // A central synthetic packed-snow sprint descends monotonically. Fail closed
 // for a regional base whose existing elevation conflicts with this course.
 let previous=samplePoint(0,0).y;
 for(let r=1;r<=rows;r++){const y=samplePoint(stations[r],0).y;if(y>previous+.005&&!humps.some(c=>Math.abs(stations[r]-c)<3.5))throw new RangeError('Chosen segment is not a continuous descending sled course');previous=y;}
 return {sourceId:chosen.sourceId,length,widthAt,sample,sampleWorld,project,berms,humps,stations,geometry:{positions,uvs,indices,surfaceIndexCount:indices.length},caps:{positions:new Float32Array(capPositions),uvs:new Float32Array(capUvs),indices:new Uint32Array(capIndices)}};
}
