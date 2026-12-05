// Match-local arcade vehicle state: no traffic ticks, services or career writes.
export const ROYALE_CITY_ACTIVITY=Object.freeze({
  civilians:false, police:false, ambientTraffic:false, parkedVehicles:true
});
export function spawnParkedVehicles(pads) {
  return pads.slice(0,12).map(({id,x,z})=>({
    id:'car-'+id,padId:id,x:x+1.25,z,driver:null
  }));
}
export function enterRoyaleVehicle(cars, id, entrant, position) {
  if(!entrant||entrant.status!=='landed'||!position||
     !Number.isFinite(position.x)||!Number.isFinite(position.z)||
     cars.some(car=>car.driver===entrant.id)) return cars;
  return cars.map(car=>car.id===id&&!car.driver&&
    Math.hypot(car.x-position.x,car.z-position.z)<=2
      ? {...car,driver:entrant.id} : car);
}
export function driveRoyaleVehicle(cars, entrant, dx, dz, canDrive) {
  if(entrant?.status!=='landed'||!Number.isFinite(dx)||!Number.isFinite(dz)||
     Math.abs(dx)+Math.abs(dz)!==1) return cars;
  return cars.map(car=>{
    if(car.driver!==entrant.id)return car;
    const x=car.x+dx*.75,z=car.z+dz*.75;
    return canDrive(car,{x,z})?{...car,x,z}:car;
  });
}
export function exitRoyaleVehicle(cars,entrantId) {
  return cars.map(car=>car.driver===entrantId?{...car,driver:null}:car);
}
