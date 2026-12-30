// @vitest-environment node
import * as T from 'three';
import {expect,it} from 'vitest';
import {cityAltitude} from '../tirana-east/cityTerrain.mjs';
import {RainPuddles} from './RainPuddles';

const camera=new T.PerspectiveCamera(66,390/844,.035,500);
const look=(x:number,z:number,angle:number,height=1.66)=>{
 camera.position.set(x,height,z);
 camera.lookAt(x-Math.sin(angle)*6,.1,z-Math.cos(angle)*6);
};
const pools=(n:number,x=0,z=0)=>Array.from({length:n},(_,i)=>{
 const angle=i*2.39996,radius=3+i*.14;
 return {x:x+Math.cos(angle)*radius,z:z+Math.sin(angle)*radius,amount:.23+(i%7)*.12,yaw:angle};
});
const rows=(layer:RainPuddles)=>{
 const mesh=layer['mesh'],spray=layer['spray']!.mesh;
 const ids=layer['view']!.rows;
 return Array.from({length:mesh.count},(_,i)=>{
  const m=new T.Matrix4();
  mesh.getMatrixAt(i,m);
  const read=(attr:string)=>{
   const a=mesh.geometry.getAttribute(attr);
   return [a.getX(i),a.getY(i),a.getZ(i),a.getW(i)];
  };
  return {id:ids[i],m,fill:mesh.geometry.getAttribute('localFill').getX(i),
    wall:read('poolWall'),rise:read('poolRise'),spray:spray.visible&&i<spray.geometry.instanceCount};
 });
};

it('keeps original matrix, reflector assignment, fill and impact budget after camera cuts and changing stream order',()=>{
 const all=new RainPuddles(true),view=new RainPuddles(true);
 let drains=pools(60);
 all.drainage=view.drainage=()=>drains;
 try{
  for(let frame=0;frame<12;frame++){
   const battery=frame%5>=3;
   if(frame===7)drains=pools(60,-381,157);
   const x=frame<7?0:-381,z=frame<7?0:157;
   camera.aspect=frame%3===0?360/800:390/844;camera.updateProjectionMatrix();
   look(x,z,frame*1.27,frame%4===0?4.15:1.66);
   drains[5].amount*=.95;
   all.update(frame,camera.position,1,1,battery);
   view.update(frame,camera.position,1,1,battery,undefined,camera);
   const source=rows(all),drawn=rows(view);
   expect(drawn.length).toBeLessThan(source.length);
   const keep=new Set(drawn.map(p=>p.id));
   for(const row of drawn){
    const {spray,...original}=source[row.id];
    expect({...row,spray:undefined}).toEqual({...original,spray:undefined});
    if(row.spray)expect(spray).toBe(true);
    const center=new T.Vector3().setFromMatrixPosition(row.m);
    if(spray&&center.distanceTo(camera.position)<(battery?9:15))expect(row.spray).toBe(true);
   }
   // Check independently projected geometry, including glancing views
   // where the centre has left the screen but an outer vertex has not.
   const geometry=all['mesh'].geometry.getAttribute('position');
   const point=new T.Vector3(),datum=cityAltitude(x,z);
   for(const row of source){
    for(let j=0;j<geometry.count;j++){
     point.fromBufferAttribute(geometry,j).applyMatrix4(row.m);
     point.y+=cityAltitude(point.x,point.z)-datum;
     point.project(camera);
     if(Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1){
      expect(keep.has(row.id)).toBe(true);break;
     }
    }
   }
  }
 }finally{all.dispose();view.dispose();}
});

it('re-exposes the first streamed row after a hidden refresh, including drain changes, without stale droplets',()=>{
 const layer=new RainPuddles(true),mesh=layer['mesh'],spray=layer['spray']!.mesh;
 let site={x:0,z:5,amount:.55,yaw:.35};
 layer.drainage=()=>[site];
 const update=()=>layer.update(1,camera.position,0,.11,false,undefined,camera);
 try{
  look(0,0,0);update();
  expect(mesh.count).toBe(0);
  expect(spray.visible).toBe(false);
  site={...site,z:7};update();
  look(0,0,Math.PI);update();
  expect(rows(layer)[0].m.elements[14]).toBe(7);
  const version=mesh.instanceMatrix.version;
  site.amount=.16;update();
  expect(rows(layer)[0].fill).toBeCloseTo(.4);
  expect(mesh.instanceMatrix.version).toBe(version);
  expect(spray.visible).toBe(true);
  look(0,0,0);update();
  expect(layer.group.visible).toBe(false);
  layer.update(0,camera.position,0,0);
  expect(mesh.count).toBe(1);
  expect(spray.visible).toBe(false);
 }finally{layer.dispose();}
});

it('retains pending fill changes across skipped frames and smaller views',()=>{
 const layer=new RainPuddles(true),fill=layer['fill']!;
 const near={x:0,z:5,amount:.49,yaw:0};
 const far={x:0,z:7,amount:.25,yaw:0};
 let sites=[near,far];
 layer.drainage=()=>sites;
 try{
  look(0,0,Math.PI);
  const update=()=>layer.update(1,camera.position,0,.11,false,undefined,camera);
  update();
  fill.clearUpdateRanges(); // first frame uploaded
  far.amount=.81;update();
  sites=[near];near.amount=.04;update();
  sites=[near,far];update();
  expect(fill.updateRanges).toEqual([{start:0,count:2}]);
  expect(fill.getX(1)).toBeCloseTo(.9);
 }finally{layer.dispose();}
});
