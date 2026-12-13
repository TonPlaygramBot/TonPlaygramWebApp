// Preserve the original arterial inventory. Private roads and unverified
// premises never enter this supplemental list. Both use the same draw budget.
import {DISTRICT_SHOPS} from './districtShopData.mjs';

export const LOCAL_SHOPS=DISTRICT_SHOPS.map(([node,version,px,pz,buildingId,name,kind,food,x,z,width,yaw,street,corner])=>({
 id:'district/node/'+node,source:'https://www.openstreetmap.org/node/'+node,version,px,pz,
 buildingId,name,kind,food:Boolean(food),x,z,width,yaw,street,corner:Boolean(corner),hostSource:null,
 placement:'Public shop point on a mapped building. Street-facing bay inferred from the game footprint.'
}));
export const LOCAL_HOSTS=new Set(LOCAL_SHOPS.map(site=>site.buildingId));
