import { QUARTER } from './quarterData.mjs';

// Only these exact draft poses get the deployed detail alignment. Keep this
// compatibility shim separate from the source record and from other tenants.
const RELEASED = {
  'user-byrektore-unit2': {
    authored: ['620371610',939.9832142893815,2.75,236.62742303218147,-3.058262908444818,3.6],
    rendered: {y:1.12,width:3.6},
  },
  'user-century21-west': {
    authored: ['620371610',936.5950119991444,5.25,236.91041638975634,-3.058262908444818,7.2],
    rendered: {x:939.9832142893815,y:4.68,z:236.62742303218147,width:3.85},
  },
};
const pose=({buildingId,x,y,z,yaw,width})=>[buildingId,x,y,z,yaw,width];

function ownUnit(site,elevation) {
  const released=RELEASED[site.id];
  const retainReleased=pose(site).every((field,i)=>field===released.authored[i]);
  return {...site,...(retainReleased?released.rendered:{}),elevation,releasedPose:retainReleased,approximate:true};
}

/** Stable business identities are independent. An evidence-backed authored
 * update can move one unit without repositioning its neighbors or hiding the
 * detailed renderer. The release approximation remains visually unchanged. */
export function petroNiniFrontages(quarter=QUARTER) {
  const bakery=quarter.shops.find(s=>s.id==='user-byrektore-unit2');
  const office=quarter.shops.find(s=>s.id==='user-century21-west');
  const market=quarter.storefronts.find(s=>s.id==='node/11643279517');
  const restaurant=quarter.storefronts.find(s=>s.id==='node/12412793811');
  const opposite=quarter.storefronts.find(s=>s.id==='node/11386381423');
  if(!bakery||!office||!market||!restaurant||!opposite) return null;
  const validUnit=s=>typeof s.buildingId==='string'&&s.buildingId.length>0&&
    quarter.buildings.some(b=>String(b.id)===s.buildingId)&&
    pose(s).slice(1).every(Number.isFinite)&&s.width>0;
  if(!validUnit(bakery)||!validUnit(office)||
     opposite.buildingId===bakery.buildingId||opposite.buildingId===office.buildingId) return null;
  return {bakery:ownUnit(bakery,'basement'),office:ownUnit(office,'upper'),market,restaurant,opposite};
}
