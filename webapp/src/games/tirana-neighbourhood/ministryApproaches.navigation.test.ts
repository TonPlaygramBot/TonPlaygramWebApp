// @vitest-environment node
import {expect, it} from 'vitest';
import {WORLD} from '../tiranastreets/shared/centralWorld.mjs';
import {alignPavement, pavementFinish, pavementFrame} from '../tirana-environment/pavementFinish.mjs';
import {streetSurfaceStyle, reviewedSurface} from './streetCorridorMaterial.mjs';
import {abdiPavingAxis, ministryCarriageway, ministryPaving} from './ministryApproaches';

const roads = WORLD.roads.map(reviewedSurface);
const paving = (r:typeof roads[number], right?:boolean) => {
  const frame = pavementFrame(r);
  const raised = !!frame && frame.profile===1 && (right ? frame.right : frame.left);
  const style = pavementFinish(r,streetSurfaceStyle(r,true),right);
  return ministryPaving(r,style,raised);
};

it('follows only the reviewed eastern arc and Abdi Toptani as far as the bend', () => {
  const selected = roads.filter(ministryCarriageway);
  expect(selected).toHaveLength(24);
  expect(selected[0].a).toEqual([10.42,82.63]);
  expect(selected[11].b).toEqual([50.51,38.09]);
  expect(selected[23].b).toEqual([326.56,-1.58]);
  for(let i=1;i<selected.length;i++)expect(selected[i].a).toEqual(selected[i-1].b);
  for(const r of selected.slice(0,12)){
    expect(paving(r,false)).toBe(23);
    expect(paving(r,true)).toBe(23);
  }
  for(const r of selected.slice(12)){
    expect(paving(r,false)).toBe(25);
    expect(paving(r,true)).toBe(r.a[0]<258.1 ? 25 : 0);
  }
  expect(ministryCarriageway({...selected[0],reviewedSurface:false})).toBe(false);
  expect(ministryCarriageway({...selected[0],w:8})).toBe(false);
  expect(ministryPaving(selected[0],0,false)).toBe(0);
});

it('retains the asphalt paths beside the entrance and at the north end of Sermedin Said Toptani', () => {
  const path = roads.filter(r=>r.name==='Rruga Sermedin Said Toptani');
  expect(path.map(r=>paving(r))).toEqual([24,24,24,24,24,24,24,24,26]);
  const entrance = roads.find(r=>r.a[0]===18.9 && r.b[0]===41.25)!;
  expect(paving(entrance)).toBe(26);
  expect(ministryPaving(path[0],22,false)).toBe(22);
  // The special IDs are taken by roads in a separate material. They must
  // remain free on ordinary pedestrian surfaces.
  for(const r of roads){
    for(const side of [true,false]){
      const style=pavementFinish(r,streetSurfaceStyle(r,true),side);
      if(style>=23 && style<=25)throw Error('Ambiguous pavement code on '+r.name);
    }
  }
});

it('keeps paver and kerb joints continuous at all eleven Abdi Toptani seams',()=>{
  const segments=roads.filter(r=>r.name==='Rruga Abdi Toptani' && ministryCarriageway(r));
  expect(segments).toHaveLength(12);
  const at=(r:typeof segments[number],x:number,z:number)=>{
    const frame=abdiPavingAxis(r,pavementFrame(r)!);
    let station=NaN;
    alignPavement(frame,{x:0,z:0,bias:-1},{count:1,getX:()=>x,getZ:()=>z},
      {setXY:(_,u)=>{station=u;}},new Uint8Array(2),1);
    return station;
  };
  for(let i=1;i<segments.length;i++){
    const road=segments[i],prev=segments[i-1],[x,z]=road.a;
    expect(prev.b).toEqual(road.a);
    for(const offset of [-3.12,0,3.12]){
      expect(at(prev,x,z+offset)).toBeCloseTo(at(road,x,z+offset),6);
      expect(at(road,road.b[0],road.b[1]+offset)).toBeGreaterThan(at(road,x,z+offset));
    }
  }
  const other=roads.find(r=>r.name!=='Rruga Abdi Toptani' && ministryCarriageway(r))!;
  const axis=pavementFrame(other)!;
  expect(abdiPavingAxis(other,axis)).toBe(axis);
});
