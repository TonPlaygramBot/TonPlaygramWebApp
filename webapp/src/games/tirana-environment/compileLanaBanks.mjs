// Offline. Keep the full OSM point extract and placement indices out of play.
import {readFileSync,writeFileSync} from 'node:fs';
import {HYDROGRAPHY} from './hydrography.mjs';
import {BANK_WIDTH,CHANNEL_LINER_RUN,offsetRiver,riverRing} from './riverShapeCore.mjs';
import {lanaOutfalls} from './lanaOutfalls.mjs';
import {LAMPS} from './urbanLampRegistry.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {NEIGHBOURHOOD} from '../tirana-neighbourhood/data.mjs';
import {pointInUrbanBounds} from '../tiranastreets/shared/urbanBounds.mjs';
import {clearStreetPoint} from '../tiranastreets/shared/streetSafety.mjs';
import {STREET_DETAILS} from '../tirana-street-detail/sharedRoadDetails.mjs';
import {STREET_LIFE} from '../tirana-street-life/registry.mjs';
import {CANOPY_TREES} from '../tirana-street-life/canopyRegistry.mjs';
import {CITY_COMPLETION} from '../tirana-city-completion/data.mjs';
import {bounds,distance,nearestPoint,spatialIndex,hash,inside} from '../tirana-city-completion/placementCore.mjs';
const source=JSON.parse(readFileSync(process.argv[2],'utf8'));
const paths=HYDROGRAPHY.paths.filter(p=>p.lana);
const legs=paths.flatMap(path=>path.line.slice(1).map((b,i)=>({a:path.line[i],b,path,i})));
const bin=rows=>spatialIndex(rows,e=>bounds([e.a,e.b]),32);
const points=rows=>spatialIndex(rows,p=>[p.x,p.z,p.x,p.z],26);
const around=bin(legs),roads=bin(WORLD.roads.filter(r=>!r.tunnel)),round=n=>+n.toFixed(3);
const fixtures=points([...STREET_LIFE.stops,...STREET_LIFE.advertising,...CITY_COMPLETION.fixtures,
 ...[...STREET_DETAILS.junctionNames,...STREET_DETAILS.streetNames,...STREET_DETAILS.guideSigns,...STREET_DETAILS.urbanSigns].map(([,x,z])=>({x,z}))]);
const trees=points([...CANOPY_TREES,...CITY_COMPLETION.trees]);
const benches=points(NEIGHBOURHOOD.places.filter(s=>s.point&&s.tags.amenity==='bench').map(s=>({x:s.point[0],z:s.point[1]})));
const lighting=points(LAMPS),outlets=points(lanaOutfalls(HYDROGRAPHY.paths,WORLD.roads));
const gap=(x,z,p)=>Math.hypot(x-p.x,z-p.z);
const close=(index,x,z,r)=>index(x,z,r).some(p=>gap(x,z,p)<r);
const separation=(x,z)=>Math.min(...around(x,z,24).map(e=>distance([x,z],e.a,e.b)-e.path.width/2-BANK_WIDTH));
// Clip legacy canopy roots to the same upper bank triangles as bankGeometry.
// The imported flat sidewalk datum would otherwise leave roots in mid-air.
const channel=spatialIndex(paths.map(p=>riverRing(p,CHANNEL_LINER_RUN)),bounds,48);
const strips=[];
for(const path of paths)for(const side of [-1,1]){
 const low=offsetRiver(path.line,side*(path.width/2+CHANNEL_LINER_RUN));
 const high=offsetRiver(path.line,side*(path.width/2+BANK_WIDTH));
 for(let i=1;i<low.length;i++){
  strips.push([low[i-1],low[i],high[i-1],-1.6,1.625],[high[i-1],high[i],low[i],.025,-1.625]);
 }
}
const nearSlopes=spatialIndex(strips,s=>bounds(s.slice(0,3)),32);
const levels=[];
for(const {id,x,z} of CANOPY_TREES){
 if(!around(x,z,24).length)continue;
 if(channel(x,z,.1).some(p=>inside(x,z,p))){
  // Suppress the incompatible visual without altering source coordinates.
  levels.push([id,null]);continue;
 }
 for(const [a,b,c,base,rise] of nearSlopes(x,z,.1)){
  if(!inside(x,z,[a,b,c]))continue;
  const area=p=>(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);
  const h=base+rise*area([x,z])/area(c);
  if(Number.isFinite(h))levels.push([id,round(h-.095)]);
  break;
 }
}
console.log(levels.length,'existing tree bases',levels.filter(([,y])=>y===null).length,'in channel');
const sites=[],plants=[];
function furniture(kind,x,z,sourceId=''){
 if(!pointInUrbanBounds({x,z},5))return;
 const legs=around(x,z,21);
 if(!legs.length)return;
 const edge=legs.sort((p,q)=>distance([x,z],p.a,p.b)-distance([x,z],q.a,q.b))[0];
 const [u,v]=nearestPoint([x,z],edge.a,edge.b);
 const setBack=separation(x,z);
 if(setBack<.95||setBack>7)return;
 const yaw=Math.atan2(u-x,v-z),seat=kind==='bench',tree=kind==='tree',pad=seat?1.3:tree?.85:.45;
 if(!clearStreetPoint({x,z},pad)||close(fixtures,x,z,pad+1.6))return;
 if(close(lighting,x,z,kind==='lamp'?13:pad+1.5)||close(benches,x,z,seat?14:pad+1.5)||close(trees,x,z,tree?5.6:pad+1.8))return;
 const space=seat?35:tree?8.6:29;
 if(sites.some(s=>gap(x,z,s)<(s.kind===kind?space:3)))return;
 const links=roads(x,z,18);
 const verge=r=>distance([x,z],r.a,r.b)-r.w/2;
 if(links.some(r=>verge(r)<(r.bridge?3.8:pad)))return;
 // Seats and light standards belong next to a public path, never mid-bank.
 if(!tree&&!links.some(r=>r.walk&&!r.bridge&&verge(r)<4.7))return;
 if(!sourceId&&!links.some(r=>!r.bridge&&verge(r)<8))return;
 sites.push({kind,x:round(x),z:round(z),yaw:round(yaw),sourceId});
}
for(const n of source.elements){
 const t=n.tags,kind=t.natural==='tree'?'tree':t.amenity==='bench'?'bench':t.highway==='street_lamp'?'lamp':null;
 if(kind)furniture(kind,(n.lon-WORLD.origin[1])*111320*Math.cos(WORLD.origin[0]*Math.PI/180),
    (WORLD.origin[0]-n.lat)*111320,'node/'+n.id);
}
// Sample exact mitered strips rather than a constant X/Z shift. A sparse
// repeat on the central, urbanised reaches fills gaps in the mapped points.
for(const path of paths)for(const side of [-1,1]){
 const start=hash(path.id+':'+side);
 const inside=offsetRiver(path.line,side*(path.width/2+CHANNEL_LINER_RUN));
 const lip=offsetRiver(path.line,side*(path.width/2+BANK_WIDTH));
 let along=0,station=2+start%4;
 for(let i=1;i<inside.length;i++){
  const a=lip[i-1],b=lip[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const begin=along;along+=length;
  for(;station<along;station+=3.4+hash(path.id+':'+i+':'+Math.round(station))%29*.1){
   const t=(station-begin)/length,seed=hash(start+'/'+i+'/'+Math.round(station));
   const point=(line,k)=>line[i-1][k]*(1-t)+line[i][k]*t;
   const u=point(inside,0),v=point(inside,1),dx=point(lip,0)-u,dz=point(lip,1)-v;
   const cross=Math.hypot(dx,dz);
   if(cross<3.9||cross>4.65||length<2.7)continue;
   if(u>-2540&&u<2310){
    for(const k of ['tree','bench','lamp']){
     const margin=(k==='tree'?1.35:k==='lamp'?1.22:1.65)+seed%6*.28;
     furniture(k,u+dx*(1+margin/cross),v+dz*(1+margin/cross));
    }
   }
   // Mix uneven stands of grass and low shrubs, leaving views to the liner.
   const f=.235+(seed%50)/100, x=u+f*dx,z=v+f*dz;
   if(!pointInUrbanBounds({x,z},4)||!clearStreetPoint({x,z},1.2)||close(outlets,x,z,2.6)||close(trees,x,z,1.8))continue;
   if(roads(x,z,17).some(r=>distance([x,z],r.a,r.b)<r.w/2+(r.bridge?3:1.45)))continue;
   if(plants.some(p=>Math.hypot(p[0]-x,p[1]-z)<2.75)||separation(x,z)<-3.75)continue;
   const yaw=Math.atan2(-dx,-dz),y=-1.6+1.625*f;
   plants.push([round(x),round(z),round(y),round(yaw),seed%1024]);
  }
 }
}
const output=rows=>'[\n'+rows.map(r=>JSON.stringify(r)).join(',\n')+'\n];\n';
const summary=Object.fromEntries(['tree','bench','lamp'].map(k=>[k,sites.filter(s=>s.kind===k).length]));
console.log(summary,plants.length,'bank patches',sites.filter(s=>s.sourceId).length,'exact additional OSM points');
const header='// © OpenStreetMap contributors, ODbL 1.0. Geofabrik Albania '+source.timestamp+'\n'+
 '// '+source.sha256+'\n'+
 '// Generated by compileLanaBanks.mjs. Empty source ID means inferred placement.\n';
writeFileSync(new URL('lanaBankData.mjs',import.meta.url),header+
 'export const LANA_VERGE='+output(sites.map(s=>[s.kind,s.x,s.z,s.yaw,s.sourceId]))+
 'export const LANA_PLANTS='+output(plants)+
 'export const LANA_TRUNK_LEVELS='+output(levels));
