import {retailReview} from './retailReviewData.mjs';

// Keep source snapshots available to the offline audit. Each decision belongs
// to one version of a bay, never to the brand or a nearby replacement tenant.
const changes=new Map(retailReview.map(row=>[row[0],row]));
export function reviewedRetailSites(sites){
 const result=[];
 for(const site of sites){
  const row=changes.get(site.id);
  if(!row||row[1]!==site.buildingId||row[2]!==site.name||
     Math.abs(row[3]-site.x)>.001||Math.abs(row[4]-site.z)>.001||
     Math.abs(row[5]-site.yaw)>.0001||Math.abs(row[6]-site.width)>.001){
   result.push(site);
   continue;
  }
  const patch=row[7];
  if(patch)result.push({...site,...patch});
 }
 return result;
}

// Some places also survive in the original neighbourhood POI layer.
// Withholding a façade for geometry reasons does not retire the tenant.
const retired=new Map();
for(const [id,,name,,,,,patch,,reasons] of retailReview){
 if(!patch&&reasons.some(r=>r==='tenant-moved'||r==='absent-in-extract'||r==='duplicate-trade')){
  retired.set(id.match(/(?:node|way|relation)\/\d+$/)?.[0]??id,name);
 }
}
export function retiredShopPlace(place){
 return !!place.id&&retired.get(place.id)===place.name;
}
