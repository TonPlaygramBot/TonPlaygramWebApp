// @vitest-environment node
import {expect,it} from 'vitest';
import {streetIndex,type Road} from '../../tirana-city-source/streetAtlas.mjs';
import {junctionSearch,streetJunctions} from './streetJunctions.mjs';

function road(name:string,a:number[],b:number[],extra:object={}):Road{
  return {name,a,b,walk:false,w:5,...extra};
}

it('keeps distinct junctions and merges repeated segments and multiway streets at one node',()=>{
  const world={bounds:[-20,-20,20,20],roads:[
    road('A',[0,0],[10,0],{nodeA:1,nodeB:2}),
    road('B',[0,0],[0,-10],{nodeA:1,nodeB:3}),
    road('B',[0,10],[0,0],{nodeA:4,nodeB:1}),
    road('C',[0,0],[-10,0],{nodeA:1,nodeB:5}),
    road('B',[10,10],[10,0],{nodeA:6,nodeB:2})
  ]};
  const index=streetIndex(world);
  const primary=index.keys.get('A')!;
  const points=streetJunctions(index,primary,()=>world.roads);
  expect(points.map(p=>[p.x,p.z,p.streets.map(s=>s.name)])).toEqual([
    [0,0,['B','C']],[10,0,['B']]
  ]);
  expect(streetJunctions(index,primary,()=>world.roads)).toBe(points);
});

it('rejects coincident but unrelated nodes, crossings in the middle, private and graded roads',()=>{
  const world={bounds:[-20,-20,20,20],roads:[
    road('A',[0,0],[10,0],{nodeA:1}),
    road('Different ID',[0,0],[1,5],{nodeA:2}),
    road('Missing ID',[0,0],[2,5]),
    road('Offset',[0.1,0],[3,5],{nodeA:1}),
    road('Overpass',[5,-5],[5,5]),
    road('Private',[10,0],[5,10],{access:'private'}),
    road('Tunnel',[10,0],[6,10],{tunnel:true}),
    road('Elevated',[10,0],[8,10],{layer:1}),
    road('Bridge',[10,0],[7,10],{bridge:true}),
    road('Public',[10,0],[9,10]),
  ]};
  const index=streetIndex(world);
  const points=streetJunctions(index,index.keys.get('A')!,()=>world.roads);
  expect(points).toEqual([{x:10,z:0,streets:[index.keys.get('Public')]}]);
});

it('matches one cross street at a time and keeps each side of a divided road in distance order',()=>{
  const world={bounds:[-20,-20,20,20],roads:[
    road('Rruga e Lartë',[0,0],[10,0]),
    road('Bulevardi Qendror',[0,0],[0,-10]),
    road('Rruga Hoxha Tahsin',[0,0],[-5,-5]),
    road('Bulevardi Qendror',[10,0],[10,-10]),
    road('Bulevardi i Ri',[5,-5],[5,5]),
    road('Rruga e Lartë e Re',[5,-5],[20,-5])
  ]};
  const lookup=junctionSearch(streetIndex(world),()=>world.roads);
  const player={x:12,z:-2};
  const hits=(query:string)=>lookup(query,player)!.places;
  expect(hits('rr. e larte & blv. qendror').map(p=>p.x)).toEqual([10,0]);
  expect(hits('qendror × e lartë').map(p=>p.x)).toEqual([10,0]);
  expect(hits('e larte @ hoxha tahsim')[0].name).toBe('Rruga e Lartë × Rruga Hoxha Tahsin');
  expect(hits('blv x rr e larte').map(p=>p.x)).toEqual([10,0]);
  expect(hits('e larte &')).toHaveLength(2);
  expect(hits('e larte & qendror hoxha')).toEqual([]);
  expect(hits('e larte & blv i ri')).toEqual([]);
  expect(hits('e larte & e larte')).toEqual([]);
  expect(lookup('H&M',player)).toBeNull();
  expect(lookup('Café & Grill',player)).toBeNull();
  expect(lookup('Rruga e Lartë',player)).toBeNull();
});
