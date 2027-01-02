// Native September 2026 OSM archive, current outer multi-sport polygons.
// No new court lines, equipment, access, elevation or collision. Fail closed
// when source tags/ordered footprint change, or a fitted court takes ownership.
import {COURTS} from '../tirana-environment/courtSites.mjs';
export const HARD_PITCH_MATERIALS=Object.freeze({
  asphalt:Object.freeze({asset:'asphalt_02',tint:0x949b9e}),
  concrete:Object.freeze({asset:'rough_concrete',tint:0xc4c6bf})
});
const fitted = new Set(COURTS.map(c=>'way/'+c.way));
const reviewed = new Map([
  ["way/459473477",[{"barrier":"fence","leisure":"pitch","lit":"yes","sport":"basketball;volleyball;soccer","surface":"asphalt"},[[-1349.51,1191.83],[-1334.08,1197.88],[-1323.79,1171.64],[-1339.22,1165.59],[-1344.87,1179.98]]]],
  ["way/461850192",[{"leisure":"pitch","name":"Fushë Sporti","sport":"baseball;volleyball","surface":"asphalt"},[[-1401.34,-1169.1],[-1387.74,-1175.75],[-1375.63,-1150.98],[-1389.23,-1144.34]]]],
  ["way/462397721",[{"leisure":"pitch","name":"Fushë Sporti","sport":"baseball;volleyball;soccer","surface":"asphalt"},[[-872.81,311.45],[-878.81,292.18],[-868.3,288.9],[-862.29,308.18]]]],
  ["way/464305377",[{"barrier":"fence","leisure":"pitch","name":"Fushë Sporti","sport":"soccer;tennis;basketball;volleyball;handball","surface":"asphalt"},[[1608.2,2457.18],[1649.41,2433.49],[1664.18,2459.2],[1622.97,2482.89]]]],
  ["way/469339381",[{"leisure":"pitch","name":"Fushë Sporti","sport":"baseball;volleyball;soccer","surface":"asphalt"},[[1156.89,2414.89],[1165.6,2412.66],[1170.89,2433.32],[1162.17,2435.55]]]],
  ["way/474623375",[{"barrier":"fence","leisure":"pitch","lit":"yes","sport":"soccer;basketball","surface":"concrete"},[[1437.72,-1973.06],[1456.36,-1976.63],[1461.06,-1952.09],[1442.43,-1948.51]]]],
  ["way/538949265",[{"leisure":"pitch","lit":"yes","sport":"basketball;socce;volleyball","surface":"asphalt"},[[-478.69,1191.95],[-484.28,1163.81],[-472.19,1161.41],[-466.6,1189.54]]]],
  ["way/539208059",[{"leisure":"pitch","lit":"yes","sport":"volleyball;five-a-side","surface":"asphalt"},[[1728.16,-377.05],[1736.72,-354.47],[1724.83,-349.96],[1716.27,-372.54]]]],
  ["way/539208060",[{"leisure":"pitch","lit":"yes","sport":"basketball;five-a-side","surface":"asphalt"},[[1690,-354.87],[1718.47,-365.85],[1724.56,-350.08],[1696.08,-339.09]]]],
  ["way/539238047",[{"leisure":"pitch","lit":"no","sport":"basketball;five-a-side","surface":"asphalt"},[[-2486.57,-1329.49],[-2477.91,-1346.64],[-2496.77,-1356.81],[-2505.55,-1345.99]]]],
  ["way/539590123",[{"leisure":"pitch","sport":"tennis;basketball;volleyball","surface":"concrete"},[[811.95,-124.07],[814.28,-119.89],[825.95,-98.9],[827.57,-96.01],[814.32,-88.63],[798.7,-116.69]]]],
  ["way/539590124",[{"leisure":"pitch","sport":"basketball;volleyball","surface":"concrete"},[[814.28,-119.89],[826.77,-126.84],[838.43,-105.83],[825.95,-98.9]]]],
  ["way/539622698",[{"leisure":"pitch","sport":"basketball; soccer; volleyball","surface":"asphalt"},[[-3010.58,788.9],[-3005.93,800.74],[-3024.29,807.96],[-3028.95,796.13]]]],
  ["way/539622699",[{"leisure":"pitch","sport":"basketball; soccer; volleyball","surface":"asphalt"},[[-3015.2,777.14],[-3010.58,788.89],[-3028.95,796.12],[-3033.57,784.36]]]],
]);
export function reviewedHardPitch(f){
  const entry=reviewed.get(f.id);
  if(!entry||fitted.has(f.id)||f.holes?.length||!Array.isArray(f.p))return null;
  const [tags,points]=entry;
  if(JSON.stringify(f.tags)!==JSON.stringify(tags)||f.p.length!==points.length||
     !f.p.every((p,i)=>Array.isArray(p)&&p.length===2&&p[0]===points[i][0]&&p[1]===points[i][1]))return null;
  return tags.surface;
}
