// @vitest-environment jsdom
import {expect,it,vi} from 'vitest';
import {makeTrack,TRACKS} from '../kartroyale/simulation.mjs';
import {ribbonExclusion} from '../tirana-street-detail/roadDetailCore.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {WORLD as STREET} from '../tiranastreets-november/shared/world.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {NEIGHBOURHOOD as n} from '../tirana-neighbourhood/data.mjs';
import {StreetLifeLayer} from './StreetLifeLayer';
import {kingsTrim,todiVenues,todiGrandConnectors,TODI_KINGS_ID,type Venue} from './todiVenues.mjs';

const guards={clear:clearStreetPoint,avoid:()=>false};
const sites=todiVenues(n,n.storefronts,guards);
const kings=n.storefronts.find(s=>s.id===TODI_KINGS_ID);
it('uses mapped Grand, wash and restaurant locations across both city snapshots',()=>{
 expect(sites.map(m=>m.signs[0].text)).toEqual(['SHARD BAR KAFE','LAVAZH','VILA 52','IS OK']);
 for(const world of [WORLD,STREET]){
  const models=todiVenues({...n,buildings:world.buildings,roads:world.roads},n.storefronts,guards);
  expect(models).toEqual(sites);
 }
 const [shard,wash,vila,local]=sites;
 expect(shard.x).toBeCloseTo(1520.095);
 expect(wash.z).toBeLessThan(kings.z);
 expect(wash.parts.every(p=>p.p[2]+p.s[2]/2<=.166)).toBe(true);
 const restaurant=n.places.find(p=>p.id===vila.id);
 expect([vila.x,vila.z]).toEqual(restaurant.point);
 expect(restaurant.name).toBe('Vila 52');
 expect(local.id).toBe('todi-local/is-ok');
 expect(kingsTrim({...kings,name:'Other'})??null).toBeNull();
 expect(kingsTrim(kings)?.signs.map(s=>s.text)).toEqual(['BAR KINGS']);
 for(const site of sites){
  expect(site.parts.length).toBeLessThan(250);
  expect(site.parts.every(p=>p.p.every(Number.isFinite)&&p.s.every(v=>Number.isFinite(v)&&v>0))).toBe(true);
  // The canopy used to hide the lower third of the Shard lettering.
  const [face]=site.signs;
  const fascia=site.parts.filter(p=>p.shape==='box'&&
    Math.abs(p.p[0]-face.p[0])<(face.s[0]+p.s[0])/2&&Math.abs(p.p[1]-face.p[1])<(face.s[1]+p.s[1])/2);
  expect(face.p[2]).toBeGreaterThan(Math.max(...fascia.map(p=>p.p[2]+p.s[2]/2)));
 }
});
it('skips a displaced, duplicated or obstructed venue without disturbing the others',()=>{
 const [shard,wash,vila]=sites;
 const changed=n.places.map(p=>p.id===shard.id?{...p,name:'Other'}:p);
 expect(todiVenues({...n,places:changed},n.storefronts,guards)).toEqual(sites.slice(1));
 expect(todiVenues(n,[...n.storefronts,wash],guards)).toEqual(sites.filter(s=>s!==wash));
 expect(todiVenues(n,n.storefronts,{...guards,clear:()=>false})).toEqual(sites.filter(s=>s!==vila));
 expect(todiVenues(n,n.storefronts,{...guards,blocked:()=>true})).toEqual([]);
 const road={a:[vila.x-10,vila.z],b:[vila.x+10,vila.z],w:1,walk:true};
 expect(todiVenues({...n,roads:[...n.roads,road]},n.storefronts,guards)).toEqual(sites.filter(s=>s!==vila));
});
it('checks the full corners against all active circuits',()=>{
 for(const spec of TRACKS){
  const track=makeTrack(spec.id);
  if(!track)throw Error(spec.id);
  const blocked=ribbonExclusion(track);
  const accepted=todiVenues(n,n.storefronts,{...guards,blocked});
  const clear=sites.filter(site=>!blocked(site.x,site.z,Math.hypot(site.width/2,site.depth)+.12));
  expect(accepted.map(s=>s.id)).toEqual(clear.map(s=>s.id));
  for(const site of accepted){
   const sn=Math.sin(site.yaw),cs=Math.cos(site.yaw);
   for(const x of [-site.width/2,site.width/2]){
    for(const z of [site.key==='vila'?-site.depth:0,site.depth]){
     expect(blocked(site.x+x*cs+z*sn,site.z-x*sn+z*cs,0)).toBe(false);
    }
   }
  }
 }
},20000);
it('gives each venue one sign in the shared renderer, including the existing Kings café kit',()=>{
 const ctx=vi.spyOn(HTMLCanvasElement.prototype,'getContext').mockImplementation(
  (()=>new Proxy({}, {get:(o,key)=>key==='measureText'?()=>({width:80}):Reflect.has(o,key)?Reflect.get(o,key):()=>{}})) as unknown as typeof HTMLCanvasElement.prototype.getContext);
 const full=new StreetLifeLayer(),labels=new StreetLifeLayer({storefronts:n.storefronts,stops:[],fuel:[],advertising:[]},{},true);
 try{
  const find=(layer:StreetLifeLayer,p:{x:number;z:number})=>
    (layer as unknown as {near:(viewer:{x:number;z:number},radius:number,limit:number)=>Venue[]}).near(p,10,48);
  for(const site of [...sites,kings]){
   const matches=[...find(full,site),...find(labels,site)].filter(m=>m.id===site.id);
   expect(matches.map(m=>m.id)).toEqual([site.id]);
   expect(matches[0].signs).toHaveLength(1);
   expect(matches[0].parts.length).toBeGreaterThan(15);
   for(const layer of [full,labels])layer.update(0,site,true,true);
  }
 }finally{full.dispose();labels.dispose();ctx.mockRestore();}
});

it('adds only clearance-safe unlettered commercial connector pieces and keeps the original cafe furniture',()=>{
 const shard=sites.find(s=>s.key==='shard')!;
 const links=todiGrandConnectors(n,n.storefronts,shard,kings);
 expect(links.length).toBeGreaterThan(10);
 expect(links.reduce((sum,m)=>sum+m.width,0)).toBeGreaterThan(20);
 expect(links.every(m=>m.signs.length===0&&m.depth<=.10)).toBe(true);
 expect(links.flatMap(m=>m.parts).every(p=>p.p[2]+p.s[2]/2<=.1+1e-8)).toBe(true);
 expect(new Set(links.map(m=>m.id)).size).toBe(links.length);
 expect(todiGrandConnectors(n,n.storefronts,undefined,kings)).toEqual([]);
 expect(todiGrandConnectors(n,n.storefronts,shard,undefined)).toEqual([]);
 expect(todiGrandConnectors(n,n.storefronts,shard,kings,()=>true)).toEqual([]);
 const blockedRoad={a:[links[0].x-2,links[0].z],b:[links[0].x+2,links[0].z],w:4};
 expect(todiGrandConnectors({...n,roads:[...n.roads,blockedRoad]},n.storefronts,shard,kings)
   .some(m=>m.id===links[0].id)).toBe(false);
 // Both original tables and four seat parts (plus the existing planters).
 expect(shard.parts.filter(p=>p.shape==='cylinder'&&p.s[0]===.373)).toHaveLength(2);
 expect(shard.parts.filter(p=>p.shape==='box'&&p.s[0]===.446)).toHaveLength(4);
 expect(shard.parts.filter(p=>p.pitch===-.035&&p.s[0]===1.04)).toHaveLength(7);
 expect(shard.parts.every(p=>p.p[2]+p.s[2]/2<=shard.depth+.03)).toBe(true);
});

it('shows the new Shard canopy hem from standing street height without concealing the title or lamp',()=>{
 const shard=sites.find(s=>s.key==='shard')!;
 const parts=shard.parts;
 const fascia=parts.find(p=>p.color===0x122d2a&&p.s[1]===.644)!;
 const light=parts.find(p=>p.awningGlow&&p.s[0]===7.08)!;
 const panels=parts.filter(p=>p.p[2]===2.57&&p.s[0]===.522);
 expect(panels).toHaveLength(14);
 const hem=parts.find(p=>p.color===0xadb9a8&&p.s[0]===7.31)!;
 // Model clearance: the existing street-level roof clearance remains
 // above 2.29m. All parts stay behind the prior canopy's front edge.
 expect(hem.p[1]-hem.s[1]/2).toBeGreaterThan(2.29);
 expect(panels.every(p=>p.p[1]+p.s[1]/2>=fascia.p[1]-fascia.s[1]/2)).toBe(true);
 expect(panels.every(p=>p.p[2]+p.s[2]/2<light.p[2]-light.s[2]/2)).toBe(true);
 const hit=(from:number[],to:number[],box:{p:number[];s:number[]})=>{
  let low=0,high=1;
  for(let axis=0;axis<3;axis++){
   const delta=to[axis]-from[axis],min=box.p[axis]-box.s[axis]/2,max=box.p[axis]+box.s[axis]/2;
   if(Math.abs(delta)<1e-8){if(from[axis]<min||from[axis]>max)return false;continue;}
   let a=(min-from[axis])/delta,b=(max-from[axis])/delta;
   if(a>b)[a,b]=[b,a];
   low=Math.max(low,a);high=Math.min(high,b);if(low>high)return false;
  }
  return low<1-1e-6;
 };
 let checked=0;
 for(const x of [-2,0,2])for(const y of [1.4,1.6,1.8])for(const z of [4,6,9])for(const panel of panels){
  const to=[panel.p[0],panel.p[1],panel.p[2]+panel.s[2]/2];
  expect(hit([x,y,z],to,fascia)).toBe(false);
  expect(hit([x,y,z],to,light)).toBe(false);
  checked++;
 }
 expect(checked).toBe(378);
});
