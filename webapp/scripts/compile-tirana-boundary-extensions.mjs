// Offline second pass. Keep every installed span and its gate clearance.
import {readFileSync,writeFileSync} from 'node:fs';
import {compile,conflictsWithExisting} from './compile-tirana-mapped-boundaries.mjs';
import {fixtureClearance} from './compile-tirana-residential-frontage.mjs';
import {TRACKS,makeTrack} from '../src/games/kartroyale/simulation.mjs';
import {bounds,spatialIndex} from '../src/games/tirana-city-completion/placementCore.mjs';
import {splitClearRow,wallSegmentDistance} from '../src/games/tirana-environment/perimeterWallCore.mjs';
import {CLIPPED_WALL_PANELS} from '../src/games/tirana-environment/clippedPerimeterWallData.mjs';
import {ORDINARY_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedOrdinaryBoundaryData.mjs';
import {RESIDENTIAL_AREA_BOUNDARY_PANELS} from '../src/games/tirana-environment/mappedResidentialAreaBoundaryData.mjs';
import {RESIDENTIAL_FRONTAGE_PANELS} from '../src/games/tirana-environment/mappedResidentialFrontageData.mjs';
import {RESIDENTIAL_RETURN_PANELS} from '../src/games/tirana-environment/mappedResidentialReturnData.mjs';
import {YARD_INFILL_ROWS} from '../src/games/tirana-environment/yardInfillData.mjs';
import {CANOPY_TREES} from '../src/games/tirana-street-life/canopyRegistry.mjs';
import {STREET_PROPS} from '../src/games/tiranastreets/shared/streetDressing.mjs';

const enclosures=process.argv[2]==='--yards';
const pitches=process.argv[2]==='--pitches';
const infill=process.argv[2]==='--infill';
const [source,frontage,target]=process.argv.slice(infill||pitches||enclosures?3:2);
const read=path=>JSON.parse(readFileSync(path,'utf8'));
const input=read(source);
if(enclosures&&input.returns)input.rows.push(...input.returns);
if(infill){
  const close=read(frontage);
  if(input.provenance.sha256!==close.provenance.sha256||input.provenance.comparison!==close.provenance.comparison)
    throw Error('Both candidate files must use the same two map snapshots');
  input.rows.push(...close.rows);
}
if(input.provenance.comparison!=='93533235b8a08b2dd9cdb975e0164b4be210d3d215c2c0dd8c665b714169dfdf')
  throw Error('Expected verified December barrier candidates');
const established=[...CLIPPED_WALL_PANELS,...ORDINARY_BOUNDARY_PANELS,...RESIDENTIAL_AREA_BOUNDARY_PANELS,
  ...RESIDENTIAL_FRONTAGE_PANELS,...RESIDENTIAL_RETURN_PANELS];
const earlier=new Map(established.map(r=>[r[0],r]));
const untagged=new Set(input.plainFences);
// Keep the prior artistic finish along plain fences. Explicit railing tags
// from the second snapshot always take precedence over an old estimate.
for(const row of input.rows){
  const old=earlier.get(row[0]);
  if((!enclosures||untagged.has(row[0]))&&old?.[8]==='metal-rail'&&!row[9]&&(row[8]==='wire-mesh'||row[8]==='metal-rail')){
    row[6]=old[6];row[8]=old[8];
  }
}
const tracks=TRACKS.map(t=>makeTrack(t.id)),clear=fixtureClearance(tracks);
const objects=spatialIndex([...CANOPY_TREES,...STREET_PROPS],({x,z})=>[x,z,x,z]);
const yards=spatialIndex(YARD_INFILL_ROWS,r=>bounds([r.slice(0,2),r.slice(2,4)]));
function clearFixtures(p){
  if(!clear(p))return false;
  const half=(p.depth+.055)/2;
  if(objects(p.x,p.z,p.len/2+2).some(({x,z})=>wallSegmentDistance(p.a,p.b,[x,z],[x,z])<half+.9))return false;
  return !yards(p.x,p.z,p.len/2+4).some(r=>
    wallSegmentDistance(p.a,p.b,r.slice(0,2),r.slice(2,4))<half+(r[6]?3:.9));
}
// A hardware detail needs a mapped gate AND a pair of actual panel ends.
// Use the modelled gap axis, never a road or a guessed frontage normal.
function mappedOpenings(gates,panels,source){
  const mapped=spatialIndex(source,r=>bounds([r.slice(2,4),r.slice(4,6)]));
  const ends=panels.flatMap(([id,edge,x,z,u,v])=>[[id,x,z,edge],[id,u,v,edge]]);
  const index=spatialIndex(ends,([,x,z])=>[x,z,x,z]);
  const result=[];
  for(const [x,z,width] of gates){
    // A road mask can trim a post by one 40 cm sample and 15 cm of
    // clearance. Require the original opening cut on the same way AND
    // edge, with the surviving post still on that exact source segment.
    const radius=width/2+.18;
    const cuts=mapped(x,z,radius+.003).filter(([,,a,b,c,d])=>
      Math.abs(Math.min(Math.hypot(x-a,z-b),Math.hypot(x-c,z-d))-radius)<.003);
    const posts=index(x,z,radius+.551).filter(([id,u,v,edge])=>
      Math.hypot(x-u,z-v)<=radius+.551&&cuts.some(([way,i,a,b,c,d])=>
        way===id&&i===edge&&wallSegmentDistance([u,v],[u,v],[a,b],[c,d])<.001));
    if(posts.length!==2||posts[0][0]!==posts[1][0])continue;
    const [[id,x1,z1],[,x2,z2]]=posts;
    const cx=(x1+x2)/2,cz=(z1+z2)/2,d=Math.hypot(x2-x1,z2-z1);
    if(d<Math.max(1.4,width)||Math.hypot(cx-x,cz-z)>.04)continue;
    if(panels.some(r=>wallSegmentDistance(r.slice(2,4),r.slice(4,6),[cx,cz],[cx,cz])<d/2-.001))continue;
    result.push([cx,cz,d,(x2-x1)/d,(z2-z1)/d,id]);
  }
  return result;
}
let openings=[];
if(infill||pitches||enclosures){
  const {BOUNDARY_EXTENSIONS}=await import('../src/games/tirana-environment/mappedBoundaryExtensions.mjs');
  established.push(...BOUNDARY_EXTENSIONS);
  if(pitches||enclosures){
    const {BOUNDARY_INFILL}=await import('../src/games/tirana-environment/mappedBoundaryInfill.mjs');
    established.push(...BOUNDARY_INFILL);
  }
  if(enclosures){
    const {PITCH_FENCES}=await import('../src/games/tirana-environment/mappedPitchFences.mjs');
    established.push(...PITCH_FENCES);
    openings=mappedOpenings(input.gates,established,input.rows);
    // A handful of mapped railings moved up to several metres between
    // snapshots. Keep the existing alignment for an installed edge. Do
    // not generate a parallel copy even when it clears the depth mask.
    const edges=new Map(established.map(r=>[r[0]+':'+r[1],r]));
    input.rows=input.rows.filter(([id,edge,x,z,u,v])=>{
      const prior=edges.get(id+':'+edge);
      if(!prior)return true;
      const [,,a,b,c,d]=prior,dx=c-a,dz=d-b;
      const deviation=(x,z)=>Math.abs((x-a)*dz-(z-b)*dx);
      return Math.max(deviation(x,z),deviation(u,v))<.01*Math.hypot(dx,dz);
    });
  }
  // Keep the reviewed physical lines only. A wider search does not extend
  // a way or infer the course of an unmarked fence.
  const reviewed=new Set(pitches?[382264779,1123612795]:[249187589,410328900,465737894,467502381,473807128,747035856,980528372,980528532,980528708,1181041051,1181516496,1181516497,1230006290,1274521138,1285241072,1300716062,1300716063,1300720239,1451930660]);
  const nearby=spatialIndex(established,r=>bounds([r.slice(2,4),r.slice(4,6)]));
  input.rows=input.rows.flatMap(row=>{
    const [id,edge,x,z,u,v,,depth]=row;
    if(!enclosures&&!reviewed.has(id))return [];
    const p=[x,z],q=[u,v];
    if(conflictsWithExisting(p,q,depth,nearby((x+u)/2,(z+v)/2,5)))return [];
    // Recover only continuous safe stretches. The full rounded segment
    // passes the same check again alongside both worlds and every track.
    const safe=(a,b)=>clearFixtures({a,b,x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,
      len:Math.hypot(b[1]-a[1],b[0]-a[0]),depth});
    return splitClearRow(p,q,safe).map(([a,b])=>[id,edge,...a,...b,...row.slice(6)]);
  });
}
const {rows,stats}=compile(input,{tracks,established,reserveEstablished:true,clearFixtures,allowHedges:enclosures});
const file=new URL('../src/games/tirana-environment/mappedBoundaryExtensions.mjs',import.meta.url);
if(enclosures){
  const walls=rows.filter(r=>r[8]!=='hedge'),hedges=rows.filter(r=>r[8]==='hedge');
  const list=(name,data)=>'export const '+name+'=[\n'+data.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n';
  writeFileSync(frontage??new URL('./mappedYardEnclosures.mjs',file),
    '// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania, December 12, 2026.\n'+
    '// Generated by extract-tirana-yard-enclosures.py and compile-tirana-boundary-extensions.mjs --yards.\n'+
    list('YARD_ENCLOSURES',walls)+list('YARD_HEDGES',hedges)+list('YARD_OPENINGS',openings));
}else if(pitches)writeFileSync(frontage??new URL('./mappedPitchFences.mjs',file),
  '// © OpenStreetMap contributors, ODbL 1.0. December 12, 2026. Fence finish and height are estimates.\n'+
  '// Generated by extract-tirana-boundary-extensions.py and compile-tirana-boundary-extensions.mjs --pitches.\n'+
  'export const PITCH_FENCES=[\n'+rows.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n');
else if(infill)writeFileSync(target??new URL('./mappedBoundaryInfill.mjs',file),
  '// © OpenStreetMap contributors, ODbL 1.0. September and December 2026 snapshots.\n'+
  '// Generated by compile-tirana-boundary-extensions.mjs --infill.\n'+
  'export const BOUNDARY_INFILL=[\n'+rows.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n');
else writeFileSync(frontage??file,
  '// © OpenStreetMap contributors, ODbL 1.0. Verified September 12 and December 12, 2026.\n'+
  '// Generated by extract-tirana-boundary-extensions.py and compile-tirana-boundary-extensions.mjs.\n'+
  'export const BOUNDARY_EXTENSIONS=[\n'+rows.map(r=>JSON.stringify(r)+',').join('\n')+'\n];\n');
console.log(stats.renderCompatible,stats.renderedLength,stats.streamCells);
