// @vitest-environment node
import {test,expect} from 'vitest';
import * as T from 'three';
import {MappedBuildingCells} from '../tirana-neighbourhood/MappedBuildingCells';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {coveredTo,indexPartyWalls,type PartyWalls} from '../tirana-neighbourhood/partyWalls.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';
import {facadeEdges} from '../tirana-city-source/sourceCore.mjs';
import {buildingDetails} from '../tirana-regional-detail/layout';
import {facadeModules} from './facadeCore.mjs';
import {streetOpenings} from './GroundBays';
import {rooflineLayout} from './rooflineLayout';

const mapped=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
const options={allowEstimatedHeight:true};

test('the loaded near kit reuses the wall owner from the streamed building cell',()=>{
 const building=mapped('206840680');
 const index=indexPartyWalls(NEIGHBOURHOOD.buildings);
 const neighbours=building.p.flatMap(a=>index.get(a)??[]);
 expect(neighbours.length).toBeGreaterThan(0);
 const wall=new T.MeshStandardMaterial(),glass=new T.MeshStandardMaterial();
 const cells=new MappedBuildingCells([building,...neighbours],wall,glass,false,false,false);
 try{
  const bays=facadeModules(building,options);
  const filtered=facadeModules(building,{...options,partyWalls:cells.adjacentWalls});
  expect(filtered.length).toBeLessThan(bays.length);
  expect(filtered.length).toBeGreaterThan(0);
  expect(filtered).toEqual(facadeModules(building,{...options,partyWalls:index}));
  // An unrelated footprint with identical coordinates is not evidence of a join.
  const copy={...building,p:building.p.map(p=>p.slice())};
  expect(facadeModules(copy,{...options,partyWalls:index})).toEqual(bays);
 }finally{cells.dispose();wall.dispose();glass.dispose();}
});

test('a shorter neighbour masks the entrance and low windows, leaving upper bays in place',()=>{
 const source=mapped('206840680');
 const b={...source,h:16,tags:{building:'yes'},levels:5};
 const [edge]=facadeEdges(b.p).sort((a,b)=>b.length-a.length);
 const adjacent={...b,h:6.4};
 const partyWalls:PartyWalls=new WeakMap([[edge.a,adjacent]]);
 expect(coveredTo(adjacent,buildingGround(b))).toBeCloseTo(6.4);
 const before=facadeModules(b,options);
 const after=facadeModules(b,{...options,partyWalls});
 const front=(a:{yaw:number})=>Math.abs(a.yaw-edge.yaw)<1e-5;
 const retained=before.filter(a=>front(a)&&a.y>7.2);
 expect(retained.length).toBeGreaterThan(0);
 expect(before.some(a=>front(a)&&a.y<=7.2)).toBe(true);
 expect(after).toEqual(before.filter(a=>!front(a)||a.y>7.2));
 const trim=buildingDetails(b,undefined,partyWalls).filter(front);
 expect(trim.some(a=>a.model==='gutter')).toBe(true);
 expect(trim.every(a=>a.y>buildingGround(b)+6.4)).toBe(true);
});

test('ground glazing, pipes and low roof trim are suppressed only for joined sides',()=>{
 const block=mapped('449516371'),house=mapped('398662864');
 const openings=streetOpenings(block),edges=rooflineLayout(house);
 expect(openings.length).toBeGreaterThan(0);
 expect(edges.length).toBeGreaterThan(0);
 const index:PartyWalls=new WeakMap();
 for(const b of [block,house])for(const p of b.p)index.set(p,{...b,h:50});
 expect(streetOpenings(block,undefined,undefined,undefined,index)).toEqual([]);
 expect(rooflineLayout(house,undefined,undefined,index)).toEqual([]);
 for(const p of house.p)index.delete(p);
 expect(rooflineLayout(house,undefined,undefined,index)).toEqual(edges);
});

test('a photographed corner keeps existing detail on every unobserved return',()=>{
 for(const [id,faces] of [['419299141',[7]],['1115503303',[0,3]]] as const){
  const b={...mapped(id),h:16};
  const edges=facadeEdges(b.p);
  const before=facadeModules(b,options);
  const reserved=new Set(faces.map(i=>edges[i].yaw));
  const after=facadeModules({...b,reviewedElevation:faces.length===1?faces[0]:faces},options);
  expect(after).toEqual(before.filter(p=>!reserved.has(p.yaw)));
  expect(after.length).toBeGreaterThan(0);
  expect(after.length).toBeLessThan(before.length);
 }
});
