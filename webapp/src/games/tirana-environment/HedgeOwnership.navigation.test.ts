// @vitest-environment node
import {expect,it,vi} from 'vitest';
import type {DataTexture} from 'three';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {CityCompletionLayer} from '../tirana-city-completion/CityCompletionLayer';
import {MappedPerimeterWalls} from './MappedPerimeterWalls';
import {YARD_HEDGES} from './mappedYardEnclosures.mjs';
import {hedgeFinish,hedgeUnit} from './perimeterFinishes';
import {WORLD} from '../tiranastreets-november/shared/world.mjs';
import {WORLD as RACING} from '../kartroyale/racingWorld.mjs';

const sourceIds=new Set(YARD_HEDGES.map(row=>'way/'+row[0]));
const samples=CITY_COMPLETION.shrubs.filter(p=>sourceIds.has(p.sourceId));

it('hands each aligned OSM sample to a visible panel only, with fallback across clipped spans and streamed cells',()=>{
  for(const world of [WORLD,RACING]){
    const layer=new MappedPerimeterWalls(world);
    try{
      const covered=new Set(),ways=new Set();
      for(const row of YARD_HEDGES){
        const viewer={x:row[2],z:row[3]};
        for(let i=0;i<6;i++)layer.update(viewer,true);
        for(const sample of samples)if(layer.ownsShrub(sample)){
          covered.add(sample);
          ways.add(sample.sourceId);
          expect(layer.ownsShrub({...sample,sourceId:'way/elsewhere'})).toBe(false);
        }
      }
      expect(ways.size).toBe(6);
      expect(covered.size).toBe(182);
      expect(samples.length-covered.size).toBe(132);
      layer.update({x:8000,z:8000},true);
      expect(samples.some(p=>layer.ownsShrub(p))).toBe(false);
    }finally{layer.dispose();}
  }
},30000);

it('changes shrub ownership between fixture ticks and preserves the low power budget',()=>{
  const ctx=new Proxy({},{get:()=>()=>{}});
  vi.stubGlobal('document',{createElement:()=>({getContext:()=>ctx})});
  const walls=new MappedPerimeterWalls({roads:[],buildings:[],water:[]});
  const viewer=samples.find(s=>s.sourceId==='way/1184325623');
  const row=samples.filter(s=>s.sourceId===viewer.sourceId);
  const more=Array.from({length:50},(_,i)=>({...viewer,x:viewer.x+70+i/10,sourceId:'way/other'}));
  const layer=new CityCompletionLayer({},{
    shrubs:row.concat(more),trees:[],fixtures:[],parking:[],arrows:[],greenAreas:[],source:{}
  },undefined,undefined,walls);
  const mesh=layer['batches'].get('shrub')!.meshes[0];
  try{
    layer.update(0,viewer,true);
    expect(mesh.count).toBe(40);
    expect(mesh.instanceMatrix.array[12]).toBeCloseTo(viewer.x,3);
    for(let i=0;i<6;i++)walls.update(viewer,true);
    layer.update(.01,viewer,true);
    expect(mesh.count).toBe(40);
    expect(mesh.instanceMatrix.array[12]).toBeCloseTo(more[0].x,3);
    const release=vi.fn();
    walls['hedgeFinish']!.material.map!.addEventListener('dispose',release);
    walls.retire();
    layer.update(.02,viewer,true);
    expect(mesh.instanceMatrix.array[12]).toBeCloseTo(viewer.x,3);
    expect(release).toHaveBeenCalledOnce();
  }finally{layer.dispose();walls.dispose();vi.unstubAllGlobals();}
});

it('keeps leaf grain repeatable and mipmapped at both detail levels, without extra triangles',()=>{
  const a=hedgeFinish(),b=hedgeFinish();
  try{
    const pixels=(a.map as DataTexture).image.data as Uint8Array;
    expect(pixels.byteLength).toBe(256*1024);
    const copy=(b.map as DataTexture).image.data as Uint8Array;
    expect(pixels.every((v,i)=>v===copy[i])).toBe(true);
    expect(a.map!.generateMipmaps).toBe(true);
    for(const detail of [false,true]){
      const mesh=hedgeUnit(detail);
      const {position,uv}=mesh.attributes;
      expect(uv.count).toBe(position.count);
      expect(uv.array.every(Number.isFinite)).toBe(true);
      expect(mesh.index!.count/3).toBe(detail?250:88);
      mesh.dispose();
    }
  }finally{for(const m of [a,b]){m.map!.dispose();m.dispose();}}
});
