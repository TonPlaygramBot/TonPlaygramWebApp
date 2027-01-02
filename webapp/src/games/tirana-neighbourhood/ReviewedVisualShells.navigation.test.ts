import { describe, expect, it, vi } from 'vitest';
import { Texture, TextureLoader, Vector3 } from 'three';
import { NEIGHBOURHOOD } from './data.mjs';
import { WORLD } from '../tiranastreets/shared/world.mjs';
import { HERO_IDS } from './assets.mjs';
import { COMPLETED_BUILDING_IDS } from '../tirana-city-completion/buildingRegistry.mjs';
import { NEIGHBOURHOOD_REFERENCE_PROFILES } from '../tirana-city-source/neighbourhoodProfiles.mjs';
import { indexPartyWalls } from './partyWalls.mjs';
import { appendBuildingShell, type ShellBatch } from './buildingShell';
import { reviewedVisualShells } from './reviewedVisualShells';
import { ARTERIAL_FRONTAGES } from '../tirana-street-life/arterialFrontageData.mjs';
import { arterialFrontageModel } from '../tirana-street-life/arterialFrontageModel.mjs';
import { observedShops } from '../tirana-street-life/observedShops';
import { MappedNeighbourhood } from './MappedNeighbourhood';

const pairs=[['889954218','889954860'],['1183048126','1110752433']] as const;
const byId=(id:string)=>NEIGHBOURHOOD.buildings.find(b=>b.id===id)!;
const eligible=()=>NEIGHBOURHOOD.buildings.filter(b=>!HERO_IDS.has(b.id)&&
 !COMPLETED_BUILDING_IDS.has(b.id)&&!NEIGHBOURHOOD_REFERENCE_PROFILES[b.id]);

// Actual indexed Career district shell path, with the same exterior paint
// and window attribute inputs. Side groups use exact planar XZ edges.
function walls(source:ReturnType<typeof byId>,neighbours:ReturnType<typeof indexPartyWalls>){
 const positions:number[]=[],colours:number[]=[],facades:number[]=[],windows:number[]=[];
 const batch:ShellBatch={indices:[],normals:[],uv:[],careerDetail:true};
 appendBuildingShell(source,positions,colours,facades,windows,neighbours,batch,undefined,true);
 let area=0,triangles=0;
 const edges=new Map<string,{low:number;high:number}>();
 const v=(j:number)=>new Vector3(positions[j*3],positions[j*3+1],positions[j*3+2]);
 for(let i=0;i<batch.indices.length;i+=3){
  const a=v(batch.indices[i]),b=v(batch.indices[i+1]),c=v(batch.indices[i+2]);
  const n=b.clone().sub(a).cross(c.clone().sub(a));
  if(Math.abs(n.y)>1e-6||n.length()<1e-8)continue;
  const endpoints=[...new Set([a,b,c].map(v=>`${v.x}:${v.z}`))].sort();
  expect(endpoints.length).toBe(2);
  const key=endpoints.join('|'),lo=Math.min(a.y,b.y,c.y),hi=Math.max(a.y,b.y,c.y);
  const old=edges.get(key);
  edges.set(key,{low:Math.min(old?.low??lo,lo),high:Math.max(old?.high??hi,hi)});
  area+=n.length()/2;triangles++;
 }
 return {edges,area,triangles,allTriangles:batch.indices.length/3,positions,colours,facades,windows,batch};
}

describe('reviewed duplicate native façades',()=>{
 it.each(pairs)('proves exact coplanar lower walls for %s and %s', (lowerId,upperId)=>{
  const lower=byId(lowerId),upper=byId(upperId),party=indexPartyWalls([lower,upper]);
  // Same-side duplicates are not the shared wall between adjacent buildings.
  for(const p of lower.p)expect(party.get(p)).toBeUndefined();
  const low=walls(lower,party),high=walls(upper,party);
  expect(low.area).toBeGreaterThan(100);
  console.info('native coplanar shell receipt',lowerId,upperId,{lowerWallAreaM2:low.area,lowerWallTriangles:low.triangles,lowerAllTriangles:low.allTriangles,upperWallTriangles:high.triangles,upperAllTriangles:high.allTriangles});
  expect(low.edges.size).toBe(lower.p.length);
  for(const [edge,extent] of low.edges){
   const tall=high.edges.get(edge);
   expect(tall).toBeDefined();
   expect(tall!.low).toBeCloseTo(extent.low);
   expect(tall!.high).toBeGreaterThan(extent.high);
  }
 });

 it('removes only the two redundant visual shells from the real eligible mapped set',()=>{
  const source=eligible(),result=reviewedVisualShells(source);
  const before=new Set(source.map(b=>b.id)),after=new Set(result.map(b=>b.id));
  expect([...before].filter(id=>!after.has(id)).sort()).toEqual(['1183048126','889954218']);
  expect(result.length).toBe(source.length-2);
  for(const [lower,upper] of pairs){
   expect(NEIGHBOURHOOD.buildings.find(b=>b.id===lower)).toBe(byId(lower));
   expect(WORLD.buildings.some(b=>b.id===lower)).toBe(true);
   expect(result.find(b=>b.id===upper)).toBe(byId(upper));
   expect(reviewedVisualShells([byId(lower)])).toEqual([byId(lower)]);
  }
 });

 it('the actual Career neighbourhood constructor does not register the redundant shell IDs',()=>{
  // No texture network access or WebGL here: inspect the real streamed
  // district ownership after construction, not a detached helper fixture.
  const load=vi.spyOn(TextureLoader.prototype,'load').mockImplementation(()=>new Texture());
  const layer=new MappedNeighbourhood(true,true,true,true,undefined,true);
  try{
   const {buildingCells}=layer as unknown as {buildingCells:{
    districts:{buildings:{building:{id:string}}[]}[]
   }};
   const ids=new Set(buildingCells.districts.flatMap(d=>d.buildings.map(b=>b.building.id)));
   for(const [lower,upper] of pairs){
    expect(ids.has(lower),`redundant shell ${lower} registered by Career constructor`).toBe(false);
    expect(ids.has(upper)).toBe(true);
   }
  }finally{layer.dispose();load.mockRestore();}
 });

 it('retains named Garden shop receipts and their generated frontage positions',()=>{
  const lower=byId('889954218'),upper=byId('889954860');
  const sites=ARTERIAL_FRONTAGES.filter(s=>s.buildingId===lower.id);
  const named=sites.filter(s=>s.name==="Past'el"||s.name==='Conad');
  expect(named.map(s=>s.name).sort()).toEqual(['Conad',"Past'el"]);
  const edgeDistance=(site:{x:number;z:number},ring:number[][])=>Math.min(...ring.map(([x,z],i)=>{
   const [a,b]=ring[(i+1)%ring.length],dx=a-x,dz=b-z;
   const t=Math.max(0,Math.min(1,((site.x-x)*dx+(site.z-z)*dz)/(dx*dx+dz*dz)));
   return Math.hypot(site.x-(x+t*dx),site.z-(z+t*dz));
  }));
  for(const site of named){
   const model=arterialFrontageModel(site);
   expect(model.x).toBe(site.x);expect(model.z).toBe(site.z);expect(model.yaw).toBe(site.yaw);
   expect(edgeDistance(site,lower.p)).toBeCloseTo(edgeDistance(site,upper.p),12);
   expect(observedShops.some(s=>s.id===site.id&&s.host===lower.id)).toBe(true);
  }
  expect(reviewedVisualShells([lower,upper])).toEqual([upper]);
  expect(ARTERIAL_FRONTAGES.filter(s=>s.buildingId===lower.id)).toEqual(sites);
 });

 it('fails closed if source geometry, height, part or elevation evidence changes',()=>{
  const [lowerId,upperId]=pairs[0],lower=byId(lowerId),upper=byId(upperId);
  const mutated=[
   {...upper,p:upper.p.map((p:number[],i:number)=>i===0?[p[0]+.01,p[1]]:p)},
   {...upper,h:upper.h+1},
   {...upper,minHeight:3},
   {...upper,part:false},
   {...upper,tags:{...upper.tags,'building:levels':'5'}},
   {...upper,tags:{...upper.tags,'roof:shape':'gabled'}}
  ];
  for(const changed of mutated)expect(reviewedVisualShells([lower,changed])).toEqual([lower,changed]);
 });
});
