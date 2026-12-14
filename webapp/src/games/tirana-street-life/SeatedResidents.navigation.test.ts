import {readFileSync} from 'node:fs';
import {afterEach,expect,it,vi} from 'vitest';
import * as T from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {ParkFurniture} from '../tirana-neighbourhood/ParkFurniture';
import {SeatedResidents,type PublicSeat} from './SeatedResidents';

const place={id:2619377176,x:13,y:.486,z:19,yaw:Math.PI/2,shelter:true};
afterEach(()=>{vi.unstubAllGlobals();vi.restoreAllMocks();});

function models(){
  const loader=vi.spyOn(GLTFLoader.prototype,'loadAsync').mockImplementation(function(this:GLTFLoader,url:string){
    const raw=readFileSync('public'+url);
    return this.parseAsync(new Uint8Array(raw).buffer,'');
  });
  const layer=new SeatedResidents();
  const mesh=(name:string)=>layer.group.getObjectByName(name) as T.InstancedMesh;
  const count=()=>mesh('Reading').count+mesh('Waiting').count;
  return {loader,layer,mesh,count};
}

it('loads just once near a visible seat, faces the aisle and plants the shoes on the deck',async()=>{
  const {loader,layer,mesh,count}=models();
  const frame=(t:number,central:PublicSeat[])=>layer.update(t,place,false,central,[],[]);
  frame(0,[]);frame(1,[{...place,x:130}]);
  expect(loader).not.toHaveBeenCalled();
  frame(2,[place]);frame(2.5,[place]);
  expect(loader).toHaveBeenCalledTimes(1);
  await loader.mock.results[0].value;
  frame(2.51,[place]);
  expect(count()).toBe(2);
  const contacts=mesh('Seat and shoe contact');
  expect(contacts.count).toBe(6);
  const seats=[];
  for(const name of ['Waiting','Reading']){
    const body=mesh(name),transform=new T.Matrix4();
    expect(body.count).toBe(1);
    body.getMatrixAt(0,transform);
    const box=body.geometry.boundingBox!.clone().applyMatrix4(transform);
    expect(box.min.y).toBeCloseTo(.012,2);
    // A single low heel can fool an overall bounding box. Check both
    // ends of the outsole against the actual shelter floor.
    const points=body.geometry.getAttribute('position');
    for(const foot of [-1,1])for(const z of [.32,.55]){
      let lowest=Infinity;
      for(let i=0;i<points.count;i++){
        if(points.getX(i)*foot>0&&Math.abs(points.getZ(i)-z)<.05){
          const vertex=new T.Vector3().fromBufferAttribute(points,i).applyMatrix4(transform);
          lowest=Math.min(lowest,vertex.y);
        }
      }
      expect(Math.abs(lowest-.012)).toBeLessThan(.009);
    }
    expect(box.max.x-place.x).toBeGreaterThan(.5);
    seats.push(transform.elements[14]);
    const coat=mesh(name==='Waiting'?'Coat':'ReaderCoat');
    expect(coat.instanceMatrix.array.slice(0,16)).toEqual(body.instanceMatrix.array.slice(0,16));
  }
  // The atlas-free book uses byte-normalised vertices. Casting 0..1
  // floats straight to bytes used to turn both cover and paper black.
  const colours=mesh('Reading').geometry.getAttribute('color');
  let pages=0;
  for(let i=0;i<colours.count;i++)if(colours.getX(i)>.95&&colours.getY(i)>.8)pages++;
  expect(pages).toBeGreaterThan(12);
  expect(Math.abs(seats[0]-seats[1])).toBeCloseTo(.81);
  const face=mesh('Clean'),body=mesh('Waiting');
  const still=body.instanceMatrix.version,look=face.instanceMatrix.version;
  frame(3,[place]);
  expect(body.instanceMatrix.version).toBe(still);
  expect(face.instanceMatrix.version).toBeGreaterThan(look);
  frame(4,[]);
  expect(count()).toBe(0);
  expect(layer.group.children.every(child=>!child.visible)).toBe(true);
  const release=vi.spyOn(face.geometry,'dispose');
  const material=vi.spyOn(body.material as T.Material,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
  expect(material).toHaveBeenCalledTimes(1);
  expect(layer.group.children).toHaveLength(0);
});

it('limits both quality profiles, respects reduced motion, and clears the street overnight',async()=>{
  vi.stubGlobal('matchMedia',()=>({matches:true}));
  const {loader,layer,mesh,count}=models();
  const many=Array.from({length:6},(_,i)=>({...place,x:place.x+3*i}));
  const frame=(time:number,low=false)=>layer.update(time,place,low,[],many,[]);
  frame(0);
  await loader.mock.results[0].value;
  frame(.01);
  expect(count()).toBe(8);
  const version=mesh('Bearded').instanceMatrix.version;
  frame(.6);frame(1.2);
  expect(mesh('Bearded').instanceMatrix.version).toBe(version);
  frame(1.21,true);
  expect(count()).toBe(3);
  layer.hour=2;frame(1.22);
  expect(count()).toBe(0);
  layer.hour=12;frame(0);
  expect(count()).toBe(8);
  layer.dispose();
});

it('uses actual mapped park seating, not nearby pedestrians or offscreen benches',async()=>{
  const park=new ParkFurniture();
  const {loader,layer,mesh}=models();
  const point={x:185.06,z:-236.59};
  park.update(point,false);
  const first=park.seats.find(row=>row.id===4192377857)!;
  expect(first.yaw).toBeCloseTo(Math.PI-.1546);
  layer.update(0,point,false,[],[],[first]);
  await loader.mock.results[0].value;
  layer.update(.01,point,false,[],[],[first]);
  expect(mesh('Reading').count).toBe(1);
  park.update({x:-4500,z:7000},false);
  expect(park.seats).toHaveLength(0);
  layer.dispose();park.dispose();
});

it('releases the GLB when the owner is retired during loading',async()=>{
  const {layer,loader}=models();
  const dispose=vi.spyOn(T.BufferGeometry.prototype,'dispose');
  layer.update(0,place,false,[place],[],[]);
  layer.retire();
  await loader.mock.results[0].value;
  expect(layer.group.children).toHaveLength(0);
  expect(dispose).toHaveBeenCalledTimes(6);
  layer.dispose();
});
