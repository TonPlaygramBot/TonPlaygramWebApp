// @vitest-environment node
import * as T from 'three';
import {expect,it,vi} from 'vitest';
import {BenchSupport} from './BenchSupport';
import {benchKit,BENCH_FINISHES,BENCH_WIDTH} from './BenchKits';
import {BENCHES} from './benchSites.mjs';
import {ParkFurniture} from './ParkFurniture';

// A small pavement tile with constant gradients across its two triangles.
function walk(x:number,z:number,level:number){
 const g=new T.BufferGeometry();
 const points=[[-1,-1],[1,-1],[1,1],[1,1],[-1,1],[-1,-1]];
 g.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([u,v])=>[x+u,level+.042*u-.023*v,z+v]),3));
 g.setAttribute('corridorMaterial',new T.Uint8BufferAttribute(new Uint8Array(6).fill(32),1));
 return g;
}

it('the four leg plates follow a streamed crossing and the seated person keeps the same seat contact',()=>{
 const [id,x,z,yaw,width,,pavement]=BENCHES[0];
 const g=walk(x,z,.16);
 let loaded=false;
 const layer=new ParkFurniture({paving:{raisedPavingAt:()=>loaded?g:undefined}});
 try{
  const point={x,z};
  layer.update(point,false);
  const mesh=layer.group.children[0] as T.InstancedMesh;
  const drops=mesh.geometry.getAttribute('benchDrop') as T.InstancedBufferAttribute;
  expect(layer.seats[0].id).toBe(id);
  expect(mesh.instanceMatrix.array[13]).toBeCloseTo(pavement/100,5);
  loaded=true;
  layer.update(point,false);
  const base=mesh.instanceMatrix.array[13];
  const expected=[];
  for(let i=0;i<4;i++){
   const dx=(i&1?1:-1)*.615*width/100/BENCH_WIDTH;
   const dz=(i&2?1:-1)*.185;
   const u=dx*Math.cos(yaw)+dz*Math.sin(yaw),v=-dx*Math.sin(yaw)+dz*Math.cos(yaw);
   const contact=.16+.042*u-.023*v;
   expected.push(contact);
   expect(base+drops.array[i]).toBeCloseTo(contact,5);
  }
  expect(base).toBeCloseTo(Math.max(...expected),5);
  expect(layer.seats[0].y).toBeCloseTo(base+.478,6);
  const v=drops.version;
  layer.update(point,false);
  expect(drops.version).toBe(v);
  loaded=false;
  layer.update(point,true);
  expect(mesh.instanceMatrix.array[13]).toBeCloseTo(pavement/100,5);
  expect(Array.from(drops.array.slice(0,4))).toEqual([0,0,0,0]);
  expect(layer.seats[0].y).toBe(pavement/100+.478);
  const release=vi.spyOn(mesh.customDepthMaterial!,'dispose');
  layer.dispose();layer.dispose();
  expect(release).toHaveBeenCalledTimes(1);
 }finally{g.dispose();layer.dispose();}
});

it('a stone plinth remains rigid and a disconnected storey cannot raise its seat',()=>{
 const p=new BenchSupport({x:0,z:0,yaw:0,width:1.65,style:2,pavement:.08});
 for(const level of [.16,3]){
  const g=walk(0,0,level);
  p.sample({raisedPavingAt:()=>g});
  expect(p.base).toBeCloseTo(level===3 ? .08 : .16+.042*.69+.023*.2,5);
  expect(Array.from(p.drop)).toEqual([0,0,0,0]);
  g.dispose();
 }
});

it('retains the seat height and surface classes on all six profiles in one bounded mesh per finish',()=>{
 for(const [style,name] of BENCH_FINISHES.entries()){
  const geometry=benchKit(style);
  const positions=geometry.getAttribute('position'),tags=geometry.getAttribute('benchFinish');
  const board=name.startsWith('timber')?1:name.startsWith('stone')?2:3;
  expect(positions.count).toBe(tags.count);
  expect(positions.count/3).toBeLessThan(1200);
  let height=0,bevel=false;
  const n=geometry.getAttribute('normal');
  for(let i=0;i<positions.count;i++){
   // Exclude the lip of the curved stone back at +Z.
   if(tags.getX(i)!==board||positions.getY(i)>.50||positions.getZ(i)>0)continue;
   height=Math.max(height,positions.getY(i));
   if(Math.abs(n.getZ(i))>.5&&Math.abs(n.getY(i))>.5)bevel=true;
  }
  expect(height).toBeCloseTo(board===2 ? .483 : .478,5);
  expect(bevel).toBe(true);
  geometry.dispose();
 }
});
