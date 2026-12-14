// Aggregate game scenery coverage. No individual addresses or survey claims.
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {WORLD} from '../../src/games/tiranastreets-november/shared/world.mjs';
import {hash} from '../../src/games/tirana-city-completion/placementCore.mjs';
import {RESIDENTIAL_YARD_ROWS} from '../../src/games/tirana-environment/residentialYardData.mjs';
import {YARD_INFILL_ROWS} from '../../src/games/tirana-environment/yardInfillData.mjs';
import {NEIGHBOURHOOD} from '../../src/games/tirana-neighbourhood/data.mjs';
import {ADDITIONAL_COMMERCIAL_FRONTAGES} from '../../src/games/tirana-street-life/additionalCommercialFrontages.mjs';
import {houseSurvey} from './houseSurvey.mjs';

export function yardGroups(rows){
  const groups=new Map();
  for(const row of rows){
    const seed=row[7];
    if(!groups.has(seed))groups.set(seed,[]);
    groups.get(seed).push(row);
  }
  return groups;
}

// Follow actual joins instead of counting segments. A fence with four
// clipped pieces may still have gaps. A chamfered enclosure has six edges.
export function closedYard(rows){
  if(!rows||rows.length<3||!rows.some(r=>r[6]>0))return false;
  const next=new Map();
  for(const [x,z,u,v] of rows)next.set(x+','+z,u+','+v);
  let key=rows[0][0]+','+rows[0][1];
  const start=key;
  for(let i=0;i<rows.length;i++){
    const end=next.get(key);
    if(!end)return false;
    next.delete(key);
    key=end;
  }
  return key===start;
}

export function yardCoverage(){
  const before=yardGroups(RESIDENTIAL_YARD_ROWS);
  const after=yardGroups([...RESIDENTIAL_YARD_ROWS,...YARD_INFILL_ROWS]);
  const source=houseSurvey(WORLD);
  const strict=[...source].filter(([,v])=>v.house).map(([id])=>hash(id));
  const count=(groups,ids)=>{
    let enclosed=0,gated=0,hasBoundary=0;
    for(const id of ids){
      const rows=groups.get(id);
      if(!rows?.length)continue;
      hasBoundary++;
      if(rows.some(row=>row[6]>0))gated++;
      if(closedYard(rows))enclosed++;
    }
    return {total:ids.length,hasBoundary,enclosed,gated,noYardRows:ids.length-hasBoundary};
  };
  const shops=new Set([...NEIGHBOURHOOD.storefronts,...ADDITIONAL_COMMERCIAL_FRONTAGES]
    .filter(s=>s.buildingId).map(s=>hash(s.buildingId)));
  const singleUse=strict.filter(seed=>!shops.has(seed));
  const hosts=[...after.keys()];
  const added=yardGroups(YARD_INFILL_ROWS);
  const tiles=new Map();
  for(const b of WORLD.buildings){
    const seed=hash(b.id);
    const x=Math.floor(b.p[0][0]/1000),z=Math.floor(b.p[0][1]/1000),key=x+','+z;
    if(!tiles.has(key))tiles.set(key,{x,z,models:0,prior:0,changed:0,gated:0,closed:0});
    const cell=tiles.get(key);
    cell.models++;
    if(before.has(seed))cell.prior++;
    if(added.has(seed))cell.changed++;
    if(after.get(seed)?.some(row=>row[6]>0))cell.gated++;
    if(closedYard(after.get(seed)))cell.closed++;
  }
  return {
    buildingRecords:WORLD.buildings.length,
    hosts:{before:count(before,hosts),after:count(after,hosts)},
    specificHouseTags:{before:count(before,strict),after:count(after,strict)},
    withoutMappedShops:{before:count(before,singleUse),after:count(after,singleUse)},
    tiles:[...tiles.values()].sort((a,b)=>a.z-b.z||a.x-b.x)
  };
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))console.log(JSON.stringify(yardCoverage(),null,2));
