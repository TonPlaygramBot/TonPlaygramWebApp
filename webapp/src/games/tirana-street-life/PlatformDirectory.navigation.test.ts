// @vitest-environment node
import {it,expect,vi} from 'vitest';
import {STREET_LIFE} from './registry.mjs';
import {CENTRAL_LINES} from './transitBoards.mjs';
import {TRANSIT_SITES} from './transitSites';
import {DIAGRAM_LINES,DIAGRAM_PLATFORM_SETS} from './transitDiagramData';
import {platformDirectory} from './platformDirectory';
import {drawPlatformBoard} from './transitDiagram';
import {buildStreetModel} from './streetModels.mjs';
import {signSlots} from './NineShopFinish';
import {atlasResults,placeIndex} from '../tirana-city-source/streetAtlas.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';

const data=platformDirectory();
it('retains the marker of every in-bounds bus fixture, excluding bicycle stands',()=>{
 expect(platformDirectory()).toBe(data);
 expect(data.refs).toHaveLength(28);
 expect(data.byId.size).toBe(data.stops.length);
 expect(data.byNode.size).toBe(data.stops.length);
 for(const [node,x,z,,kind,name,info] of TRANSIT_SITES){
  const stop=data.byNode.get(node);
  if(kind==='rack'||!pointInUrbanBounds({x,z})){expect(stop).toBeUndefined();continue;}
  expect(stop).toMatchObject({x,z,name,shelter:kind==='shelter'});
  expect(stop!.lines.map(l=>l.ref).sort()).toEqual(String(info).split(' ').filter(Boolean).sort());
 }
 for(const s of STREET_LIFE.stops){
  expect(data.byNode.get(Number(s.id.slice(5)))).toMatchObject({x:s.x,z:s.z,name:s.name});
 }
});

it('keeps opposite Piramida directions distinct when searching and when printing the boards',()=>{
 const rows=placeIndex(data.stops);
 const near=data.byNode.get(3983794253)!;
 const found=atlasResults(null,rows,'autobus piramida L2',near);
 expect(found.map(p=>p.id)).toEqual(['bus:3983794253','bus:3983790103']);
 expect(atlasResults(null,rows,'L1',near)).toHaveLength(0);
 for(const [node,to,other] of [[3983794253,'TEG','Barrikadat'],[3983790103,'Barrikadat','TEG']] as const){
  const stop=data.byNode.get(node)!;
  const text=vi.fn();
  const ctx=new Proxy({fillText:text},{get:(obj,key)=>Reflect.get(obj,key)??(()=>{})});
  drawPlatformBoard(ctx as unknown as CanvasRenderingContext2D,stop,1.5);
  const words=text.mock.calls.map(c=>c[0]);
  expect(words).toContain(to);
  expect(words).not.toContain(other);
  expect(words).toContain('L2');
  expect(text.mock.calls.every(c=>c[3]>0)).toBe(true);
 }
 expect(data.byNode.get(5291859724)?.lines).toEqual([{ref:'L11',onward:[]}]);
 expect(data.byNode.get(4985229321)?.lines).toEqual([]);
});

it('offers forward links only on ordered services, never across unrelated relations',()=>{
 const unordered=new Set(DIAGRAM_PLATFORM_SETS.map(r=>r[0]));
 for(const p of data.stops)for(const l of p.lines){
  if(!l.to||!l.relation||unordered.has(l.relation)){
   expect(l.onward).toHaveLength(0);continue;
  }
  const ids=DIAGRAM_LINES.find(([id])=>id===l.relation)![2];
  const from=ids.lastIndexOf(p.node);
  expect(from).toBeGreaterThanOrEqual(0);
  expect(l.onward).toEqual([...new Set(ids.slice(from+1).filter(n=>data.byNode.has(n)))]);
 }
});

it('uses one large label cell per direction board and fits each support within the canopy',()=>{
 const boards=[];
 for(const s of STREET_LIFE.stops){
  const model=buildStreetModel(s,'stop');
  const refs=CENTRAL_LINES[Number(s.id.slice(5))];
  const label=model.signs.find(p=>p.platform);
  if(refs){
   expect(label!.text).toBe(refs);
   expect(data.byNode.get(label!.platform!)?.name).toBe(s.name);
   boards.push(label!);
  }else expect(label).toBeUndefined();
  const slab=model.parts.find(p=>p.s[0]===3.68);
  expect(!!slab).toBe(s.shelter);
  if(slab){
   expect(slab.p[1]+slab.s[1]/2+.12).toBeCloseTo(.239,4);
   expect(slab.s[2]).toBeLessThan(1.7);
  }
 }
 expect(boards).toHaveLength(40);
 expect(signSlots(boards,16).cells.every(c=>c.span===2)).toBe(true);
});
