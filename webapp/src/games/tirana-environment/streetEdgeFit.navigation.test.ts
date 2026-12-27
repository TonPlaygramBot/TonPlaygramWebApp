import {expect,it} from 'vitest';
import {PavingMasks,PavingPartition} from './pavingPartition';
import {carriagewayEdgeCuts,footingsForCell} from './streetEdgeFit';
import {appendStreetStrip,compactStreetIndices} from '../tirana-neighbourhood/streetSampling';
import {roadRing,signedArea,cutJunctionStrip,type Polygon} from './roadSurfaceCore.mjs';
import {polygonHas} from './surfaceCore.mjs';
import type {WallPanel} from './perimeterWallCore.mjs';

const rect=(x:number,z:number,X:number,Z:number)=>[[x,z],[X,z],[X,Z],[x,Z]];
const area=(polys:Polygon[])=>polys.reduce((s,[ring])=>s+Math.abs(signedArea(ring)),0);
const street={a:[0,0],b:[12,0],w:6};
const ring=roadRing(street,6,0)!;
const covers=(parts:Polygon[],x:number,z:number)=>parts.some(p=>polygonHas([x,z],p));
const panel=(x:number,X:number,style:WallPanel['style']='stone'):WallPanel=>({
  id:11,edgeIndex:1,a:[x,1],b:[X,1],x:(x+X)/2,z:1,len:X-x,depth:.2,height:1.6,style,surveyedHeight:false
});

it('trims the indexed asphalt at the ground footprint and preserves the junction, lane coordinates and adjacent indices',()=>{
  const ground=new PavingMasks();
  ground.addBuilding({p:rect(6,2.3,10,5)});
  const cuts=carriagewayEdgeCuts(street,ring,ground)!;
  expect(cuts).toHaveLength(1);
  const batch={positions:[-5,0,0,-5,0,1,-4,0,0],styles:[1,1,1,1,1,1],indices:[0,1,2]};
  const projection={x:0,z:1/3,bias:0};
  appendStreetStrip(batch,ring,street.w,.09,12,projection);
  cutJunctionStrip(batch,3,[rect(-1,-4,1,4),...cuts],.09,12,projection);
  compactStreetIndices(batch,3);
  expect(batch.indices.slice(0,3)).toEqual([0,1,2]);
  const pieces:Polygon[]=[];
  for(let i=3;i<batch.indices.length;i+=3){
    pieces.push([batch.indices.slice(i,i+3).map(j=>{
      const [x,y,z]=batch.positions.slice(j*3,j*3+3);
      expect(y).toBe(.09);
      expect(batch.styles.slice(j*2,j*2+2)).toEqual([12,Math.round(127+127*z/3)]);
      return [x,z];
    })]);
  }
  expect(area(pieces)).toBeCloseTo(66-4*.7,6);
  expect(covers(pieces,8,2.8)).toBe(false);
  expect(covers(pieces,8,0)).toBe(true);
  expect(covers(pieces,.5,0)).toBe(false);
});

it('skips upper parts, covers, bridges and whole footprints entering the central lane',()=>{
  const ground=new PavingMasks();
  ground.addBuilding({p:rect(2,2.4,4,6),minY:1});
  ground.addBuilding({p:rect(4,2.6,9,6),minHeight:2});
  ground.addBuilding({p:rect(2,0,10,4)});
  expect(carriagewayEdgeCuts(street,ring,ground)).toBeUndefined();
  ground.addBuilding({p:rect(1,-5,7,-2.1)});
  for(const tags of [{bridge:true},{tunnel:true},{walk:true},{cycle:true},{layer:1},{tags:{covered:'yes'}}]){
    expect(carriagewayEdgeCuts({...street,...tags},ring,ground)).toBeUndefined();
  }
  expect(carriagewayEdgeCuts(street,ring,ground)).toHaveLength(1);
});

it('retains courtyard holes when triangulating concave building masks',()=>{
  const ground=new PavingMasks();
  ground.addBuilding({p:rect(1,2,10,6),holes:[rect(2,2.1,8,4.2)]});
  const parts=carriagewayEdgeCuts(street,ring,ground)!.map(r=>[r]);
  expect(covers(parts,1.2,2.5)).toBe(true);
  expect(covers(parts,5,2.5)).toBe(false);
});

it('follows the two real wall spans across a 240 m seam without covering a gate or an explicit path',()=>{
  const grid=new Map([['3:0',[panel(238,241),panel(243,245)]]]);
  for(const [x,X] of [[236,240],[240,246]]){
    const shape=[rect(x,0,X,2)],masks=footingsForCell(grid,[x,0,X,2]);
    const paving=new PavingPartition(new PavingMasks(),masks);
    const first=paving.claim(shape,false);
    expect(area(first)).toBeCloseTo((X-x)*2-(x===236?.4:.6),6);
    if(x===240)expect(covers(first,242,1)).toBe(true);
    expect(paving.claim(shape,false)).toEqual([]);
    expect(new PavingPartition(new PavingMasks(),masks).claim(shape,true)).toEqual([shape]);
  }
  expect(footingsForCell(new Map(),[236,0,246,2])).toBeUndefined();
});

it('leaves paving under the open rails and clips the common post cores only',()=>{
  const grid=new Map([['3:0',[panel(238,241,'metal-rail')]]]);
  const pads=footingsForCell(grid,[236,0,246,2])!;
  const free=pads.cut([rect(236,0,246,2)]);
  expect(covers(free,239.5,1)).toBe(false);
  expect(covers(free,238.6,1)).toBe(true);
  expect(covers(free,239.5,.92)).toBe(true);
  expect(area(free)).toBeCloseTo(20-3*.11*.2*.73,6);
});

it('cuts both neighbouring counterclockwise terraces without treating them as a clockwise road bend',()=>{
  const ground=new PavingMasks();
  ground.addBuilding({p:rect(2,2.4,5,5)});
  ground.addBuilding({p:rect(5,2.4,8,5)});
  const batch={positions:[] as number[],indices:[] as number[],styles:[] as number[]};
  appendStreetStrip(batch,ring,street.w,.09,5);
  cutJunctionStrip(batch,0,carriagewayEdgeCuts(street,ring,ground)!, .09,5);
  compactStreetIndices(batch,0);
  const pieces:Polygon[]=[];
  for(let i=0;i<batch.indices.length;i+=3){
    pieces.push([batch.indices.slice(i,i+3).map(j=>[batch.positions[3*j],batch.positions[3*j+2]])]);
  }
  expect(area(pieces)).toBeCloseTo(72-6*.6,6);
  expect(covers(pieces,3,2.7)).toBe(false);
  expect(covers(pieces,7,2.7)).toBe(false);
  expect(covers(pieces,9,2.7)).toBe(true);
});
