import {expect,test} from 'vitest';
import * as T from 'three';
import {PavingMasks,PavingPartition} from './pavingPartition';
import {PavementAprons} from './PavementAprons';
import {polygonHas} from './surfaceCore.mjs';
import {signedArea,splitRoadCells,roadBendCaps,type Polygon} from './roadSurfaceCore.mjs';
import {largeBuildingAprons} from './urbanLightingCore.mjs';
import {pavingDonors,pavingCell} from './roadSurfaceRegistry';
import {WORLD} from '../tiranastreets/shared/world.mjs';

const rect=(x:number,z:number,X:number,Z:number)=>[[x,z],[X,z],[X,Z],[x,Z]];
const area=(parts:Polygon[])=>parts.reduce((sum,[outer,...holes])=>sum+Math.abs(signedArea(outer))-holes.reduce((a,h)=>a+Math.abs(signedArea(h)),0),0);
const count=(parts:Polygon[],x:number,z:number)=>parts.filter(p=>polygonHas([x,z],p)).length;

test('building masks retain a courtyard, concave recess, upper passage and paths through buildings',()=>{
  const index=new PavingMasks();
  const p=[[27,0],[37,0],[37,10],[33,10],[33,6],[27,6],[27,0]];
  index.addBuilding({p,holes:[rect(29,1,31,5)]});
  index.addBuilding({p:rect(21,0,27,10),minHeight:2});
  index.addBuilding({p:rect(37,0,40,10),minY:1});
  const source=[rect(21,0,40,10)];
  const result=index.cut(source);
  expect(area(result)).toBeCloseTo(190-76+8,6);
  expect(count(result,30.2,3.4)).toBe(1);
  expect(count(result,28.4,3.3)).toBe(0);
  expect(count(result,30.1,7.3)).toBe(1);
  expect(count(result,23,4)).toBe(1);
  const raised=new PavingPartition(index);
  raised.claim(source,false);
  expect(area(raised.claim(source,true))).toBeCloseTo(68,6);
});

test('a junction shares exactly one top, with no gaps at cell or grid boundaries',()=>{
  const partition=new PavingPartition(new PavingMasks());
  const a=[rect(237,0,243,2)],b=[rect(239,-1,241,4)];
  a[0].push(a[0][0]); // closed road-cut rings occur at water margins
  const first=partition.claim(a,false),second=partition.claim(b,true);
  expect(area(first)).toBeCloseTo(12);
  expect(area(second)).toBeCloseTo(6);
  expect(count(first.concat(second),240,1)).toBe(1);
  expect(partition.claim(b,false)).toEqual([]);
  const touching=[rect(243,0,245,2).reverse()];
  expect(partition.claim(touching,false)).toEqual([touching]);
});

test('large frontage strips extend outwards in either winding and through a cell boundary only once',()=>{
  for(const p of [rect(8059,8010,8078,8030),rect(8059,8010,8078,8030).reverse()]){
    const rings=largeBuildingAprons({buildings:[{p,h:24}]});
    expect(count(rings.map(r=>[r]),8077,8015)).toBe(0);
    expect(count(rings.map(r=>[r]),8079,8015)).toBe(1);
  }
  const material=new T.MeshBasicMaterial();
  const layer=new PavementAprons({buildings:[
    {p:rect(8059,8010,8078,8030),h:24},
    {p:rect(8082,8010,8100,8030),h:24},
    {p:rect(8079,8018,8081,8020),h:4},
  ]},material);
  try{
    layer.update({x:8080,z:8020},0);
    layer['jobs'].run(1e5,1e4,()=>0);
    layer.group.updateMatrixWorld();
    const ray=(x:number,z:number)=>new T.Raycaster(new T.Vector3(x,4,z),new T.Vector3(0,-1,0)).intersectObject(layer.group,true);
    for(const x of [8079.8,8080.2]){
      expect(ray(x,8015.3)).toHaveLength(1);
      expect(ray(x,8019.2)).toHaveLength(0);
    }
    expect(ray(8076,8015.3)).toHaveLength(0);
  }finally{layer.dispose();material.dispose();}
  expect(layer.group.children).toHaveLength(0);
},30000);

test('9 Katëshet shared cell loses overlapping surfaces while keeping explicit paths and raised sidewalks',()=>{
  const bends=roadBendCaps(WORLD.roads),cell=splitRoadCells(WORLD.roads,240,bends).get('1:-1')!;
  const before=[...pavingDonors(cell,bends)].filter(row=>!!row);
  const after=[...pavingCell(cell,bends)].filter(row=>!!row);
  expect(area(before.map(r=>r.polygon))-area(after.map(r=>r.polygon))).toBeGreaterThan(1);
  expect(after.some(item=>item.r.walk)).toBe(true);
  expect(after.some(item=>item.raised)).toBe(true);
  const grounds=new PavingMasks(),seen=new PavingMasks();
  for(const b of WORLD.buildings)grounds.addBuilding(b);
  let covered=0,duplicate=0;
  for(const {polygon,r} of after){
    if(!r.walk)covered+=Math.abs(area([polygon])-area(grounds.cut(polygon)));
    duplicate+=Math.abs(area([polygon])-area(seen.cut(polygon)));
    seen.add(polygon);
  }
  expect(covered).toBeLessThan(.001);
  expect(duplicate).toBeLessThan(.001);
},60000);
