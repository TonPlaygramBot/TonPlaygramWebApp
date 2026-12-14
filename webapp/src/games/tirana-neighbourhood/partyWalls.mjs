import {resolveConstruction} from './constructionStatus.mjs';
import {MATCHED_WALLS} from './matchedWalls.mjs';
import {buildingGround} from '../tirana-east/terrainCore.mjs';

const candidates=new Set();
for(let i=0;i<MATCHED_WALLS.length;i+=2)candidates.add(String(MATCHED_WALLS[i]));
const same=(p,q)=>p[0]===q[0]&&p[1]===q[1];
const winding=ring=>Math.sign(ring.reduce((s,[x,z],i)=>{
 const q=ring[(i+1)%ring.length];
 return s+x*q[1]-z*q[0];
},0));

/** Index the two directions of each shared OSM node pair once per world.
 * Keys are existing edge-start objects. This works across district eviction
 * and never requires a neighbouring mesh or evaluation of terrain on startup. */
export function indexPartyWalls(buildings){
 const index=new WeakMap(),byId=new Map();
 for(const b of buildings)if(candidates.has(b.id)&&b.neighbourhood&&!b.eastern&&
   !b.sourceBuildingId&&!b.special&&!b.part&&!b.minHeight&&!b.holes?.length){
   const t=resolveConstruction(b).tags;
   if(t&&!t.construction&&t.building!=='construction'&&!t['building:part']&&
      (!t['roof:shape']||t['roof:shape']==='flat'))byId.set(b.id,b);
 }
 if(!byId.size)return index;
 for(let i=0;i<MATCHED_WALLS.length;i+=4){
  const b=byId.get(String(MATCHED_WALLS[i])),c=byId.get(String(MATCHED_WALLS[i+2]));
  if(!b||!c)continue;
  const j=MATCHED_WALLS[i+1],k=MATCHED_WALLS[i+3];
  const p=b.p[j],q=b.p[(j+1)%b.p.length],r=c.p[k],s=c.p[(k+1)%c.p.length];
  if(!p||!r)continue;
  // Winding can differ between ways. Same-side duplicates are never neighbours.
  if(winding(b.p)===winding(c.p)?same(p,s)&&same(q,r):same(p,r)&&same(q,s)){
   index.set(p,c);index.set(r,b);
  }
 }
 return index;
}

/** Return the adjacent roof's elevation in the current wall's local frame.
 * Refuse an elevated neighbour with an open space under its wall. */
export function coveredTo(other,base){
 if(!other)return -Infinity;
 const bottom=buildingGround(other)-base;
 return bottom>.1?-Infinity:bottom+other.h;
}

export function firstExposedRow(rows,covered){
 let first=0;
 while(first<rows.length&&rows[first].y-rows[first].height/2<=covered+.02)first++;
 return first;
}
