import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {Car,State} from '../shared/engine.mjs';
import {busSeat} from './BusCabin';
import {BusVisuals} from './BusVisuals';
import {collectRollingWheels,prepareBusWheels,rollWheels} from '../rollingWheels';
import {TransitDisplay} from './TransitDisplay';

afterEach(()=>{vi.restoreAllMocks();});

function bus(overrides:Partial<Car>={}):Car{
  return {id:'bus-1',model:'tirana-bus',x:1,z:0,heading:.24,trailerHeading:.62,
    speed:0,steering:0,vx:0,vz:0,driver:null,npcDriver:true,routeName:'Unaza',
    passengers:Array.from({length:20},(_,seat)=>({seat,face:seat%4,shirt:seat%6})),...overrides};
}
function canvas(){
  const ctx={fillRect:vi.fn(),fillText:vi.fn()};
  vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockReturnValue(ctx as unknown as CanvasRenderingContext2D);
  return ctx;
}

// Only replace transport. Exercise the same GLB parser, materials, hierarchy,
// instance matrices and rendering decisions as the population layer.
async function fleet(missing?:string){
  canvas();
  vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(function(this:GLTFLoader,url:string){
    if(missing && url.endsWith(missing))return Promise.reject(new Error('offline '+missing));
    const raw=readFileSync('public'+url);
    return this.parseAsync(new Uint8Array(raw).buffer,'');
  });
  const layer=new BusVisuals();
  await layer.ready;
  const update=(cars:Car[],elapsed:number,battery=false,firstPerson?:string)=>{
    layer.update({cars,traffic:[],elapsed} as State,{x:0,z:0},1/30,battery,firstPerson);
    layer.group.updateMatrixWorld(true);
  };
  return {layer,update};
}
function batch(root:T.Object3D,name:string){
  const mesh=root.getObjectByName(name);
  expect(mesh).toBeInstanceOf(T.InstancedMesh);
  return mesh as T.InstancedMesh;
}
function matrix(mesh:T.InstancedMesh,i=0){
  const m=new T.Matrix4();
  mesh.getMatrixAt(i,m);
  return m;
}

it('seats twenty riders above actual cushions on both sides of the turning hinge',async()=>{
  const {layer,update}=await fleet();
  expect(layer.errors).toEqual([]);
  const car=bus();
  update([car],1);
  const root=layer.group.children[0],hinge=root.getObjectByName('ArticulatedRear')!;
  expect(hinge.rotation.y).toBeCloseTo(car.trailerHeading!-car.heading);
  const occupied=new Set<string>();
  for(const rear of [false,true]){
    const parent=root.getObjectByName(rear?'Seated · rear':'Seated · front')!;
    expect(parent.parent).toBe(rear?hinge:root);
    const cushion=root.getObjectByName(rear?'Seat_cushion016':'Seat_cushion')!;
    const bodies=batch(parent,'Rider'),jackets=batch(parent,'Jacket');
    const clean=batch(parent,'Clean'),beards=batch(parent,'Bearded');
    expect(bodies.count).toBe(rear?8:12);
    expect(jackets.count).toBe(bodies.count);
    expect(clean.count+beards.count).toBe(bodies.count);
    expect(jackets.instanceColor?.count).toBe(bodies.count);
    expect(jackets.instanceColor!.getX(0)).not.toBe(jackets.instanceColor!.getX(1));
    for(let i=0;i<bodies.count;i++){
      const pose=matrix(bodies,i),hip=new T.Vector3().setFromMatrixPosition(pose);
      const seat=busSeat(i+(rear?12:0))!;
      expect(hip.x).toBeCloseTo(seat.x);
      expect(hip.z).toBeCloseTo(seat.z);
      expect(matrix(jackets,i).equals(pose)).toBe(true);
      const head=new T.Vector3().setFromMatrixPosition(matrix(i%2?beards:clean,i>>1));
      expect(head.x).toBeCloseTo(hip.x);
      expect(head.z).toBeCloseTo(hip.z);
      expect(head.y-hip.y).toBeGreaterThan(.45);
      expect(head.y-hip.y).toBeLessThan(.7);
      // In the source pose the extended legs face +Z. On the bus they must
      // point towards its nose rather than into the upholstered back.
      expect(new T.Vector3(0,0,1).transformDirection(pose).z).toBeLessThan(-.99);
      hip.applyMatrix4(bodies.matrixWorld);
      occupied.add(hip.toArray().map(v=>v.toFixed(3)).join(','));
      const down=new T.Raycaster(hip,new T.Vector3(0,-1,0),0,.2);
      expect(down.intersectObject(cushion,false).length).toBeGreaterThan(0);
    }
  }
  expect(occupied.size).toBe(20);
  layer.dispose();
});

it('ignores invalid seats, deduplicates a seat and hides the NPC driver during takeover',async()=>{
  const {layer,update}=await fleet();
  const car=bus({passengers:[-1,0,0,3.5,20].map(seat=>({seat,face:0,shirt:3}))});
  update([car],0);
  const root=layer.group.children[0],driver=root.getObjectByName('Cab driver')!;
  expect(batch(root,'Rider').count).toBe(1);
  expect(root.getObjectByName('Seated · rear')!.children).toHaveLength(0);
  expect(driver.visible).toBe(true);
  car.driver='local';
  update([car],1);
  expect(driver.visible).toBe(false);
  update([car],2,false,car.id);
  expect(root.visible).toBe(false);
  car.driver=null;
  update([car],3);
  expect(root.visible && driver.visible).toBe(true);
  layer.dispose();
});

it('turns the driver gradually as the doors slide open, and returns his gaze on closing',async()=>{
  const {layer,update}=await fleet();
  const car=bus({livery:1});
  update([car],0);
  const root=layer.group.children[0];
  const driver=root.getObjectByName('Cab driver')!;
  const head=driver.getObjectByName('Bearded')!;
  const forward=head.quaternion.clone();
  const door=root.getObjectByName('Door_0_1')!,closed=door.position.clone();
  car.doorsUntil=5;
  update([car],.05);
  const initial=forward.angleTo(head.quaternion);
  expect(initial).toBeGreaterThan(0);
  update([car],.5);
  const watching=forward.angleTo(head.quaternion);
  const travel=door.position.distanceTo(closed);
  expect(watching).toBeGreaterThan(initial);
  expect(travel).toBeGreaterThan(0);
  update([car],4.5);
  expect(forward.angleTo(head.quaternion)).toBeLessThan(watching);
  expect(door.position.distanceTo(closed)).toBeLessThan(travel);
  layer.dispose();
});

it('updates nearby heads once per animation step, throttles at range and recovers after a clock reset',async()=>{
  const {layer,update}=await fleet();
  const car=bus();
  update([car],1);
  const root=layer.group.children[0],front=root.getObjectByName('Seated · front')!;
  const heads=batch(front,'Clean'),riders=batch(front,'Rider');
  const original=matrix(heads),body=matrix(riders),v=heads.instanceMatrix.version;
  update([car],1.01);
  expect(heads.instanceMatrix.version).toBe(v);
  car.doorsUntil=5;
  update([car],2);
  expect(heads.instanceMatrix.version).toBe(v+1);
  expect(matrix(heads).equals(original)).toBe(false);
  expect(matrix(riders).equals(body)).toBe(true);
  car.x=32;
  update([car],3,true);
  expect(front.visible).toBe(true);
  expect(heads.instanceMatrix.version).toBe(v+1);
  car.x=65;
  update([car],4,true);
  expect(front.visible).toBe(false);
  update([car],5);
  expect(front.visible).toBe(true);
  car.x=2;
  update([car],0);
  expect(heads.instanceMatrix.version).toBe(v+2);
  layer.dispose();
});

it('releases per-bus buffers on culling and retains shared GLB resources until final shutdown',async()=>{
  const {layer,update}=await fleet();
  const a=bus(),b=bus({id:'bus-2',x:15});
  update([a,b],0);
  const [first,second]=layer.group.children;
  const riders=batch(first,'Rider'),other=batch(second,'Rider');
  expect(riders.geometry).toBe(other.geometry);
  expect(riders.material).toBe(other.material);
  expect(riders.instanceMatrix).not.toBe(other.instanceMatrix);
  const buffer=vi.spyOn(riders,'dispose'),asset=vi.spyOn(riders.geometry,'dispose');
  const finalBuffer=vi.spyOn(other,'dispose');
  a.x=400;
  update([a,b],1);
  expect(first.parent).toBeNull();
  expect(buffer).toHaveBeenCalledTimes(1);
  expect(finalBuffer).not.toHaveBeenCalled();
  expect(asset).not.toHaveBeenCalled();
  a.x=1;
  a.passengers=a.passengers!.slice(0,2);
  update([a,b],2);
  expect(batch(layer.group.getObjectByName(a.id)!,'Rider').count).toBe(2);
  layer.dispose();
  layer.dispose();
  expect(finalBuffer).toHaveBeenCalledTimes(1);
  expect(asset).toHaveBeenCalledTimes(1);
  expect(layer.group.children).toHaveLength(0);
});

it('shares the display texture, retains the platform through closing and repaints only changed text',()=>{
  const ctx=canvas();
  const root=new T.Group(),rear=new T.Group();
  root.add(rear);
  const display=new TransitDisplay(root,rear);
  const sign=(name:string)=>(root.getObjectByName(name) as T.Mesh<T.PlaneGeometry,T.MeshBasicMaterial>).material;
  const front=sign('Route · front'),texture=front.map!;
  expect(sign('Route · curb').map).toBe(texture);
  const lamp=rear.getObjectByName('Door status') as T.Mesh<T.BoxGeometry,T.MeshBasicMaterial>;
  const car=bus({stopTarget:{id:'A',name:'Myslym Shyri'}});
  expect(display.update(car,0)).toBe(false);
  const version=texture.version;
  const idle=lamp.material.color.getHex();
  car.stopTarget=null;
  car.berthedAt='Myslym Shyri';
  car.doorsUntil=6;
  expect(display.update(car,1)).toBe(true);
  const changing=lamp.material.color.getHex();
  expect(changing).not.toBe(idle);
  expect(display.update(car,3)).toBe(true);
  expect(lamp.material.color.getHex()).not.toBe(changing);
  expect(display.update(car,5.5)).toBe(false);
  expect(lamp.material.color.getHex()).toBe(changing);
  expect(texture.version).toBe(version);
  display.update(car,7);
  display.update(car,8);
  expect(ctx.fillText.mock.calls.map(args=>args[0])).toEqual(['MYSLYM SHYRI','UNAZA']);
  expect(texture.version).toBe(version+1);
  const dispose=vi.spyOn(texture,'dispose');
  display.dispose();
  expect(dispose).toHaveBeenCalledTimes(1);
});

it('shows the current stop on a late first frame and clears it if control changes',()=>{
  const ctx=canvas(),display=new TransitDisplay(new T.Group());
  const car=bus({doorsUntil:8,berthedAt:'Qyteti Studenti',routeName:undefined});
  expect(display.update(car,6)).toBe(true);
  car.driver='local';
  expect(display.update(car,6.1)).toBe(false);
  expect(ctx.fillText.mock.calls.map(args=>args[0])).toEqual(['QYTETI STUDENTI','TIRANË']);
  display.dispose();
});

it('keeps a moving bus and its route signs when the optional passenger GLB is offline',async()=>{
  vi.spyOn(console,'warn').mockImplementation(()=>{});
  const {layer,update}=await fleet('bus-occupants.glb');
  expect(layer.errors).toHaveLength(1);
  const car=bus();
  update([car],0);
  const root=layer.group.children[0];
  expect(root.getObjectByName('Cab driver')).toBeUndefined();
  expect(root.getObjectByName('Route · front')).toBeDefined();
  car.x=21;
  update([car],1);
  expect(root.position.x).toBe(21);
  layer.dispose();
});

it('keeps every fastener on its moving axle and shares only the geometry across buses',async()=>{
  const {layer,update}=await fleet();
  const car=bus({speed:9});
  update([car,bus({id:'parked',x:30})],1);
  const [moving,parked]=layer.group.children;
  const bytes=readFileSync('public/assets/tirana-streets/population/tirana-articulated-bus.glb');
  const original=(await new GLTFLoader().parseAsync(new Uint8Array(bytes).buffer,'')).scene;
  prepareBusWheels(original);
  original.position.copy(moving.position);
  original.quaternion.copy(moving.quaternion);
  original.getObjectByName('ArticulatedRear')!.rotation.y=car.trailerHeading!-car.heading;
  const reference=collectRollingWheels(original);
  rollWheels(reference,car.speed,1/30);
  original.updateMatrixWorld(true);
  const wheels=collectRollingWheels(moving),idle=collectRollingWheels(parked);
  expect(wheels).toHaveLength(6);
  const disposed=vi.fn();
  for(const [i,{pivot}] of wheels.entries()){
    const merged=pivot.getObjectByName('Wheel fasteners') as T.Mesh;
    const other=idle[i].pivot.getObjectByName('Wheel fasteners') as T.Mesh;
    expect(merged.geometry).toBe(other.geometry);
    expect(pivot.quaternion.equals(idle[i].pivot.quaternion)).toBe(false);
    expect(merged.castShadow && merged.receiveShadow).toBe(true);
    merged.geometry.addEventListener('dispose',disposed);
    const bolts=reference[i].pivot.children.filter(o=>o.name.startsWith('Wheel_bolt')) as T.Mesh[];
    expect(bolts).toHaveLength(8);
    let index=0,maxError=0;
    const vertex=(m:T.Mesh,j:number)=>new T.Vector3()
      .fromBufferAttribute(m.geometry.attributes.position,m.geometry.index!.getX(j))
      .applyMatrix4(m.matrixWorld);
    for(const bolt of bolts)for(let j=0;j<bolt.geometry.index!.count;j++)
      maxError=Math.max(maxError,vertex(merged,index++).distanceTo(vertex(bolt,j)));
    expect(merged.geometry.index!.count).toBe(index);
    expect(maxError).toBeLessThan(1e-6);
  }
  update([],2);
  expect(disposed).not.toHaveBeenCalled();
  layer.dispose();
  expect(disposed).toHaveBeenCalledTimes(6);
});
