// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {StreetCovers} from './StreetCovers';
import {UrbanRoadCells} from './UrbanRoadCells';

it('keeps the cast tread inside the old footprint, height and triangle budget in one indexed draw',()=>{
 const group=new T.Group(),covers=new StreetCovers(group);
 try{
   covers.add(new T.Group(),[{x:0,z:0,yaw:0}]);
   covers.update({x:0,z:0},false);
   const mesh=group.children[0] as T.InstancedMesh;
   const g=mesh.geometry,p=g.getAttribute('position'),index=g.index!;
   expect(group.children).toHaveLength(1);
   expect(index.count).toBeLessThanOrEqual(420*3);
   expect(index.array.byteLength+Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,0)).toBeLessThan(8500);
   expect(g.getAttribute('color').normalized).toBe(true);
   const a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3();
   for(let i=0;i<p.count;i++){
     a.fromBufferAttribute(p,i);
     expect(Math.hypot(a.x,a.z)).toBeLessThanOrEqual(.37001);
     expect(a.y).toBeGreaterThanOrEqual(0);
     expect(a.y).toBeLessThanOrEqual(.00901);
     expect(b.fromBufferAttribute(g.getAttribute('normal'),i).length()).toBeCloseTo(1,1);
   }
   for(let i=0;i<index.count;i+=3){
     a.fromBufferAttribute(p,index.getX(i));
     b.fromBufferAttribute(p,index.getX(i+1));
     c.fromBufferAttribute(p,index.getX(i+2));
     expect(b.sub(a).cross(c.sub(a)).y).toBeGreaterThan(0);
   }
 }finally{covers.dispose();}
});

it('retains unchanged GPU slots when passing lids, but updates on sector visibility and replacement',()=>{
 const group=new T.Group(),owner=new T.Group(),covers=new StreetCovers(group);
 try{
   covers.add(owner,[{x:0,z:0,yaw:0},{x:25,z:0,yaw:1}]);
   covers.update({x:0,z:0},false);
   const mesh=group.children[0] as T.InstancedMesh;
   const version=mesh.instanceMatrix.version;
   for(let x=4;x<=52;x+=4)covers.update({x,z:0},false);
   expect(mesh.instanceMatrix.version).toBe(version);
   expect(mesh.count).toBe(2);
   owner.visible=false;covers.visibilityChanged(owner);
   covers.update({x:52,z:0},false);
   expect(mesh.visible).toBe(false);
   owner.visible=true;covers.visibilityChanged(owner);
   covers.update({x:52,z:0},true);
   expect(mesh.visible).toBe(true);
   expect(mesh.count).toBe(1);
   const transform=new T.Matrix4();
   mesh.getMatrixAt(0,transform);
   expect(transform.elements[12]).toBe(25);
   covers.add(owner,[{x:36,z:0,yaw:1}]);
   covers.update({x:52,z:0},true);
   mesh.getMatrixAt(0,transform);
   expect(transform.elements[12]).toBe(36);
   expect(mesh.boundingSphere!.center.x).toBeCloseTo(36);
 }finally{covers.dispose();}
});

it('streams the same lid batch across four different road districts, only for Career',()=>{
 const other=new UrbanRoadCells(false,true);
 try{expect(other['covers']).toBeUndefined();}finally{other.dispose();}
 const roads=new UrbanRoadCells(false,true,undefined,true);
 const covers=roads['covers']!;
 try{
   let batch:T.Object3D|undefined;
   for(const key of ['-2:0','1:0','0:-2','0:1']){
     const district=roads['districts'].find(d=>d.key===key)!;
     roads['selectedDistricts'].add(district);
     for(const step of roads['buildDistrict'](district))void step;
     const lids=covers['owners'].get(district.root!)!;
     expect(lids?.length,key).toBeGreaterThan(0);
     covers.update(lids[0],true);
     const current=roads.group.getObjectByName('Career · cast iron street kit')!;
     expect(current.visible).toBe(true);
     if(batch)expect(current).toBe(batch);
     batch=current;
     roads['releaseDistrict'](district);
     covers.update(lids[0],true);
     expect(current.visible).toBe(false);
     expect(covers['owners'].size).toBe(0);
   }
 }finally{roads.dispose();}
},120000);
