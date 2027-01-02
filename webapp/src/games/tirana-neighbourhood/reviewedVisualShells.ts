// These two pairs are documented duplicate source outlines, not inferred
// neighbours: see junctionLandmarks.mjs (Tirana Garden Building) and
// docs/tirana-street-doors.md (duplicate apartment entrance).
// Keep every mapped source record for navigation, collisions, shop anchors
// and provenance. Suppress only the redundant ordinary rendered shell.
type VisualBuilding = {
 id:string;
 p:readonly (readonly number[])[];
 h:number;
 neighbourhood?:boolean;
 minHeight?:number;
 holes?:readonly unknown[];
 part?:boolean;
 special?:string;
 foundation?:unknown;
 eastern?:boolean;
 sourceBuildingId?:string;
 source?:string;
 tags?:Readonly<Partial<Record<string,string>>>;
};

const reviewedPairs = [
 { redundant:'889954218', primary:'889954860', levels:'4', height:12.8,
   lowerTag:'yes', upperPart:true, lowerName:'Tirana Garden Building',
   lowerTags:['building','name'], upperTags:['building:levels','building:part'] },
 { redundant:'1183048126', primary:'1110752433', levels:'8', height:25.6,
   lowerTag:'apartments', upperPart:false, lowerName:undefined,
   lowerTags:['addr:city','building'], upperTags:['addr:city','building','building:levels'] },
] as const;

const equalPoint=(a:readonly number[],b:readonly number[])=>
 a.length===2&&b.length===2&&a.every(Number.isFinite)&&a[0]===b[0]&&a[1]===b[1];

function sameRing(a:VisualBuilding['p'],b:VisualBuilding['p']){
 if(a.length<3||a.length!==b.length)return false;
 // Exact source coordinates: accept only the same cyclic ring, either
 // orientation. A near-overlap is not sufficient evidence to hide a shell.
 for(let offset=0;offset<b.length;offset++)if(equalPoint(a[0],b[offset])){
  if(a.every((p,i)=>equalPoint(p,b[(offset+i)%b.length]))||
     a.every((p,i)=>equalPoint(p,b[(offset-i+b.length)%b.length])))return true;
 }
 return false;
}

const ordinaryGroundShell=(b:VisualBuilding)=>b.neighbourhood===true&&
 (b.minHeight??0)===0&&!b.holes?.length&&!b.special&&!b.foundation&&!b.eastern&&!b.sourceBuildingId;

export function reviewedVisualShells<T extends VisualBuilding>(buildings:readonly T[]):T[]{
 const byId=new Map(buildings.map(b=>[b.id,b])),hide=new Set<string>();
 for(const pair of reviewedPairs){
  const lower=byId.get(pair.redundant),upper=byId.get(pair.primary);
  if(!lower||!upper||!ordinaryGroundShell(lower)||!ordinaryGroundShell(upper))continue;
  const low=lower.tags,high=upper.tags;
  if(!low||!high||Object.keys(low).sort().join('|')!==[...pair.lowerTags].sort().join('|')||
     Object.keys(high).sort().join('|')!==[...pair.upperTags].sort().join('|')||
     (pair.upperPart?false:low['addr:city']!=='Tirana'||high['addr:city']!=='Tirana')||lower.h!==3.2||upper.h!==pair.height||
     lower.part!==false||upper.part!==pair.upperPart||low.building!==pair.lowerTag||
     low.name!==pair.lowerName||low['building:levels']!==undefined||low['building:part']!==undefined||
     high['building:levels']!==pair.levels||
     (pair.upperPart?high['building:part']!=='yes':high.building!==pair.lowerTag))continue;
  if(lower.source!==`https://www.openstreetmap.org/way/${pair.redundant}`||
     upper.source!==`https://www.openstreetmap.org/way/${pair.primary}`)continue;
  if(sameRing(lower.p,upper.p))hide.add(lower.id);
 }
 return buildings.filter(b=>!hide.has(b.id));
}
