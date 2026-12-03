// Published underground garage, not a surveyed vehicle entrance.
export const TOPTANI_PARKING_ID='toptani-underground-parking';
const MALL_WAY='177186612';

export function toptaniParkingPlace(world) {
 const footprint=world?.buildings?.find(b=>String(b.id)===MALL_WAY)?.p;
 if(!Array.isArray(footprint)||footprint.length<3||
    footprint.some(p=>p?.length!==2||!p.every(Number.isFinite)))return null;
 const x=footprint.reduce((n,p)=>n+p[0],0)/footprint.length;
 const z=footprint.reduce((n,p)=>n+p[1],0)/footprint.length;
 return {id:TOPTANI_PARKING_ID,name:'Parkimi nëntokësor · Toptani',x,z};
}
