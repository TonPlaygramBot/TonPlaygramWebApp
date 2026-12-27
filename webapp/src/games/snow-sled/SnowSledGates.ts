import * as T from 'three';
import type {SnowRoute} from './contracts';
export type SnowGateKind='start'|'checkpoint'|'finish';
export type SnowGate={kind:SnowGateKind;index:number;distance:number;label:string};
export type SnowGateReadout={passed:number;total:number;nextLabel:string;nextDistance:number;finished:boolean};
const CHECKPOINT_EPS=1e-6,clamp=(n:number,a:number,b:number)=>Math.max(a,Math.min(b,n));
const activeLimit=(width:number)=>Math.max(.12,width*.29-.28);
const finite=(...n:number[])=>n.every(Number.isFinite);
const BAND_OFFSET=.014,PANEL_HALF=.28,SIGN_CLEARANCE=.12;
export function createSnowGatePlan(route:SnowRoute,step=35):readonly SnowGate[]{
 if(!Number.isFinite(route.length)||route.length<10||route.length>2000||!Number.isFinite(step)||step<20||step>150)throw new RangeError('Unvalidated snow gate course');
 const plan:SnowGate[]=[{kind:'start',index:0,distance:0,label:'START'}];let n=1;
 for(let s=step;s<route.length-.75-CHECKPOINT_EPS;s+=step)plan.push({kind:'checkpoint',index:n++,distance:s,label:'CP '+String(n-1).padStart(2,'0')});
 plan.push({kind:'finish',index:n,distance:route.length,label:'FINISH'});if(plan.length>32)throw new RangeError('Too many course gates for mobile signage');for(const p of plan){const width=route.widthAt(p.distance);if(!Number.isFinite(width)||width<6.5)throw Error('Gate corridor is too narrow');}
 return Object.freeze(plan.map(g=>Object.freeze(g)));
}
export function readSnowGateProgress(plan:readonly SnowGate[],distance:number):SnowGateReadout{
 if(plan.length<2||plan[0].kind!=='start'||plan.at(-1)?.kind!=='finish'||!Number.isFinite(distance))throw new RangeError('Invalid gate progress');
 const finish=plan.at(-1)!,d=clamp(distance,0,finish.distance),checkpoints=plan.filter(g=>g.kind==='checkpoint');
 const passed=checkpoints.filter(g=>d+CHECKPOINT_EPS>=g.distance).length,next=checkpoints[passed]??finish,finished=d+CHECKPOINT_EPS>=finish.distance;
 return {passed,total:checkpoints.length,nextLabel:finished?'FINISHED':next.label,nextDistance:Math.max(0,next.distance-d),finished};
}
type Point={x:number;y:number;z:number};type StripVertex={x:number;y:number;z:number;surfaceY:number;s:number;lateral:number};
type StripTriangle={vertices:[StripVertex,StripVertex,StripVertex];color:string;gate:number};
type GateSign={gate:number;side:number;distance:number;lateral:number;anchor:Point;top:Point;tangentX:number;tangentZ:number;label:string};
export type SnowGateLayout={plan:readonly SnowGate[];triangles:readonly StripTriangle[];signs:readonly GateSign[]};
function colors(g:SnowGate,row:number,col:number){return g.kind==='finish'?((Math.floor(row/2)+Math.floor(col/2))%2?'#ecf9fc':'#142a3c'):g.kind==='start'?(row===0||row===5?'#183449':Math.floor(col/2)%2?'#e9f9ff':'#48bddd'):Math.floor(col/3)%2?'#142a3c':'#48bddd';}
type GateSurface={positions:ArrayLike<number>;indices:ArrayLike<number>;surfaceIndexCount?:number};
type ClipVertex=StripVertex&{fraction:number};
type SurfaceGrid={geometry:GateSurface;rows:number;cols:number;stations:readonly number[];at:(index:number)=>ClipVertex};
/** The exact route mesh is a regular indexed longitudinal/width grid.
 * Read its existing triangle positions, never rebuild terrain or approximate
 * across the berm. Paint triangles are clipped from those source faces. */
function surfaceGrid(route:SnowRoute):SurfaceGrid{
 const geometry=(route as SnowRoute&{geometry?:GateSurface}).geometry;
 if(!geometry)throw Error('Gate paint requires the verified route mesh');
 const supplied=(route as SnowRoute&{stations?:readonly number[]}).stations;
 const uniform=Math.max(2,Math.ceil(route.length)),stations=supplied??Array.from({length:uniform+1},(_,i)=>i*route.length/uniform),rows=stations.length-1;
 if(rows<2||rows>20000||Math.abs(stations[0])>1e-8||Math.abs(stations.at(-1)!-route.length)>1e-7||stations.some((s,i)=>!Number.isFinite(s)||i>0&&s<=stations[i-1]))throw Error('Invalid snow ribbon station grid');
 const cols=geometry.positions.length/3/(rows+1)-1,n=geometry.surfaceIndexCount??geometry.indices.length;
 if(!Number.isSafeInteger(cols)||cols<4||cols>64||n!==rows*cols*6||geometry.indices.length<n)throw Error('Unexpected snow ribbon topology');
 const at=(i:number):ClipVertex=>{if(!Number.isSafeInteger(i)||i<0||i>=geometry.positions.length/3)throw Error('Invalid snow ribbon index');const r=Math.floor(i/(cols+1)),c=i%(cols+1),s=stations[r],w=route.widthAt(s),lateral=(2*c/cols-1)*w*.5,y=geometry.positions[3*i+1],x=geometry.positions[3*i],z=geometry.positions[3*i+2];
 if(!finite(x,y,z,s,lateral,w)||w<6.5)throw Error('Invalid gate terrain triangle');
 return {x,y:y+BAND_OFFSET,z,surfaceY:y,s,lateral,fraction:lateral/(activeLimit(w)+.31)};};
 return {geometry,rows,cols,stations,at};
}
function interpolate(a:ClipVertex,b:ClipVertex,t:number):ClipVertex{
 const mix=(x:number,y:number)=>x+(y-x)*t;
 return {x:mix(a.x,b.x),y:mix(a.y,b.y),z:mix(a.z,b.z),surfaceY:mix(a.surfaceY,b.surfaceY),s:mix(a.s,b.s),lateral:mix(a.lateral,b.lateral),fraction:mix(a.fraction,b.fraction)};
}
function clip(poly:ClipVertex[],axis:'s'|'fraction',cut:number,keepGreater:boolean){
 const out:ClipVertex[]=[];if(!poly.length)return out;
 const inside=(p:ClipVertex)=>keepGreater?p[axis]>=cut-1e-10:p[axis]<=cut+1e-10;
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],x=inside(a),y=inside(b);
  if(x)out.push(a);
  if(x!==y){const den=b[axis]-a[axis];if(Math.abs(den)>1e-12)out.push(interpolate(a,b,clamp((cut-a[axis])/den,0,1)));}
 }
 return out;
}
function makeCell(route:SnowRoute,grid:SurfaceGrid,s0:number,s1:number,f0:number,f1:number,color:string,gate:number):StripTriangle[]{
 const {rows,cols,geometry,stations,at}=grid,out:StripTriangle[]=[];
 const rowAt=(s:number)=>{let lo=0,hi=rows;while(lo+1<hi){const m=(lo+hi)>>1;if(stations[m]<=s)lo=m;else hi=m;}return Math.min(rows-1,lo);};
 const start=Math.max(0,rowAt(s0)-1),end=Math.min(rows-1,rowAt(s1)+1);
 for(let r=start;r<=end;r++)for(let c=0;c<cols;c++)for(let t=0;t<2;t++){
  const offset=(r*cols+c)*6+t*3;let poly=[at(geometry.indices[offset]),at(geometry.indices[offset+1]),at(geometry.indices[offset+2])];
  poly=clip(poly,'s',s0,true);poly=clip(poly,'s',s1,false);poly=clip(poly,'fraction',f0,true);poly=clip(poly,'fraction',f1,false);
  for(let k=1;k+1<poly.length;k++){const a=poly[0],b=poly[k],d=poly[k+1];const area=Math.abs((b.x-a.x)*(d.z-a.z)-(d.x-a.x)*(b.z-a.z));if(area<1e-10)continue;
   // All vertices lie within the original indexed source face; constant Y
   // offset preserves its exact plane. Spot-check centroid through same contact sampler.
   const x=(a.x+b.x+d.x)/3,z=(a.z+b.z+d.z)/3,y=(a.y+b.y+d.y)/3,q=route.sampleWorld?.(x,z);
   if(route.sampleWorld&&(!q||y-q.y<.004||y-q.y>.028))throw Error('Gate paint/source triangle contact mismatch');
   out.push({vertices:[a,b,d],color,gate});
  }
 }
 if(!out.length)throw Error('Gate paint cell lies outside verified route triangles');
 return out;
}
export function createSnowGateLayout(route:SnowRoute,plan=createSnowGatePlan(route)):SnowGateLayout{
 const triangles:StripTriangle[]=[],signs:GateSign[]=[],grid=surfaceGrid(route);
 for(const [gate,g] of plan.entries()){
  const thickness=g.kind==='checkpoint'?.24:.60;
  const lo=g.kind==='start'?0:g.kind==='finish'?route.length-thickness:g.distance-thickness/2;
  const hi=g.kind==='finish'?route.length:g.kind==='start'?thickness:g.distance+thickness/2;
  const rows=g.kind==='checkpoint'?2:6,cols=24;
  for(let r=0;r<rows;r++)for(let j=0;j<cols;j++)triangles.push(...makeCell(route,grid,lo+(hi-lo)*r/rows,lo+(hi-lo)*(r+1)/rows,-1+2*j/cols,-1+2*(j+1)/cols,colors(g,r,j),gate));
  const station=(lo+hi)/2,w=route.widthAt(station);
  for(const side of [-1,1]){
   // Full sign footprint remains outside the sled/AI swept lane including body clearance.
   const lateral=side*(activeLimit(w)+.55+PANEL_HALF+SIGN_CLEARANCE);
   if(Math.abs(lateral)-PANEL_HALF<activeLimit(w)+.55||Math.abs(lateral)+PANEL_HALF>w*.5-.16)throw Error('Gate sign encroaches on driving lane');
   const p=route.sample(station,lateral);
   if(!finite(p.x,p.y,p.z,p.tangentX,p.tangentZ)||Math.hypot(p.tangentX,p.tangentZ)<.99)throw Error('Invalid gate sign pose');
   // Slim signs are placed on the actual shoulder. Their poles extend just above the racing line.
   const center=route.sample(station,0),height=clamp(center.y-p.y+.80,1.38,2.85);
   signs.push({gate,side,distance:station,lateral,anchor:{x:p.x,y:p.y-.025,z:p.z},top:{x:p.x,y:p.y+height,z:p.z},tangentX:p.tangentX,tangentZ:p.tangentZ,label:g.label});
  }
 }
 if(triangles.length>20000||signs.length>204)throw Error('Gate geometry exceeds bounded allocation');
 return {plan,triangles,signs};
}
function makeAtlas(plan:readonly SnowGate[]){
 // Original vector typography, one bounded power-of-two atlas. No downloaded assets.
 if(typeof document==='undefined')return null;
 const canvas=document.createElement('canvas'),rowHeight=112,colWidth=128,cols=plan.length>8?4:2;
 canvas.width=cols*colWidth;canvas.height=2**Math.ceil(Math.log2(rowHeight*Math.ceil(plan.length/cols)));const c=canvas.getContext('2d');if(!c)throw Error('Gate signage raster unavailable');
 for(const [i,g] of plan.entries()){
  const x=(i%cols)*colWidth,y=Math.floor(i/cols)*rowHeight;c.fillStyle='#102b3b';c.fillRect(x,y,colWidth,rowHeight);
  c.fillStyle=g.kind==='finish'?'#f7d28b':'#71e4ff';c.fillRect(x,y,colWidth,5);c.fillRect(x+7,y+17,4,rowHeight-34);
  c.fillStyle='#d3f5ff';c.font='bold 10px system-ui';c.textAlign='center';c.fillText('TONPLAYGRAM',x+colWidth/2,y+26);c.fillText('SPORT',x+colWidth/2,y+39);
  c.font='900 27px system-ui';c.fillStyle='#ffffff';c.fillText(g.label,x+colWidth/2,y+84);
 }
 const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=2;tex.needsUpdate=true;return {texture:tex,rowHeight,colWidth,cols,width:canvas.width,height:canvas.height};
}
/** Private race-owned visual signs: three draw groups and one original atlas.
 * Ground paint does not register any collision body or edit the city map. */
export function createSnowGateVisual(route:SnowRoute,plan=createSnowGatePlan(route)){
 const layout=createSnowGateLayout(route,plan),group=new T.Group();group.name='Winter sprint · route gates';
 const disposables:{dispose():void}[]=[];const owned=<M extends {dispose():void}>(m:M)=>{disposables.push(m);return m};
 try{const atlas=makeAtlas(plan);if(atlas)owned(atlas.texture);
 const bandPos:number[]=[],bandColor:number[]=[];const color=new T.Color();
 for(const t of layout.triangles){color.set(t.color);for(const p of t.vertices){bandPos.push(p.x,p.y,p.z);bandColor.push(color.r,color.g,color.b);}}
 const bandGeo=owned(new T.BufferGeometry());bandGeo.setAttribute('position',new T.Float32BufferAttribute(bandPos,3));bandGeo.setAttribute('color',new T.Float32BufferAttribute(bandColor,3));bandGeo.computeBoundingSphere();
 const bandMat=owned(new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-2}));const band=new T.Mesh(bandGeo,bandMat);band.name='Route-conforming gate paint';group.add(band);
 const poleGeo=owned(new T.CylinderGeometry(.025,.035,1,8,1)),poleMat=owned(new T.MeshStandardMaterial({color:0x263a47,roughness:.61,metalness:.58}));
 const poles=new T.InstancedMesh(poleGeo,poleMat,layout.signs.length);poles.name='Slim winter sign poles';const matrix=new T.Matrix4(),q=new T.Quaternion(),tmp=new T.Vector3(),scale=new T.Vector3();
 for(const [i,s] of layout.signs.entries()){tmp.set(s.anchor.x,(s.anchor.y+s.top.y)*.5,s.anchor.z);scale.set(1,s.top.y-s.anchor.y,1);matrix.compose(tmp,q,scale);poles.setMatrixAt(i,matrix);}
 poles.instanceMatrix.needsUpdate=true;poles.computeBoundingSphere();group.add(poles);
 const boardP:number[]=[],boardUv:number[]=[],boardColor:number[]=[];
 for(const s of layout.signs){const dx=s.tangentZ,dz=-s.tangentX,half=PANEL_HALF,low=s.top.y-.54,high=s.top.y-.04,cx=s.top.x-s.tangentX*.032,cz=s.top.z-s.tangentZ*.032;
  // Both posts have their face oriented uphill. UV row indexes exact gate identity.
  const a=[cx+dx*half,low,cz+dz*half],b=[cx-dx*half,low,cz-dz*half],c=[cx+dx*half,high,cz+dz*half],d=[cx-dx*half,high,cz-dz*half];
  boardP.push(...a,...b,...c,...c,...b,...d);
  const col=atlas?s.gate%atlas.cols:0,row=atlas?Math.floor(s.gate/atlas.cols):0,u0=atlas?(col*atlas.colWidth+.5)/atlas.width:0,u1=atlas?((col+1)*atlas.colWidth-.5)/atlas.width:1,v0=atlas?1-((row+1)*atlas.rowHeight-.5)/atlas.height:0,v1=atlas?1-(row*atlas.rowHeight+.5)/atlas.height:1;
  boardUv.push(u0,v0,u1,v0,u0,v1,u0,v1,u1,v0,u1,v1);
  const back=[a,b,c,d].map(v=>[v[0]+s.tangentX*.064,v[1],v[2]+s.tangentZ*.064]);boardP.push(...back[1],...back[0],...back[3],...back[3],...back[0],...back[2]);boardUv.push(u0,v0,u1,v0,u0,v1,u0,v1,u1,v0,u1,v1);
  color.set(atlas?'#ffffff':layout.plan[s.gate].kind==='finish'?'#e5c688':'#153f54');for(let j=0;j<12;j++)boardColor.push(color.r,color.g,color.b);
 }
 const boardGeo=owned(new T.BufferGeometry());boardGeo.setAttribute('position',new T.Float32BufferAttribute(boardP,3));boardGeo.setAttribute('uv',new T.Float32BufferAttribute(boardUv,2));boardGeo.setAttribute('color',new T.Float32BufferAttribute(boardColor,3));boardGeo.computeVertexNormals();boardGeo.computeBoundingSphere();
 const boardMat=owned(new T.MeshBasicMaterial({map:atlas?.texture??null,vertexColors:true,side:T.FrontSide}));const boards=new T.Mesh(boardGeo,boardMat);boards.name='Winter sprint sign faces';group.add(boards);
 let disposed=false;return {group,layout,dispose(){if(disposed)return;disposed=true;group.removeFromParent();group.clear();for(const m of disposables)m.dispose();}};
 }catch(error){group.clear();for(const m of disposables)m.dispose();throw error;}
}

