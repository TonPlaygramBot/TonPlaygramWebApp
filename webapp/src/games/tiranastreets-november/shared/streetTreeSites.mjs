import {WORLD} from './world.mjs';
import {clearRoadSegment,clearStreetPoint} from './streetSafety.mjs';
import {pavementHeight} from './streetLayout.mjs';
import {coversCrossing} from '../../tirana-street-detail/sharedRoadDetails.mjs';
import {MAPPED_TREES} from '../../tirana-city-source/registry.mjs';
import {CANOPY_TREES} from '../../tirana-street-life/canopyRegistry.mjs';

// Authored additions on the game's OpenStreetMap-derived street geometry.
// These locations fill visual gaps; they are not a survey of live trunks.
const streets = [
  ["Rruga Petro Nini Luarasi", [[1220.49, 205.19], [1287.97, 208.24], [681.11, 230.31], [882.18, 215.78], [1128.7, 171.99], [692.46, 241.44], [1234.75, 206.73], [1272.54, 208.71], [1085.18, 166.82], [891.56, 223.44], [1140.83, 176.43], [736.41, 229.81], [619.7, 207.94], [1281.57, 199.07], [1267.32, 198.97], [1010.06, 187.09], [670.97, 226.03], [1245.41, 207.52]]],
  // Keep the seven Ali Demi IDs and silhouettes in their original order.
  // Assign the current gap-fill sites by road side for IDs 0, 2 and 6.
  ["Rruga Ali Demi", [[1374.52, 2.85], [861.02, -31.33], [1360.09, 7.48], [926.84, -22.24], [1476.34, -81.41], [1123.17, -28.79], [855.98, -40.61]]],
  ["Rruga Mihal Grameno", [[1079.89, 362.8], [834.14, 405.84], [1241.33, 400.09], [1641.41, 229.47], [1173.08, 374.26], [846.17, 419.33]]],
  ["Rruga Bajram Allaraj", [[1643.17, 508.19], [1648.88, 497.49], [1673.57, 493.65], [1659.81, 496]]],
  ["Rruga Shyqyri Ishmi", [[717.82, 97.76], [1085.85, 51.92], [1058.42, 27.55], [937.4, 128.82]]],
  ["Rruga Dalip Zavalani", [[1077.06, 224.75], [1046.33, 193.97], [981.79, 242.36], [1036.49, 201.9]]],
];

export const SOLO_STREET_TREE_INFILL = streets.flatMap(
  ([street, points], streetIndex) => points.map(([x, z], i) => ({
    id: `solo-verge-tree/${streetIndex}/${i}`,
    x, z, seed: 2417 + streetIndex * 83 + i,
    shape: 'umbrella', height: 8.4 + (i % 5) * .58, crown: 4.6 + (i % 3) * .33,
    zone: 'authored-old-street-verge',
    accuracy: `Authored visual infill along ${street}; OSM-derived road geometry.`,
  }))
);

// South sidewalk, immediately east of 21 Dhjetori (OSM eastbound way
// 173207963). The IrdiIs 24 February sequence shows the upright deciduous
// row, a red road-side cycle strip and no fence on this public sidewalk.
// OSM exact roots, not inferred intervals; failed roots are not moved.
export const KAVAJE_21_ROOTS=[
 [4653419556,19.8039907,41.3258318],
 [4653419549,19.8040604,41.3258438],
 [4653419548,19.8041543,41.3258801],
 [4653419547,19.8042267,41.3259063],
 [4653353572,19.8043072,41.3259284],
 [4653353571,19.8043957,41.3259647],
 [4653353570,19.8044654,41.3259808],
 [4653353569,19.8045352,41.326005],
];
const [lat,lon]=WORLD.origin,degree=111320;
const near=[...MAPPED_TREES,...CANOPY_TREES,...SOLO_STREET_TREE_INFILL].filter(t=>t.x>-1280&&t.x<-1160&&t.z>145&&t.z<230);
const authored= WORLD.roads.some(r=>r.id==='173207963:0'&&r.a.join(',')==='-1253.33,188.62'&&r.b.join(',')==='-1216.34,173.21'&&r.w===6.2);
export const KAVAJE_21_CURBSIDE_TREES=authored?KAVAJE_21_ROOTS.flatMap(([source,lng,phi])=>{
 const x=(lng-lon)*degree*Math.cos(lat*Math.PI/180),z=(lat-phi)*degree;
 if(pavementHeight(x,z)<.20||!clearStreetPoint({x,z},.58)||
    !clearRoadSegment([x,z],[x,z],.58)||coversCrossing([x-.16,z],[x+.16,z],.58,1.5)||
    near.some(t=>Math.hypot(t.x-x,t.z-z)<3.5))return [];
 return [{id:`node/${source}`,x,z,height:8.6,crown:4.4,shape:'upright',seed:54,zone:'kavaje-21-curb',
  accuracy:'Exact projected OSM tree node, photo-confirmed upright street-tree habit',
  speciesAccuracy:'Approximate visible habit; species and dimensions unmeasured'}];
}):[];

export const KAVAJE_MEDIAN_START=[-1038.09,87.55];
const a=KAVAJE_MEDIAN_START,b=[-1119.08,121.14];
const tangent=(b[0]-a[0])/Math.hypot(b[0]-a[0],b[1]-a[1]),normal=(b[1]-a[1])/Math.hypot(b[0]-a[0],b[1]-a[1]);
const point=(s,m)=>[a[0]+tangent*s+normal*m,a[1]+normal*s-tangent*m];
const twoLanes=WORLD.roads.some(r=>r.id==='173191502:2'&&r.w===6.2&&r.a.every((v,i)=>v===a[i])&&r.b.every((v,i)=>v===b[i]))&&
 WORLD.roads.some(r=>r.id==='552713973:0'&&r.w===6.2&&r.a.join(',')==='-1114.9,131.13'&&r.b.join(',')==='-1043.95,102.19');
const clear=(p,q,margin)=>clearRoadSegment([...p],[...q],margin)&&!coversCrossing([...p],[...q],margin,1.5);

// Geotagged IrdiIs photos show the X-pattern on the flank of the planted
// separator. No opposite railing, sidewalk fence or exact species inferred.
export const KAVAJE_MEDIAN_TREES=twoLanes?[14,24,35,46,58].flatMap((s,i)=>{
 const p=point(s,5.28),[x,z]=p;
 if(!clearStreetPoint({x,z},.58)||!clear(point(s-.2,5.28),point(s+.2,5.28),.55)||
  CANOPY_TREES.some(t=>Math.abs(t.x-x)<4&&Math.hypot(t.x-x,t.z-z)<4))return [];
 return [{id:`kavaje-reviewed-median/${i}`,x,z,height:8.4+i%3*.42,crown:4.0+i%2*.42,shape:'garden',seed:651+i,zone:'kavaje-verified-median',accuracy:'Existing median and photo-supported tree rhythm; trunk locations approximate',speciesAccuracy:'Spreading deciduous habit only'}];
}):[];
export const KAVAJE_MEDIAN_RAILS=twoLanes?Array.from({length:20},(_,i)=>[point(11+i*2.6,3.62),point(11+(i+1)*2.6,3.62)]).filter(([p,q])=>clear(p,q,.35)):[];

// Photo-reviewed Domi–Deni block only. Measured against the authored roadway,
// not surveyed trunk coordinates or a claim of the botanical species.
export const DURRES_RETAIL_START=[-465.48,-272.93];
const l=DURRES_RETAIL_START, r=[-410.52,-247.46];
const length=Math.hypot(r[0]-l[0],r[1]-l[1]);
const dx=(r[0]-l[0])/length, dz=(r[1]-l[1])/length;
const checked=WORLD.roads.some(a=>a.name==='Rruga e Durrësit'&&a.w===6.2&&!a.walk&&a.a.every((v,i)=>v===l[i])&&a.b.every((v,i)=>v===r[i]));
const at=(metres,offset)=>[l[0]+dx*metres-dz*offset,l[1]+dz*metres+dx*offset];
const open=(a,b)=>!coversCrossing([...a],[...b],.35,1.3);
const treeRegistry=[...MAPPED_TREES,...CANOPY_TREES].filter(t=>Math.abs(t.x-l[0])<70&&Math.abs(t.z-l[1])<45);
export const DURRES_RETAIL_TREES=checked?[-4.15,4.15].flatMap((offset,side)=>
 (side?[11,23,36,48]:[10,22,34,46]).flatMap((m,i)=>{
  const [x,z]=at(m,offset);
  if(!open(at(m-.25,offset),at(m+.25,offset))||pavementHeight(x,z)<.20||treeRegistry.some(t=>Math.hypot(t.x-x,t.z-z)<3.7))return [];
  return [{id:`durres-retail-broadleaf/${side}/${i}`,x,z,shape:'upright',seed:1641+side*9+i,
    height:7.9+(i%3)*.46,crown:4.2+(i%2)*.38,zone:'durres-retail',accuracy:'Photo-matched boulevard cadence; approximate trunk coordinates',
    speciesAccuracy:'Upright deciduous habit only; exact species unverified'}];
 })):[];
const bays=(from,count)=>Array.from({length:count},(_,i)=>[from+i*2.35,from+(i+1)*2.35]);
export const DURRES_RAIL_PANELS=checked?[...bays(9,5),...bays(27,6)].map(([from,to])=>[at(from,-3.42),at(to,-3.42)])
 .filter(([a,b])=>open(a,b)&&pavementHeight(...a)>.20&&pavementHeight(...b)>.20):[];
