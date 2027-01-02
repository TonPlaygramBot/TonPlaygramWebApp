// Native source: the perimeter of pedestrian area way/1169650884 and
// dedicated asphalt cycleway way/671536310 share these two exact nodes.
// The wider cycle path entirely covers this one area-derived strip. Keep
// the original source records, graph, and attached pavement cell ownership.
import {isConvex,roadRing,signedArea,type Road,type BendCaps} from '../tirana-environment/roadSurfaceCore.mjs';

const boundaryId='1169650884:11',cycleId='671536310:16';
const boundaryTags={area:'yes',highway:'pedestrian',lit:'yes',smoothness:'good',surface:'paving_stones'};
const cycleTags={cycleway:'sidepath',foot:'no',highway:'cycleway',lit:'yes',oneway:'no',smoothness:'excellent',surface:'asphalt',width:'2.5'};
const exactTags=(actual:Readonly<Record<string,unknown>>|undefined,expected:Readonly<Record<string,string>>)=>
 !!actual&&Object.keys(actual).length===Object.keys(expected).length&&Object.entries(expected).every(([k,v])=>actual[k]===v);
const point=(a:readonly number[],x:number,z:number)=>a.length===2&&a[0]===x&&a[1]===z;
const atGrade=(r:Road)=>r.neighbourhood===true&&r.walk===true&&r.bridge===false&&r.tunnel===false&&r.layer===0;

function containsConvex(outer:number[][],inner:number[][]){
 if(outer.length!==4||inner.length!==4||!isConvex(outer)||!isConvex(inner))return false;
 const sign=Math.sign(signedArea(outer));
 return sign!==0&&inner.every(([x,z])=>outer.every(([a,b],i)=>{
  const [c,d]=outer[(i+1)%outer.length];
  return sign*((c-a)*(z-b)-(d-b)*(x-a))>=-1e-8;
 }));
}

export function reviewedAreaPathDuplicate(roads:readonly Road[],bends:BendCaps):Road|undefined{
 const boundary=roads.find(r=>r.id===boundaryId),cycle=roads.find(r=>r.id===cycleId);
 if(!boundary||!cycle||!atGrade(boundary)||!atGrade(cycle)||boundary.cycle!==false||cycle.cycle!==true||
    boundary.source!=='https://www.openstreetmap.org/way/1169650884'||cycle.source!=='https://www.openstreetmap.org/way/671536310'||
    boundary.w!==2.4||boundary.width!==null||cycle.w!==2.5||cycle.width!==2.5||
    boundary.highway!=='pedestrian'||cycle.highway!=='cycleway'||cycle.foot!=='no'||
    !exactTags(boundary.tags,boundaryTags)||!exactTags(cycle.tags,cycleTags)||
    boundary.nodeA!=='10878166662'||boundary.nodeB!=='10875862077'||
    cycle.nodeA!==boundary.nodeB||cycle.nodeB!==boundary.nodeA||
    !point(boundary.a,-276.28,1402.33)||!point(boundary.b,-278.48,1391.33)||
    !point(cycle.a,-278.48,1391.33)||!point(cycle.b,-276.28,1402.33))return;
 const inner=roadRing(boundary,boundary.w,.06,bends),outer=roadRing(cycle,cycle.w,.06,bends);
 return inner&&outer&&containsConvex(outer,inner)?boundary:undefined;
}
