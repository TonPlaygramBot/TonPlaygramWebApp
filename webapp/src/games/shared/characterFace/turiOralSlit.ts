import {BufferGeometry,BufferAttribute,Float32BufferAttribute,Box3,Sphere,type SkinnedMesh,type InterleavedBufferAttribute} from 'three'
import {attachTuriOralAnatomy,type OralV,type TuriOralFit} from './turiOralAnatomy'
/** Identity-specific local lip surgery for the canonical Turi c99d2b79.
 * Does not replace the original face. Split only triangles crossing the measured
 * neutral lip centerline. UV, skin and original morphs are interpolated on cut
 * edges; the original closed geometry/material/skeleton remain untouched. */
const X0=-.024534,X1=.037176,XC=(X0+X1)/2,HALF=(X1-X0)/2,Y0=1.538889,SLOPE=(1.537188-Y0)/(X1-X0),HINGE_Y=1.58,HINGE_Z=.013,MAX_ANGLE=.12
const cutPlane=(x:number,y:number)=>y-Y0-SLOPE*(x-X0)
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const zs=[.084460,.087050,.088983,.091748,.093945,.095573,.095818,.095870,.095792,.095817,.095865,.094359,.092059,.089418,.085465,.082227,.080161]
function jawDelta(x:number,y:number,z:number,lower:boolean):OralV{
 if(!lower)return {x:0,y:0,z:0}
 const depth=Math.max(0,-cutPlane(x,y)),width=HALF+.020*clamp(depth/.027)
 const w=Math.pow(Math.max(0,1-((x-XC)/width)**2),1.5)*Math.max(0,1-(depth/.065)**2)**2*clamp((z-.01)/.055)**2
 const a=MAX_ANGLE*w,yy=y-HINGE_Y,zz=z-HINGE_Z
 return {x:0,y:yy*(Math.cos(a)-1)-zz*Math.sin(a),z:yy*Math.sin(a)+zz*(Math.cos(a)-1)}
}
export function makeTuriOralFit():TuriOralFit{
 const rim=zs.map((z,i)=>{const x=X0+(X1-X0)*i/(zs.length-1);return {x,y:Y0+SLOPE*(x-X0),z}})
 const lower=rim.map(v=>{const d=jawDelta(v.x,v.y,v.z,true);return {x:v.x,y:v.y+d.y,z:v.z+d.z}})
 return {upper:rim,lower:rim,hingeY:HINGE_Y,hingeZ:HINGE_Z,poses:{jawOpen:{upper:rim,lower,jawAngle:MAX_ANGLE}}}
}
type Added={a:number;b:number;f:number;upper:boolean}
const cache=new WeakMap<BufferGeometry,BufferGeometry>()
const fixture={vertices:130154,index:288306,cut:35,added:140}
type Attr=BufferAttribute|InterleavedBufferAttribute
const raw=(a:Attr,i:number,k:number)=>'isInterleavedBufferAttribute' in a?a.data.array[i*a.data.stride+a.offset+k]:a.array[i*a.itemSize+k]
function newAttribute(source:Attr,added:readonly Added[]){
 const ArrayType=source.array.constructor as typeof Float32Array,values=new ArrayType((source.count+added.length)*source.itemSize)
 for(let i=0;i<source.count;i++)for(let k=0;k<source.itemSize;k++)values[i*source.itemSize+k]=raw(source,i,k)
 for(let i=0;i<added.length;i++){
  const {a,b,f}=added[i]
  for(let k=0;k<source.itemSize;k++){
   const j=(source.count+i)*source.itemSize+k,va=raw(source,a,k),vb=raw(source,b,k)
   if(!Number.isFinite(va)||!Number.isFinite(vb))throw Error('Nonfinite canonical mouth vertex.')
   const value=va+(vb-va)*f;values[j]=values instanceof Float32Array?value:Math.round(value)
  }
 }
 const target=new BufferAttribute(values,source.itemSize,source.normalized);target.name=source.name;return target
}
function makeSplitGeometry(source:BufferGeometry){
 const p=source.getAttribute('position'),idx=source.index
 if(p.count!==fixture.vertices||idx?.count!==fixture.index||!source.morphAttributes.position?.length||source.userData.turiFaceRig!=='c99d2b79-v1')throw Error('Turi oral retopology requires canonical closed-face rig.')

 const side=(i:number)=>cutPlane(p.getX(i),p.getY(i)),added:Added[]=[],indices:number[]=[];let cut=0
 for(let n=0;n<idx.count;n+=3){
  const tri=[idx.getX(n),idx.getX(n+1),idx.getX(n+2)],s=tri.map(side),x=tri.map(i=>p.getX(i)),z=tri.map(i=>p.getZ(i))
  if(Math.min(...s)<0&&Math.max(...s)>0&&Math.min(...z)>.055&&Math.max(...x)>X0&&Math.min(...x)<X1){
   cut++
   for(const upper of [true,false]){
    const pol:number[]=[],sign=upper?1:-1
    for(let k=0;k<3;k++){
     const j=(k+1)%3
     if(sign*s[k]>=0)pol.push(tri[k])
     if(s[k]*s[j]<0){pol.push(p.count+added.length);added.push({a:tri[k],b:tri[j],f:s[k]/(s[k]-s[j]),upper})}
    }
    for(let j=1;j<pol.length-1;j++)indices.push(pol[0],pol[j],pol[j+1])
   }
  }else indices.push(...tri)
 }
 if(cut!==fixture.cut||added.length!==fixture.added)throw Error('Canonical lip seam changed; refusing retopology.')
 const skinIndex=source.getAttribute('skinIndex'),skinWeight=source.getAttribute('skinWeight')
 for(const {a,b} of added)for(let k=0;k<4;k++)if(raw(skinIndex,a,k)!==raw(skinIndex,b,k)||Math.abs(raw(skinWeight,a,k)-raw(skinWeight,b,k))>1e-6)throw Error('Mouth edge has incompatible skin influences.')
 const g=new BufferGeometry();g.name=source.name;g.userData={...source.userData,turiOralSlit:'c99d2b79-oral-v1'}
 for(const [name,attr]of Object.entries(source.attributes))g.setAttribute(name,newAttribute(attr,added))
 // Drop only newly split degenerate microtriangles (original faces have
 // positive area); retain every exterior source triangle unchanged.
 const splitPosition=g.getAttribute('position'),safeIndices:number[]=[]
 for(let i=0;i<indices.length;i+=3){
  const a=indices[i],b=indices[i+1],c=indices[i+2]
  if(a>=p.count||b>=p.count||c>=p.count){
   const ux=splitPosition.getX(b)-splitPosition.getX(a),uy=splitPosition.getY(b)-splitPosition.getY(a),uz=splitPosition.getZ(b)-splitPosition.getZ(a),vx=splitPosition.getX(c)-splitPosition.getX(a),vy=splitPosition.getY(c)-splitPosition.getY(a),vz=splitPosition.getZ(c)-splitPosition.getZ(a)
   if((uy*vz-uz*vy)**2+(uz*vx-ux*vz)**2+(ux*vy-uy*vx)**2<=1e-18)continue
  }
  safeIndices.push(a,b,c)
 }
 g.setIndex(safeIndices)
 const morphs=source.morphAttributes.position.map(a=>newAttribute(a as BufferAttribute,added)),q=g.getAttribute('position'),jaw=new Float32Array(q.count*3)
 for(let i=0;i<q.count;i++){
  const x=q.getX(i),y=q.getY(i),z=q.getZ(i),lower=i<p.count?cutPlane(x,y)<-1e-10:!added[i-p.count].upper,d=jawDelta(x,y,z,lower)
  jaw[3*i]=d.x;jaw[3*i+1]=d.y;jaw[3*i+2]=d.z
 }
 const target=new Float32BufferAttribute(jaw,3);target.name='jawOpen';morphs.push(target)
 g.morphAttributes.position=morphs;g.morphTargetsRelative=true
 const box=source.boundingBox?.clone()??new Box3().setFromBufferAttribute(p as Float32BufferAttribute);box.expandByScalar(.02);g.boundingBox=box;g.boundingSphere=box.getBoundingSphere(new Sphere())
 return g
}
/** Install only while neutral, before the shared facial mixer binds targets.
 * If attachment fails, revert the entire surgery; no partial exposed mouth. */
export function installTuriOralSlit(head:SkinnedMesh){
 const source=head.geometry
 if(source.userData.turiOralSlit==='c99d2b79-oral-v1')return true
 if(head.morphTargetInfluences?.some(x=>x!==0))throw Error('Install oral rig before playing expressions.')
 let g=cache.get(source);if(!g){g=makeSplitGeometry(source);cache.set(source,g)}
 try{head.geometry=g;head.updateMorphTargets();if(!attachTuriOralAnatomy(head,makeTuriOralFit()))throw Error('Turi oral interior attachment failed.');return true}
 catch(error){head.geometry=source;head.updateMorphTargets();throw error}
}
