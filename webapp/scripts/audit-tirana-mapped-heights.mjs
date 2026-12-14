// Development-only QA. Coordinates in the source export use WORLD.origin.
// No PBF reader, overlap checks or raw regional data enter the client bundle.
import {readFileSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import clipping from 'polygon-clipping';
import {WORLD as november} from '../src/games/tiranastreets-november/shared/world.mjs';
import {WORLD as streets} from '../src/games/tiranastreets/shared/world.mjs';
import {WORLD as racing} from '../src/games/kartroyale/racingWorld.mjs';
import {REVIEWED_BUILDING_HEIGHTS as reviewed} from '../src/games/tirana-city-source/reviewedBuildingHeights.mjs';

const rows=streets.buildings;
const current=new Map(rows.map(b=>[b.id,b]));
assert.equal(current.size,rows.length,'duplicate map building ID');
for(const world of [november,racing]){
 assert.deepEqual(world.origin,streets.origin);
 assert.equal(world.buildings.length,rows.length);
 for(const b of world.buildings){
  const entry=current.get(b.id);
  assert.equal(entry?.h,b.h,b.id);
  assert.deepEqual(entry.p,b.p,b.id);
 }
}

const review=Object.entries(reviewed).map(([id,evidence])=>{
 const b=current.get(id);
 assert.equal(b.originalHeight,evidence.previous,id);
 return {id,site:evidence.label,previous:b.originalHeight,height:b.h,levels:b.visualLevels,method:evidence.method};
});
const report={
 buildings:rows.length,
 lowBefore:rows.filter(b=>(reviewed[b.id]?.previous??b.h)<=3.2).length,
 lowAfter:rows.filter(b=>b.h<=3.2).length,
 unknownPlaceholders:rows.filter(b=>b.heightBasis==='Unknown height; one-storey visual placeholder').length,
 review
};

const positive=v=>{
 const text=String(v??'').trim();
 return /^\d+(?:\.\d+)?(?:\s*m)?$/.test(text)?parseFloat(text):0;
};
const area=p=>Math.abs(p.reduce((s,[x,z],i)=>s+x*p[(i+1)%p.length][1]-z*p[(i+1)%p.length][0],0))*.5;
const polygonArea=p=>area(p[0])-p.slice(1).reduce((sum,hole)=>sum+area(hole),0);
const bounds=p=>[Math.min(...p.map(q=>q[0])),Math.min(...p.map(q=>q[1])),Math.max(...p.map(q=>q[0])),Math.max(...p.map(q=>q[1]))];
if(process.argv[2]){
 const {timestamp,records}=JSON.parse(readFileSync(process.argv[2],'utf8'));
 const [left,top,right,bottom]=streets.bounds;
 const boxes=rows.map(b=>bounds(b.p));
 const survey=report.source={timestamp,matched:0,withNumbers:0,remainingLowConflicts:[],namedStoreys:[],
  unmatchedTaggedWays:0,overlapping:0,parts:0,small:0,candidates:[]};
 for(const [id,[tags,p,version]] of Object.entries(records)){
  const b=current.get(id),levels=positive(tags['building:levels']),height=positive(tags.height);
  if(b){
   survey.matched++;
   if(levels||height)survey.withNumbers++;
   if(b.h<=3.2&&(levels>1||height>3.2))survey.remainingLowConflicts.push(id);
   if(/\b(?:\d+|nëntë)[ -]+kat[eë]shi\b/i.test(tags.name??''))survey.namedStoreys.push({id,name:tags.name,levels,height:b.h});
   continue;
  }
  if(!p.length||!(levels||height))continue;
  const [x,z,u,v]=bounds(p);
  if(x<left||u>right||z<top||v>bottom)continue;
  survey.unmatchedTaggedWays++;
  const size=area(p);
  const overlap=boxes.some(([a,c,d,e],i)=>{
   if(a>=u||c>=v||d<=x||e<=z)return false;
   const other=rows[i];
   const pieces=clipping.intersection([p],[other.p,...(other.holes??[])]);
   return pieces.reduce((sum,part)=>sum+polygonArea(part),0)>size*.1;
  });
  if(overlap)survey.overlapping++;
  else if(tags['building:part']&&tags['building:part']!=='no')survey.parts++;
  else if(size<55)survey.small++;
  else survey.candidates.push({id,version,levels,height,squareMetres:Math.round(size)});
 }
}
console.log(JSON.stringify(report,null,2));
