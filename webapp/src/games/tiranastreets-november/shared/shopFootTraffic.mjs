import {STREET_LIFE} from '../../tirana-street-life/streetLifeData.mjs';
import {LOCAL_SHOPS} from '../../tirana-street-life/districtShops.mjs';
import {cellKey} from './spatialKeys.mjs';

const cellSize=28;
const key=(x,z)=>cellKey(Math.floor(x/cellSize),Math.floor(z/cellSize));
let entrances;
function shopCells(){
  if(entrances)return entrances;
  entrances=new Map();
  for(const site of [...STREET_LIFE.storefronts,...LOCAL_SHOPS]){
    // A customer may stand in the neighbouring cell near a boundary.
    for(const dx of [-14,0,14])for(const dz of [-14,0,14]){
      const cell=key(site.x+dx,site.z+dz);
      if(!entrances.has(cell))entrances.set(cell,new Set());
      entrances.get(cell).add(site);
    }
  }
  return entrances;
}

// The ordinary pedestrian controller owns movement and reactions. Only seed
// extra walkers on existing pavements, never at an inferred shop coordinate.
export function addShoppers(state,paths,clear){
  if(state.mode!=='solo'||!Number.isInteger(state.trafficSeed))return;
  const cells=shopCells(), used=new Set(), busy=new Set();
  const cap=64, offset=state.trafficSeed>>>0;
  for(let i=0;i<paths.length&&used.size<cap;i++){
    const {a,b,walk,bridge,w}=paths[i];
    if(!walk||bridge||w<1.25)continue;
    const dx=b[0]-a[0],dz=b[1]-a[1];
    const t=.24+.52*((Math.imul(i^offset,2654435761)>>>0)/4294967296);
    const x=a[0]+dx*t,z=a[1]+dz*t,cell=key(x,z);
    if(busy.has(cell))continue;
    const candidates=cells.get(cell);
    if(!candidates)continue;
    let closest, distance=14*14;
    for(const site of candidates){
      const d=(x-site.x)**2+(z-site.z)**2;
      if(d<distance&&d>2.25&&!used.has(site.id)){
        closest=site;distance=d;
      }
    }
    if(!closest)continue;
    const sign=(offset+i)%2 ? -1 : 1;
    const step=sign*1.25/Math.hypot(dx,dz);
    const start={x,z},next={x:x+dx*step,z:z+dz*step};
    if(!clear(start,next))continue;
    state.npcs.push({
      id:'shop-walk-'+closest.id,kind:'civilian',motion:'walk',x,z,
      heading:Math.atan2(-dx*sign,-dz*sign),speed:0,health:100,weapon:null,
      path:[{x:a[0],z:a[1]},{x:b[0],z:b[1]}],pathIndex:sign>0?1:0,
      panicUntil:0,downUntil:0
    });
    used.add(closest.id);
    busy.add(cell);
  }
}
