import {reconcileBankSigns} from './bankFrontages.mjs';
import {WORLD} from '../tiranastreets/shared/world.mjs';
import {landmarkBuildings} from './landmarkCatalog.mjs';
import {REFERENCE_BUILDINGS} from './profiles.mjs';
import {frontage} from './sourceCore.mjs';
import {BUSINESS_SITES} from './businessSites.mjs';
/** Each mapped tenant has one owner. Distinct tenants in a shared building keep
 * separate boards and frontage anchors; no generic chain names are assigned. */
// The shared Twin Towers fascia has a flush 0.53 m face. Keep the exact
// mapped OTP tenant and both existing sign renderers on its northern bay.
// The mount is illustrative. Preserve the underlying source record.
function podiumSign(site){
 if(site.id!=='business/node/9124938863:1181044050'||site.kind!=='building-sign')return site;
 const [a,b]=site.footprint;
 if(a[0]!==79.37||a[1]!==538.63||b[0]!==90.27||b[1]!==586.83)return site;
 const yaw=Math.atan2(b[1]-a[1],a[0]-b[0]);
 return {...site,yaw,x:(a[0]+b[0])/2+10.4*Math.cos(yaw),z:(a[1]+b[1])/2-10.4*Math.sin(yaw),
  width:4.55,signHeight:.79,mountHeight:3.08,panelDepth:.54,reliefDepth:.61};
}
export const BUSINESS_SIGNS=reconcileBankSigns(BUSINESS_SITES.sites,WORLD.buildings).map(podiumSign);
for(const b of landmarkBuildings(WORLD)){
 const p=REFERENCE_BUILDINGS[b.id];if(!p||!['mall','hotel','bank'].includes(p.category||''))continue;
 if(BUSINESS_SIGNS.some(s=>s.buildingId===b.id))continue;
 const e=frontage({footprint:b.p,anchor:null},WORLD.roads);if(!e)continue;
 const width=Math.min(14,e.length*.75),height=Math.min(2,width/5);
 BUSINESS_SIGNS.push({id:'building-sign/'+b.id,buildingId:b.id,name:p.style==='toptani'?'Toptani':p.name,category:p.category,kind:'building-sign',x:e.x+e.nx*.5,z:e.z+e.nz*.5,yaw:e.yaw,width,signHeight:height,mountHeight:Math.max(1.4,Math.min((p.height??b.h)-1.4,7)),street:'',terrace:false,point:[e.x,e.z],placementAccuracy:'Mapped business identity; approximate fascia mount',source:p.source});
}
export const BUSINESS_SIGN_BUILDING_IDS=new Set(BUSINESS_SIGNS.map(s=>s.buildingId));
