import {TRANSIT_SITES} from '../tirana-street-life/transitSites';
import {PARK_FITTINGS} from './parkFittings.mjs';

// Keep the grass renderer off the new safety surfaces and seating pads.
// A point's cell contains every nearby apron, including across seams.
const cells=new Map<number,Array<[number,number,number]>>();
const cell=(x:number,z:number)=>Math.floor(x/16)*65536+Math.floor(z/16);
function reserve(x:number,z:number,r:number){
  for(const u of [x-5,x+5])for(const v of [z-5,z+5]){
    const key=cell(u,v);
    if(!cells.has(key))cells.set(key,[]);
    const items=cells.get(key)!;
    if(!items.some(a=>a[0]===x&&a[1]===z))items.push([x,z,r]);
  }
}
for(const [,x,z,,r] of PARK_FITTINGS)reserve(x,z,r);
// Reuse the footprints reserved by NorthernTransitLayer. Clumps rotate
// around their centres so the grass sampler applies its own margin too.
for(const [,x,z,,kind] of TRANSIT_SITES){
  if(kind==='rack')reserve(x,z,1.34);
  if(kind==='shelter')reserve(x,z,1.96);
}
export function overParkApron(x:number,z:number,margin:number){
  const items=cells.get(cell(x,z));
  return !!items?.some(([u,v,r])=>(x-u)**2+(z-v)**2<(r+margin)**2);
}
