import * as T from 'three';

type Sample={matrix:T.Matrix4;color:number};
export type XYZ=[number,number,number];
const forward=new T.Vector3(0,0,1);

/** Static local scenery. Keep dimensions in metres, bake the transforms once
 * and batch by shape rather than allocating one draw per fruit or spoke. */
export class OldTownParts {
 private boxes:Sample[]=[];
 private fruit:Sample[]=[];
 private rings:Sample[]=[];
 private dummy=new T.Object3D();
 private add(batch:Sample[],color:number){
  this.dummy.updateMatrix();
  batch.push({matrix:this.dummy.matrix.clone(),color});
 }
 box(color:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
  this.dummy.position.set(x,y,z);this.dummy.rotation.set(pitch,yaw,0,'YXZ');this.dummy.scale.set(w,h,d);
  this.add(this.boxes,color);
 }
 beam(color:number,a:XYZ,b:XYZ,width:number){
  const axis=new T.Vector3(b[0]-a[0],b[1]-a[1],b[2]-a[2]);
  this.dummy.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2);
  this.dummy.scale.set(width,width,axis.length());
  this.dummy.quaternion.setFromUnitVectors(forward,axis.normalize());
  this.add(this.boxes,color);
 }
 bulb(color:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0){
  this.dummy.position.set(x,y,z);this.dummy.rotation.set(pitch,yaw,0,'YXZ');this.dummy.scale.set(w,h,d);
  this.add(this.fruit,color);
 }
 ring(color:number,p:XYZ,yaw:number,r:number){
  this.dummy.position.set(...p);this.dummy.rotation.set(0,yaw,0);this.dummy.scale.setScalar(r);
  this.add(this.rings,color);
 }
 build(name:string){
  const group=new T.Group();group.name=name;
  const batch=(kind:string,entries:Sample[],geometry:T.BufferGeometry,roughness:number)=>{
   const m=new T.InstancedMesh(geometry,new T.MeshStandardMaterial({roughness}),entries.length);
   m.name=name+' · '+kind;
   const color=new T.Color();
   entries.forEach((p,i)=>{m.setMatrixAt(i,p.matrix);m.setColorAt(i,color.setHex(p.color));});
   m.receiveShadow=true;m.computeBoundingSphere();group.add(m);
  };
  if(this.boxes.length)batch('structure',this.boxes,new T.BoxGeometry(),.78);
  if(this.fruit.length){
   const geo=new T.IcosahedronGeometry(1,0);
   geo.setAttribute('normal',geo.getAttribute('position').clone());
   batch('produce',this.fruit,geo,.59);
  }
  if(this.rings.length)batch('wheels',this.rings,new T.TorusGeometry(1,.058,6,28),.83);
  return group;
 }
}

export function releaseOldTown(root:T.Group){
 root.traverse(mesh=>{
  if(!(mesh instanceof T.Mesh))return;
  if(mesh instanceof T.InstancedMesh)mesh.dispose();
  mesh.geometry.dispose();
  const m=mesh.material as T.MeshStandardMaterial;
  m.map?.dispose();m.dispose();
 });
 root.removeFromParent();root.clear();
}
