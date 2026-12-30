import {BufferGeometry,Float32BufferAttribute,Group,MathUtils,Mesh,Vector3} from 'three'

// The underside of scalpGrid is a continuous UV patch, with the chin on
// column 72. Keep its outer border exactly and replace its concealed centre
// by an opening with the same 48 angular samples as the fitted neck.
const C=144,R=50,stride=C+1,sides=48
const {lerp}=MathUtils

export function openNeckSocket(head:Group){
 const scalp=head.getObjectByName('Scalp') as Mesh|undefined
 if(!scalp?.isMesh||scalp.parent?.name!=='HeadGeometry')return
 if(scalp.parent.scale.toArray().some(scale=>Math.abs(scale-.001)>1e-7))return
 const source=scalp.geometry,p=source.getAttribute('position'),n=source.getAttribute('normal'),uv=source.getAttribute('uv')
 const index=source.index
 const baseCount=stride*(R+1),charted=p?.count===baseCount+stride
 if(!index||index.count!==6*C*R||(!charted&&p?.count!==baseCount)||uv?.count!==p.count||n?.count!==p.count)return
 // The optional rear UV island duplicates precisely ring 38. Verify
 // every duplicate position and the source topology before remeshing.
 if(charted)for(let col=0;col<=C;col++){
  const a=38*stride+col,b=baseCount+col
  if(p.getX(a)!==p.getX(b)||p.getY(a)!==p.getY(b)||p.getZ(a)!==p.getZ(b)||uv.getY(a)<.5||uv.getY(b)>=.5)return
 }
 const mapped=(v:number,j:number)=>charted&&j>=38&&v>=38*stride&&v<39*stride?baseCount+v-38*stride:v
 const faces:number[]=[]
 for(let j=0;j<R;j++)for(let i=0;i<C;i++){
  const k=6*(j*C+i),a=j*stride+i,b=a+stride
  // Foreign or reordered GLBs keep the ordinary fitted collar.
  const expected=[a,a+1,b,a+1,b+1,b].map(v=>mapped(v,j))
  if(expected.some((v,l)=>index.getX(k+l)!==v))return
  if(i<48||i>=96||j<2||j>=38)faces.push(...expected)
 }
 const pos=Array.from(p.array),tex=Array.from(uv.array),normals=Array.from(n.array)
 // A jaw-rigged scalp carries actor-local relative morphs. Subdivide
 // those displacements with exactly the same barycentric interpolation
 // as positions, preserving the head/scalp and collar socket seams.
 const sourceMorphs=source.morphAttributes.position??[]
 const dictionary={...scalp.morphTargetDictionary}
 const names=sourceMorphs.map((a,i)=>Object.entries(dictionary).find(([,j])=>j===i)?.[0]??a.name)
 if(sourceMorphs.length&&(!source.morphTargetsRelative||sourceMorphs.some((a,i)=>a.itemSize!==3||a.count!==p.count||!names[i])))return
 const morphs=sourceMorphs.map(a=>Array.from(a.array))
 const weights=scalp.morphTargetInfluences?.slice()??[]
 const corners=[[72,2],[48,2],[48,20],[48,38],[72,38],[96,38],[96,20],[96,2],[72,2]]
 function perimeter(i:number){
  const k=Math.floor(i/6),[x,y]=corners[k],[u,v]=corners[k+1]
  // The rectangle has integral steps. Keep them exact for the index
  // buffer. Interpolating 20 → 2 at 5/6 gives 4.999… and truncating
  // the resulting vertex index opens a slit behind the jaw.
  const dx=(u-x)/6,dy=(v-y)/6
  return {x:x+dx*(i%6),y:y+dy*(i%6),dx,dy}
 }
 // Sample the existing triangles, including the scan's actual jaw depth.
 // No texture reprojection or modification of the reusable head GLB.
 function sample(x:number,y:number){
  const col=Math.floor(x),row=Math.floor(y),a=row*stride+col
  const s=x-col,t=y-row
  // Use the very same interpolation for the original photo-baked normals,
  // including the blended light under the ear and around the nape.
  for(const field of [pos,normals,...morphs])for(let k=0;k<3;k++){
   const j=3*a+k,b=j+3*stride
   field.push(s+t<=1?(1-s-t)*field[j]+s*field[j+3]+t*field[b]:
    (s+t-1)*field[b+3]+(1-t)*field[j+3]+(1-s)*field[b])
  }
  tex.push(x/C,charted ? .5+.5*(1-y/R):1-y/R)
 }
 // Join each strip by advancing the nearer parameter midpoint. The
 // rectangular boundary has 3 or 4 edges per section, the oval has 1.
 function strip(outer:number[],inner:number[]){
  const na=outer.length-1,nb=inner.length-1
  let i=0,j=0
  while(i<na||j<nb){
   faces.push(outer[i],inner[j])
   if((2*i+1)*nb<=(2*j+1)*na)faces.push(outer[++i])
   else faces.push(inner[++j])
  }
 }
 const layers=6
 for(let layer=1;layer<=layers;layer++){
  const count=layer===layers?1:2,first=pos.length/3
  for(let i=0;i<sides;i++){
   const {x,y,dx,dy}=perimeter(i)
   for(let k=0;k<count;k++){
    const angle=2*Math.PI*(i+k/count)/sides,s=Math.sin(angle),c=Math.cos(angle)
    // Follow the lower mandible into the mastoid and back up to the nape.
    const u=72-(20-1.8*c)*s,v=18-12*c-s*s*(2.5+1.5*c)
    sample(lerp(x+dx*k/count,u,layer/layers),lerp(y+dy*k/count,v,layer/layers))
   }
   const arc=(base:number,n:number)=>Array.from({length:n+1},(_,k)=>base+(i*n+k)%(sides*n))
   const steps=Math.abs(dx)+Math.abs(dy)
   const edge=layer===1
    ?Array.from({length:steps+1},(_,k)=>y*stride+x+k*(dy*stride+dx)/steps)
    :arc(first-2*sides,2)
   strip(edge,arc(first,count))
  }
 }
 const start=pos.length/3-sides
 const ring=Array.from({length:sides},(_,i)=>new Vector3().fromArray(pos,3*(start+i)))
 if(ring.some(v=>!Number.isFinite(v.lengthSq())||v.y> -24||v.y< -145))return
 const g=new BufferGeometry()
 g.setAttribute('position',new Float32BufferAttribute(pos,3))
 g.setAttribute('uv',new Float32BufferAttribute(tex,2))
 g.setAttribute('normal',new Float32BufferAttribute(normals,3))
 g.setIndex(faces)
 g.normalizeNormals()
 if(morphs.length){g.morphAttributes.position=morphs.map((a,i)=>{const t=new Float32BufferAttribute(a,3);t.name=names[i];return t});g.morphTargetsRelative=true}
 const restoreWeights=()=>{scalp.updateMorphTargets();if(sourceMorphs.length)scalp.morphTargetDictionary={...dictionary};if(scalp.morphTargetInfluences)for(let i=0;i<weights.length;i++)scalp.morphTargetInfluences[i]=weights[i]}
 scalp.geometry=g;restoreWeights()
 return {scalp,start,ring,dispose(){scalp.geometry=source;restoreWeights();g.dispose()}}
}

export function weldNeckNormals(socket:NonNullable<ReturnType<typeof openNeckSocket>>,neck:BufferGeometry,stride:number){
 const a=socket.scalp.geometry.getAttribute('normal'),b=neck.getAttribute('normal')
 const top=b.count-stride,u=new Vector3(),v=new Vector3()
 for(let i=0;i<sides;i++){
  const id=socket.start+i
  u.fromBufferAttribute(a,id).add(v.fromBufferAttribute(b,top+i)).normalize()
  a.setXYZ(id,u.x,u.y,u.z)
  b.setXYZ(top+i,u.x,u.y,u.z)
  if(i===0&&stride>sides)b.setXYZ(top+sides,u.x,u.y,u.z)
 }
}
