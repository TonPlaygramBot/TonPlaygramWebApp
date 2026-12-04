/** Offline closed-event authoring from the checked-in Tirana OSM street graph.
 * No road geometry, building footprint, or carriageway width is invented.
 * © OpenStreetMap contributors, ODbL 1.0. Source attribution remains in WORLD.
 * Faces are selected by stable coordinate fingerprints, not array positions.
 * A source snapshot change must be re-audited instead of silently rerouting.
 */
import {writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {WORLD} from '../webapp/src/games/tiranastreets/shared/world.mjs';
import {roadGraph,routeLength} from '../webapp/src/games/kartroyale/grandRouteCore.mjs';
import {buildingClearance} from '../webapp/src/games/kartroyale/raceCourse.mjs';
import {buildRaceCatalog} from '../webapp/src/games/kartroyale/raceCatalog.mjs';
import {URBAN_ROUTE_LAYOUT_VERSION} from '../webapp/src/games/kartroyale/urbanRouteQuality.mjs';
import {urbanRouteStatistics} from '../webapp/src/games/kartroyale/urbanRouteQuality.mjs';
import {parallelRoadOverlap} from '../webapp/src/games/kartroyale/raceRouteAudit.mjs';
const key=p=>p.join(',');
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const fingerprint=points=>createHash('sha256').update(points.map(key).sort().join('|')).digest('hex').slice(0,16);
// Existing save/cup IDs and ordering intentionally survive these layout replacements.
const DEFINITIONS = [
  {
    "id": "tirana-prokop-mima",
    "name": "Dëshmorët e Kombit · Lana",
    "faces": [
      "2e7febd965297950"
    ],
    "originalLength": 582.58
  },
  {
    "id": "tirana-myslym-shyri",
    "name": "Myslym Shyri · Sami Frashëri",
    "faces": [
      "137717508db2e2d4",
      "324585db548fec10",
      "85769e2d3219a835"
    ],
    "originalLength": 1154.65,
    "layoutVersion": "tirana-urban-routes-v3"
  },
  {
    "id": "tirana-sulejman-delvina",
    "name": "Sulejman Delvina · Floran Kondi",
    "faces": [
      "7652c4ec201c41ac",
      "6c3e760b005012cf"
    ],
    "originalLength": 1458.39
  },
  {
    "id": "tirana-kavaja-center",
    "name": "Rruga e Kavajës · Perëndim",
    "faces": [
      "59283fe25fc97113",
      "ce2227cf73b1fae2",
      "e1c85e6b4e056a4f"
    ],
    "originalLength": 1470.1
  },
  {
    "id": "tirana-zogu-pare",
    "name": "Zogu i Parë · Stacioni i Trenit",
    "faces": [
      "f1bc38f123df5d63"
    ],
    "originalLength": 677.55
  },
  {
    "id": "tirana-gurakuqi",
    "name": "Gjergj Fishta · Bulevardet e Lanës",
    "faces": [
      "85769e2d3219a835",
      "324585db548fec10"
    ],
    "originalLength": 655.63
  },
  {
    "id": "tirana-riza-abazi",
    "name": "Bulevardi Migjeni · Yzberisht",
    "faces": [
      "0560f8bd4c2af841",
      "10002068db9402c2",
      "b5978d6829837a3c",
      "d717cd959268b57d"
    ],
    "originalLength": 647.07,
    "layoutVersion": "tirana-urban-routes-v3"
  },
  {
    "id": "tirana-sadik-petrela",
    "name": "Zhan d’Ark · Selman Riza",
    "faces": [
      "dd72a9e5efa7d673",
      "68704ea1bee32493"
    ],
    "originalLength": 587.22
  },
  {
    "id": "tirana-marie-kraja",
    "name": "Bulevardi i Ri · Veri",
    "faces": [
      "6f085356c171f323",
      "82955c1c7105ed56"
    ],
    "originalLength": 1054.18,
    "layoutVersion": "tirana-urban-routes-v3"
  },
  {
    "id": "tirana-nesheraku",
    "name": "Nesherak · Bajram Curri",
    "faces": [
      "5b058cce2f5e378a",
      "53e713c012dda16e"
    ],
    "originalLength": 1463.28
  },
  {
    "id": "tirana-kavaja-gjollesha",
    "name": "Muhamet Gjollesha · Kavaja",
    "faces": [
      "dd980f936d8a7830"
    ],
    "originalLength": 1101.95
  },
  {
    "id": "tirana-gjollesha-lana",
    "name": "Bajram Curri · Ibrahim Rugova",
    "faces": [
      "85769e2d3219a835",
      "0393f2285180fbc3"
    ],
    "originalLength": 1154.87
  },
  {
    "id": "tirana-kastriot-feska",
    "name": "Zhan d’Ark · Norbert Jokl",
    "faces": [
      "f1e5d6d384707ff1"
    ],
    "originalLength": 1310.15
  },
  {
    "id": "tirana-brryli",
    "name": "Brryli · Kalimi i Lanës",
    "faces": [
      "c38f6cff7732d3b1"
    ],
    "originalLength": 1312.71
  },
  {
    "id": "tirana-andrea-kushi",
    "name": "Asim Vokshi · Muhamet Gjollesha",
    "faces": [
      "161e16f48f006494",
      "66e5e991cd93ece6",
      "e11ec81a1103bef9",
      "64205d9aba79422e"
    ],
    "originalLength": 816.79
  },
  {
    "id": "tirana-shqiponja",
    "name": "Shqiponja · Dritan Hoxha",
    "faces": [
      "5d705c61f861e7c2",
      "936f1717830b46d6"
    ],
    "originalLength": 1144.07
  },
  {
    "id": "tirana-riglata",
    "name": "Bardhyl · Qemal Stafa",
    "faces": [
      "a687e69e1fc02459",
      "637b591169f87c83"
    ],
    "originalLength": 1661.56
  },
  {
    "id": "tirana-pese-maji",
    "name": "Ferit Xhajko · 5 Maji",
    "faces": [
      "0cc3566e3f3efe59",
      "6a4e4e93b507de45"
    ],
    "originalLength": 635.88
  },
  {
    "id": "tirana-vangjel-noti",
    "name": "Dritan Hoxha · Zogu i Zi",
    "faces": [
      "161e16f48f006494",
      "5d705c61f861e7c2",
      "66e5e991cd93ece6",
      "7559756822dd71c3"
    ],
    "originalLength": 820.55,
    "layoutVersion": "tirana-urban-routes-v3"
  },
  {
    "id": "tirana-don-bosko",
    "name": "Don Bosko · Veri",
    "faces": [
      "2571c36a632b1be9"
    ],
    "originalLength": 939.59
  }
];
const roads=WORLD.roads.filter(r=>!r.walk&&r.w>=6.2&&!/Liqeni|Surrel|Fark/i.test(r.name||'')&&[r.a,r.b].every(p=>p[0]>-5600&&p[0]<4300&&p[1]>-4300&&p[1]<2600)).filter(r=>{
  const n=Math.max(1,Math.ceil(distance(r.a,r.b)/3));
  for(let i=0;i<=n;i++)if(buildingClearance(r.a[0]+(r.b[0]-r.a[0])*i/n,r.a[1]+(r.b[1]-r.a[1])*i/n)<4.2)return false;
  return true;
});
const graph=roadGraph(roads);
const edgeKey=(a,b)=>[key(a),key(b)].sort().join('|');
const sourceByEdge=new Map(roads.map(r=>[edgeKey(r.a,r.b),r]));
const adjacent=new Map([...graph.edges].map(([id,edges])=>{
  const p=graph.nodes.get(id);
  return [id,[...edges.keys()].sort((a,b)=>{
    const x=graph.nodes.get(a),y=graph.nodes.get(b);
    return Math.atan2(x[1]-p[1],x[0]-p[0])-Math.atan2(y[1]-p[1],y[0]-p[0]);
  })];
}));
// Directed half-edge face walk: each edge belongs to the face on its left.
const visited=new Set(),faces=new Map();
for(const [u,neighbors]of adjacent)for(const v of neighbors){
  if(visited.has(u+'>'+v))continue;
  let a=u,b=v;const ids=[],local=new Set();
  for(let count=0;count<20000;count++){
    const edge=a+'>'+b;if(local.has(edge))break;
    local.add(edge);visited.add(edge);ids.push(a);
    const next=adjacent.get(b);const c=next[(next.indexOf(a)+next.length-1)%next.length];
    a=b;b=c;if(a===u&&b===v)break;
  }
  if(a!==u||b!==v||ids.length<3||new Set(ids).size!==ids.length)continue;
  const points=ids.map(id=>graph.nodes.get(id));
  const area=points.reduce((sum,p,i)=>{const q=points[(i+1)%points.length];return sum+p[0]*q[1]-q[0]*p[1]},0)/2;
  const length=routeLength(points);
  if(area>=1700&&length>=170&&length<=6600)faces.set(fingerprint(points),points);
}
function joinFaces(fingerprints){
  const edges=new Map();
  for(const id of fingerprints){
    const points=faces.get(id);if(!points)throw Error('Source face changed: '+id);
    for(let i=0;i<points.length;i++){
      const a=key(points[i]),b=key(points[(i+1)%points.length]);
      if(edges.has(b+'>'+a))edges.delete(b+'>'+a);else edges.set(a+'>'+b,[a,b]);
    }
  }
  const next=new Map();
  for(const [a,b]of edges.values()){if(next.has(a))throw Error('Non-simple union');next.set(a,b)}
  const start=next.keys().next().value,points=[],seen=new Set();let a=start;
  while(!seen.has(a)&&next.has(a)){seen.add(a);points.push(graph.nodes.get(a));a=next.get(a)}
  if(a!==start||points.length!==edges.size)throw Error('Disconnected union');
  return points;
}
const routes=[];
for(const definition of DEFINITIONS){
  const points=joinFaces(definition.faces),ids=points.map(key);
  const edges=ids.map((id,i)=>graph.edges.get(id).get(ids[(i+1)%ids.length]));
  const length=routeLength(points);
  const source=points.map((p,i)=>sourceByEdge.get(edgeKey(p,points[(i+1)%points.length])));
  const routeStats=urbanRouteStatistics(source);
  if(routeStats.mainRoadShare<.75||routeStats.longestNamedArterial<240)throw Error('Major roads need to dominate '+definition.id);
  const route={id:definition.id,name:definition.name,points,streets:[...new Set(edges.map(e=>e.name).filter(Boolean))].sort(),length,originalLength:definition.originalLength,routeClass:'main-roads',mapVersion:definition.layoutVersion??URBAN_ROUTE_LAYOUT_VERSION,routeStats};
  const catalog=buildRaceCatalog({TRACKS:[route],CUPS:[],normalizeTrack:id=>id},[],[route]);
  const track=catalog.makeTrack(route.id);
  const overlap=parallelRoadOverlap(points,edges.map(e=>e.width));
  if(track.passingAudit.minimumWidth<5.7||track.startGrid.minimumWidth<5.85||track.passingAudit.unresolved.length||track.startGrid.turn>=.15||overlap>=.1)throw Error('Unsafe course '+route.id);
  routes.push(route);
  console.log(route.id,Math.round(length)+'m','grid '+track.startGrid.minimumWidth.toFixed(2)+'m','min '+track.passingAudit.minimumWidth.toFixed(2)+'m');
}
// For concurrently selectable events, reject rotations, reversals or minor shortcuts.
// Weighted edge overlap ignores source densification and route start positions.
const compared=routes;
const edgeMaps=compared.map(route=>new Map(route.points.map((p,i)=>{
  const q=route.points[(i+1)%route.points.length];
  return [[key(p),key(q)].sort().join('|'),distance(p,q)];
})));
for(let i=0;i<routes.length;i++)for(let j=i+1;j<compared.length;j++){
  const a=edgeMaps[i],b=edgeMaps[j];
  const shared=[...a].reduce((sum,[edge,length])=>sum+(b.has(edge)?length:0),0);
  const total=map=>[...map.values()].reduce((sum,length)=>sum+length,0);
  if(shared/Math.min(total(a),total(b))>.7)throw Error('Routes share too much road: '+compared[i].id+' / '+compared[j].id);
}
await writeFile(new URL('../webapp/src/games/kartroyale/urban-race-routes.mjs',import.meta.url),
  '// Generated by scripts/build-racing-urban-routes.mjs. Do not edit coordinates by hand.\n'+
  '// Exact closed OSM source edges, © OpenStreetMap contributors, ODbL 1.0.\n'+
  '// Major arterial events. The pinned city widths and geometry stay unchanged.\n'+
  'export const URBAN_RACE_ROUTES = [\n'+routes.map(route=>'  '+JSON.stringify(route)).join(',\n')+'\n];\n');
