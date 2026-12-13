// Apply display edits only to the exact archived segment they matched.
// In particular, a changed name on a side street must not propagate to
// the rest of the parent boulevard or change the traffic routing graph.
import {NAME_REVISIONS} from './nameRevisions.mjs';
const byStart=new Map();
for(const row of NAME_REVISIONS){
  const x=row[0];
  if(!byStart.has(x))byStart.set(x,[]);
  byStart.get(x).push(row);
}

export function streetLabel(road){
  let label=road.name;
  for(const [,az,bx,bz,old,name,way,,na,nb] of byStart.get(road.a[0])??[]){
    if(az!==road.a[1]||bx!==road.b[0]||bz!==road.b[1]||(label??'')!==old)continue;
    if(road.way && (road.way!==way || !(road.nodeA===na && road.nodeB===nb ||
      road.nodeA===nb && road.nodeB===na)))continue;
    label=name;
    break;
  }
  // Retain the source verbatim in the evidence and fix lettering only.
  if(label==='Rruga Theodhor KavaliotiTheodhor Kavalioti')return 'Rruga Theodhor Kavalioti';
  if(label==='RrugaAqif Pashë Elbasani')return 'Rruga Aqif Pashë Elbasani';
  return label?.trim();
}

export function signRoads(roads){
  return roads.map(r=>{
    const name=streetLabel(r);
    return name===r.name ? r : {...r,name};
  });
}
