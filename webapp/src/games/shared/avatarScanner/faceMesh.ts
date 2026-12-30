import {BufferGeometry, Float32BufferAttribute, MathUtils, Vector3} from 'three'
import {oval} from './outline'
import topology from './topology'

// Use the same subdivision at the face boundary and on the scalp. Keep
// landmark indices stable for the camera fit and the portrait UV atlas.
export const rimSegments=4
const innerLip=[78,191,80,81,82,13,312,311,310,415,308,324,318,402,317,14,87,178,88,95]
const innerLipSet=new Set(innerLip)
export type OralTopology={triangles:Uint8Array}
const oralTopologies=new WeakMap<BufferGeometry,OralTopology>()
export function oralTopology(geometry:BufferGeometry){return oralTopologies.get(geometry)}
type Edge={a:number,b:number,id:number,bound:number,uses:number,dz:number}

function subdivide(points:Vector3[],uv:number[],triangles:number[],rim:number[],budget=0,oral?:Uint8Array){
 const count=points.length,edges=new Map<number,Edge>()
 const normals=points.map(()=>new Vector3())
 const ab=new Vector3(),ac=new Vector3(),normal=new Vector3()
 // Keep the original area-weighted tangents at the scalp seam and its
 // first ring. They also determine the interpolated seam normals on export.
 const border=new Uint8Array(count)
 for(const i of rim)border[i]=2
 for(let i=0;i<triangles.length;i+=3){
  const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
  if(border[a]===2||border[b]===2||border[c]===2){
   border[a]||=1;border[b]||=1;border[c]||=1
  }
 }
 // Max's inverse-edge normal weighting prevents a broad cheek triangle
 // from flattening the finer eyelid or lip next to it. Regularize each
 // squared edge length at 5 mm so nearly coincident samples cannot give
 // a single noisy triangle disproportionate influence.
 const addNormal=(i:number,u:number,v:number)=>{
  const weight=border[i]?1:1/((u+25)*(v+25))
  normals[i].addScaledVector(normal,weight)
 }
 const key=(a:number,b:number)=>Math.min(a,b)*count+Math.max(a,b)
 function add(a:number,b:number,bound:number){
  const id=key(a,b),edge=edges.get(id)
  if(edge){
   edge.uses++
   edge.bound=Math.min(edge.bound,bound)
  }else edges.set(id,{a,b,id:-1,bound,uses:1,dz:0})
 }
 for(let i=0;i<triangles.length;i+=3){
  const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
  ab.subVectors(points[b],points[a]);ac.subVectors(points[c],points[a])
  normal.crossVectors(ab,ac)
  const u=ab.lengthSq(),v=ac.lengthSq(),w=points[b].distanceToSquared(points[c])
  addNormal(a,u,v);addNormal(b,u,w);addNormal(c,v,w)
  // Cap relief relative to the shortest altitude of either incident
  // triangle. Even the skinny eyelid and lip triangles keep their winding.
  const longest=Math.sqrt(Math.max(u,v,w))
  const bound=Math.min(1.5,.1*normal.length()/(longest||1))
  add(a,b,bound);add(b,c,bound);add(c,a,bound)
 }
 for(const n of normals)n.normalize()
 // Cubic Hermite midpoint in Z. Each tangent predicts the change in depth
 // along the edge. Dampen near-grazing tangents instead of dividing by zero.
 const slope=(n:Vector3)=>-n.dot(ab)*n.z/(n.z*n.z+.05)
 const candidates:Edge[]=[]
 for(const edge of edges.values()){
  const {a,b,bound,uses}=edge
  if(uses===2&&!(budget&&(border[a]||border[b]))){
   ab.subVectors(points[b],points[a])
   edge.dz=MathUtils.clamp((slope(normals[a])-slope(normals[b]))/8,-bound,bound)
   if(budget&&Math.abs(edge.dz)>.012&&ab.lengthSq()>1)candidates.push(edge)
  }
 }
 // Refine the greatest departures from a straight chord, once per shared
 // edge. Leave a flat patch flat and preserve both rings at the scalp.
 if(budget){
  candidates.sort((a,b)=>Math.abs(b.dz)-Math.abs(a.dz))
  candidates.length=Math.min(budget,candidates.length)
 }
 for(const edge of budget?candidates:edges.values()){
  const {a,b,dz}=edge
  edge.id=points.length
  const p=points[a].clone().lerp(points[b],.5)
  p.z+=dz
  points.push(p)
  uv.push((uv[2*a]+uv[2*b])*.5,(uv[2*a+1]+uv[2*b+1])*.5)
 }
 const mid=(a:number,b:number)=>edges.get(key(a,b))!.id
 const refined:number[]=[],oralResult:number[]=[]
 // Rotate each partial split into the same winding. In a two-edge split
 // choose the shorter diagonal of the remaining quad to avoid slivers.
 function two(a:number,b:number,c:number,x:number,y:number){
  refined.push(x,b,y)
  if(points[a].distanceToSquared(points[y])<points[x].distanceToSquared(points[c]))
   refined.push(a,x,y,a,y,c)
  else refined.push(a,x,c,x,y,c)
 }
 for(let i=0;i<triangles.length;i+=3){
  const before=refined.length
  const a=triangles[i],b=triangles[i+1],c=triangles[i+2]
  const x=mid(a,b),y=mid(b,c),z=mid(c,a)
  if(x>=0&&y>=0&&z>=0)refined.push(a,x,z,x,b,y,z,y,c,x,y,z)
  else if(x>=0&&y>=0)two(a,b,c,x,y)
  else if(y>=0&&z>=0)two(b,c,a,y,z)
  else if(z>=0&&x>=0)two(c,a,b,z,x)
  else if(x>=0)refined.push(a,x,c,x,b,c)
  else if(y>=0)refined.push(b,y,a,y,c,a)
  else if(z>=0)refined.push(c,z,b,z,a,b)
  else refined.push(a,b,c)
  for(let j=before;j<refined.length;j+=3)oralResult.push(oral?.[i/3]??0)
 }
 return {triangles:refined,oral:Uint8Array.from(oralResult),rim:budget?rim:rim.flatMap((a,i)=>[a,mid(a,rim[(i+1)%rim.length])]),candidates}
}

export function faceMesh(landmarks:Vector3[],atlas:number[],facePixels=0){
 const points=landmarks.slice(),uv=atlas.slice()
 let triangles=topology.faces,rim=oval
 let oral=Uint8Array.from({length:triangles.length/3},(_,i)=>triangles.slice(i*3,i*3+3).every(v=>innerLipSet.has(v))?1:0)
 for(let n=1;n<rimSegments;n*=2){
  const next=subdivide(points,uv,triangles,rim,0,oral)
  triangles=next.triangles;rim=next.rim;oral=next.oral
 }
 // A third full pass would quadruple the geometry even for a blurry crop.
 // Cap the added geometry at 6,144 triangles for this single exported head.
 const budget=Math.min(3072,Math.floor((facePixels-144)*20))
 const extra=budget>0?subdivide(points,uv,triangles,rim,budget,oral):undefined
 const geometry=new BufferGeometry()
 geometry.setAttribute('position',new Float32BufferAttribute(points.flatMap(p=>p.toArray()),3))
 geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
 geometry.setIndex(extra?.triangles??triangles)
 oralTopologies.set(geometry,{triangles:extra?.oral??oral})
 geometry.computeVertexNormals()
 if(extra){
  // Asymmetric fans can bias the normal at a new midpoint. Blend it
  // toward the two endpoint normals, except across a sharp fold.
  const n=geometry.getAttribute('normal')
  const u=new Vector3(),v=new Vector3(),m=new Vector3()
  for(const {a,b,id} of extra.candidates){
   u.fromBufferAttribute(n,a);v.fromBufferAttribute(n,b)
   if(u.dot(v)<.5)continue
   u.add(v).normalize()
   m.fromBufferAttribute(n,id)
   if(u.dot(m)<.5)continue
   m.lerp(u,.85).normalize()
   n.setXYZ(id,m.x,m.y,m.z)
  }
 }
 return {geometry,rim}
}

// The two meshes have different materials and UVs. Weld only their shading,
// including the extra scalp vertex at the UV seam.
export function joinRim(face:ReturnType<typeof faceMesh>,scalp:BufferGeometry){
 const f=face.geometry.getAttribute('normal'),s=scalp.getAttribute('normal')
 const a=new Vector3(),b=new Vector3(),end=face.rim.length
 for(let i=0;i<end;i++){
  const j=face.rim[i]
  a.fromBufferAttribute(s,i)
  if(i===0)a.add(b.fromBufferAttribute(s,end)).normalize()
  a.add(b.fromBufferAttribute(f,j)).normalize()
  f.setXYZ(j,a.x,a.y,a.z)
  s.setXYZ(i,a.x,a.y,a.z)
 }
 s.setXYZ(end,s.getX(0),s.getY(0),s.getZ(0))
}
