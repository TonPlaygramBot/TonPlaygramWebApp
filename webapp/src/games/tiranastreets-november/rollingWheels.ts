import * as T from 'three';
import layouts from './shared/rollingWheelRigs.mjs';
export type WheelRigLayout={axis:number[];wheels:{center:number[];radius:number;axis?:number[]}[];meshes:Record<string,{triangles:number;runs:number[][]}>};

export type RollingWheel = {pivot:T.Object3D; axis:T.Vector3; rest:T.Quaternion; angle:number; radius:number;steer?:T.Object3D};
const tau=Math.PI*2;

/** Wheels turn about an axle through the hub, in the asset's frame. Imported
 * cylinders have different local axes; rotating each mesh's Euler Z tilts the
 * tire and leaves merged spokes, rims and bolts behind. This also keeps reverse
 * travel correct without special cases for mirrored left/right wheels. */
export function collectRollingWheels(root:T.Object3D):RollingWheel[]{
 const wheels:RollingWheel[]=[];
 root.traverse(pivot=>{const rig=pivot.userData.rollingWheel;if(rig)wheels.push({pivot,axis:new T.Vector3().fromArray(rig.axis),radius:rig.radius,rest:pivot.quaternion.clone(),angle:0,steer:rig.front?pivot.parent??undefined:undefined});});
 return wheels;
}
export function rollWheels(wheels:readonly RollingWheel[],speed:number,dt:number){
 if(!Number.isFinite(speed)||!Number.isFinite(dt)||dt<=0)return;
 for(const wheel of wheels){
  wheel.angle=(wheel.angle+speed*dt/wheel.radius)%tau;
  wheel.pivot.quaternion.setFromAxisAngle(wheel.axis,wheel.angle).multiply(wheel.rest);
 }
}

/** Keep already authored centered pivots (force vehicles) and their steering
 * hierarchy. Their +X nose means the rolling angular velocity points along -Z. */
export function authoredRollingWheels(root:T.Object3D,radius:number):RollingWheel[]{
 const result:RollingWheel[]=[];
 root.traverse(pivot=>{if(/^Wheel_/.test(pivot.name))result.push({pivot,axis:new T.Vector3(0,0,-1),radius,rest:pivot.quaternion.clone(),angle:0});});
 return result;
}

/** The remaining Kenney fallback police/SUV models already have centered
 * +X axles. Match only their four road wheels: their rear spare and cockpit
 * steering wheel must never receive the tire animation. */
export function prepareLegacyWheels(root:T.Object3D){
 root.updateMatrixWorld(true);const tires:T.Object3D[]=[];
 root.traverse(o=>{if(/^wheel-(front|back)-(left|right)$/.test(o.name))tires.push(o);});
 for(const tire of tires){
  const parent=tire.parent!,center=tire.position.clone(),radius=new T.Box3().setFromObject(tire).getSize(new T.Vector3()).y/2;
  const steer=new T.Group(),pivot=new T.Group();steer.name=`Steering-${tire.name}`;steer.position.copy(center);parent.add(steer);steer.add(pivot);pivot.name=`Rolling-${tire.name}`;
  pivot.userData.rollingWheel={axis:[1,0,0],radius,front:tire.name.includes('front')};root.updateMatrixWorld(true);pivot.attach(tire);
 }
 return collectRollingWheels(root);
}

/** The bus GLB exports tire, rim and eight bolts as sibling meshes. Reparent
 * these once to one axle pivot, preserving the articulated rear parent. */
export function prepareBusWheels(root:T.Object3D){
 root.updateMatrixWorld(true);
 const tires:T.Mesh[]=[],parts:T.Object3D[]=[];
 root.traverse(o=>{if(o instanceof T.Mesh&&/^Wheel(?:\d|[._]|$)/.test(o.name)&&!/^Wheel(?:_|\s)?(?:hub|bolt)/i.test(o.name))tires.push(o);if(/^Wheel/.test(o.name))parts.push(o);});
 for(const tire of tires){
  const parent=tire.parent!,center=tire.position.clone(),pivot=new T.Group();
  pivot.name=`Rolling-${tire.name}`;pivot.position.copy(center);
  pivot.userData.rollingWheel={axis:[-1,0,0],radius:.51};parent.add(pivot);pivot.updateMatrixWorld(true);
  for(const part of parts){
   if(part.parent!==parent||Math.abs(part.position.z-center.z)>.24||Math.abs(part.position.y-center.y)>.24||Math.abs(part.position.x-center.x)>.24)continue;
   pivot.attach(part);
  }
 }
}

/** Compact an index partition without changing UVs, normals, colors or any
 * source triangle. Keeping only referenced vertices avoids duplicating the
 * complete car's buffers for each wheel. Instances then share these geometries. */
function geometryPart(source:T.BufferGeometry,runs:number[][],id:number,count:number,remap:Uint32Array,vertices:Uint32Array){
 // Each part numbers vertices in first-use order. A zero slot is unused,
 // so adjacent wheels can safely reference the same source vertex.
 remap.fill(0);
 let used=0,written=0;
 const index=source.index;
 const out=Math.min(remap.length,count)<=65535?new T.Uint16BufferAttribute(count,1):new T.Uint32BufferAttribute(count,1);
 for(const [start,triangles,part]of runs){
  if(part!==id)continue;
  const end=(start+triangles)*3;
  for(let i=start*3;i<end;i++){
   const vertex=index?index.getX(i):i;
   let slot=remap[vertex];
   if(!slot){
    vertices[used++]=vertex;
    remap[vertex]=slot=used;
   }
   out.array[written++]=slot-1;
  }
 }
 const geometry=new T.BufferGeometry();
 for(const [name,attribute]of Object.entries(source.attributes)){
  // Copy raw components, including normalized integers and interleaved data.
  const src=attribute as T.InterleavedBufferAttribute;
  const size=attribute.itemSize,stride=src.isInterleavedBufferAttribute?src.data.stride:size;
  const offset=src.isInterleavedBufferAttribute?src.offset:0,input=attribute.array;
  const ArrayType=attribute.array.constructor as {new(length:number):T.TypedArray};
  const array=new ArrayType(used*size);
  for(let i=0;i<used;i++){
   const from=vertices[i]*stride+offset,to=i*size;
   for(let c=0;c<size;c++)array[to+c]=input[from+c];
  }
  geometry.setAttribute(name,new T.BufferAttribute(array,size,attribute.normalized));
 }
 // Match BufferGeometry.setIndex(number[]): index 65535 is reserved for
 // primitive restart. A large input can still yield a compact wheel.
 geometry.setIndex(used<=65535&&out instanceof T.Uint32BufferAttribute?new T.Uint16BufferAttribute(out.array,1):out);
 geometry.computeBoundingBox();geometry.computeBoundingSphere();return geometry;
}

/** Geometry partitions are prepared offline from the checked-in GLBs. Runtime
 * loading performs linear copies only, with no connectivity search on phones. */
export function prepareModelWheels(root:T.Object3D,assetId:string){
 const layout=(layouts as Record<string,WheelRigLayout>)[assetId];if(!layout)return;
 const meshes=new Map<string,T.Mesh>();root.traverse(o=>{if(o instanceof T.Mesh)meshes.set(o.name,o);});
 // A replacement asset must get a new rig manifest, never partially use old
 // triangle ranges and accidentally remove body panels.
 for(const [name,partition]of Object.entries(layout.meshes)){
  const mesh=meshes.get(name);if(!mesh||(mesh.geometry.index?.count??mesh.geometry.getAttribute('position').count)!==partition.triangles*3){root.userData.wheelRigWarning=`Wheel geometry changed: ${name}`;return;}
 }
 const axleMid=(Math.min(...layout.wheels.map(w=>w.center[0]))+Math.max(...layout.wheels.map(w=>w.center[0])))/2;
 const pivots=layout.wheels.map((wheel,i)=>{
  const pivot=new T.Group();pivot.name=`Rolling-wheel-${i}`;
  const front=layout.wheels.length===4&&wheel.center[0]>axleMid;
  pivot.userData.rollingWheel={axis:wheel.axis??layout.axis,radius:wheel.radius,front};
  if(front){const steer=new T.Group();steer.name=`Steering-wheel-${i}`;steer.position.fromArray(wheel.center);root.add(steer);steer.add(pivot);}
  else{pivot.position.fromArray(wheel.center);root.add(pivot);}
  return pivot;
 });
 root.updateMatrixWorld(true);
 for(const [name,partition]of Object.entries(layout.meshes)){
  const mesh=meshes.get(name)!,original=mesh.geometry,groups=new Map<number,number>();
  // Count by manifest run, preserving group insertion order. A whole
  // wheel only needs reparenting, with no scan of its index buffer.
  for(const [,count,id]of partition.runs)groups.set(id,(groups.get(id)??0)+count*3);
  if(groups.size===1){const id=groups.keys().next().value!;if(id>=0)pivots[id].attach(mesh);continue;}
  const remap=new Uint32Array(original.getAttribute('position').count);
  const vertices=new Uint32Array(Math.min(remap.length,Math.max(...groups.values())));
  for(const [id,count]of groups){
   const part=mesh.clone(false);
   part.geometry=geometryPart(original,partition.runs,id,count,remap,vertices);
   part.name=`${mesh.name}-${id<0?'stationary':`wheel-${id}`}`;
   mesh.parent!.add(part);part.updateMatrixWorld(true);if(id>=0)pivots[id].attach(part);
  }
  mesh.removeFromParent();original.dispose();
 }
 // The Focus source repeats the right rims on the left, with both hubs
 // facing inward. Turn the assembled wheels about their own centres before
 // capturing the rest quaternions. Axles and steering parents stay unchanged.
 if(assetId==='ford')pivots.forEach((pivot,i)=>{
  if(layout.wheels[i].center[2]<0)pivot.rotation.y=Math.PI;
 });
}
