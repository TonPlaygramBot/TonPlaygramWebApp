import {VEHICLE_ANCHORS} from './vehicleCore.mjs';

/** Optional, no-stakes solo activity. Coordinate frame: current Tirana Streets
 * map, metres. Pickup is just east of the mapped market (way 623438669);
 * park is an authored in-game pull-off, not a claim of a real parking space.
 * No geometry, collider, traffic, Career, currency or save changes. */
const name = 'Dërgesë: Pazari i Ri → Lana';
const point = (suffix, x, z, name) => Object.freeze({id:'civic:market:'+suffix,x,z,name});
export const MARKET_DELIVERY = Object.freeze({
  pickup:point('pickup',472.5,-304,'Merr porosinë · Pazari i Ri'),
  park:point('park',596,95,'Parko pranë Lanës'),
  handoff:point('handoff',621,112,'Dorëzo porosinë · Ura e Tabakëve')
});
export const MARKET_PARK_RADIUS = 2.7;
const REQUIRED_DRIVE = 45;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class MarketDelivery {
  phase='pickup';
  leg=null;
  mapTask(nearbyCar,drivenCar){
    const resume=nearbyCar&&this.leg?.id===nearbyCar.id&&!this.leg.active;
    const target=this.phase==='park'&&nearbyCar
      ? point('vehicle:'+nearbyCar.id,nearbyCar.x,nearbyCar.z,resume?'Makina e dërgesës':'Makina më e afërt')
      : MARKET_DELIVERY[this.phase];
    let detail;
    switch(this.phase){
      case 'pickup':detail='1/3 · Sill një makinë pranë tregut të fruta-perimeve, pastaj merr porosinë në këmbë.';break;
      case 'park':detail=nearbyCar
        ?'2/3 · Kthehu te makina e shënuar ose përdor një tjetër makinë të lirë.'
        :'2/3 · Ndiq hartën për te pika anash rrugës pranë Lanës, ndalo dhe dil nga makina.';break;
      case 'handoff':detail='3/3 · Vazhdo në këmbë te Ura e Tabakëve dhe dorëzo porosinë.';break;
      default:detail='3/3 · Porosia u dorëzua. Aktiviteti nuk jep shpërblime.';break;
    }
    let hint,readyToExit=false;
    if(this.phase==='park'){
      if(!drivenCar)hint=resume?'Kthehu te makina e dërgesës':'Gjej një makinë';
      else if(distance(drivenCar,MARKET_DELIVERY.park)<=20){
        const remaining=Math.ceil(REQUIRED_DRIVE-(this.leg?.metres??0));
        if(remaining>0)hint='Përshko edhe '+remaining+' m me makinë';
        else if(distance(drivenCar,MARKET_DELIVERY.park)>MARKET_PARK_RADIUS)hint='Afrohu te shenja e parkimit';
        else if(Math.abs(drivenCar.speed)>VEHICLE_ANCHORS.maxSpeed)hint='Freno te shenja';
        else readyToExit=true;
      }
    }
    return {name,detail,hint,readyToExit,phase:this.phase,...(target?{point:target,followStopId:target.id}:{})};
  }
  footStop(){
    return this.phase==='pickup'||this.phase==='handoff'?MARKET_DELIVERY[this.phase]:null;
  }
  visit(id){
    const stop=this.footStop();
    if(!stop||stop.id!==id)return null;
    if(this.phase==='pickup'){
      this.phase='park';
      return '1/3 · Porosia u mor. Gjej një makinë dhe nisu drejt Lanës.';
    }
    this.phase='complete';
    return '3/3 · Porosia u dorëzua!';
  }
  enter(car){
    if(this.phase!=='park')return;
    // Count only the player's drive. A parked car can move before reboarding.
    const metres=this.leg?.id===car.id&&!this.leg.active?this.leg.metres:0;
    this.leg={id:car.id,x:car.x,z:car.z,metres,active:true};
  }
  drive(car){
    const leg=this.leg;
    if(!leg?.active||leg.id!==car.id||leg.metres>=REQUIRED_DRIVE)return;
    leg.metres=Math.min(REQUIRED_DRIVE,leg.metres+distance(leg,car));
    leg.x=car.x;
    leg.z=car.z;
  }
  exit(car){
    if(this.phase!=='park'||!this.leg?.active)return null;
    if(this.leg.id!==car.id||Math.abs(car.speed)>VEHICLE_ANCHORS.maxSpeed||
      car.destroyed||car.burning||car.health<=0){
      this.leg=null;
      return null;
    }
    this.drive(car);
    this.leg.active=false;
    if(this.leg.metres<REQUIRED_DRIVE||distance(car,MARKET_DELIVERY.park)>MARKET_PARK_RADIUS)return null;
    this.leg=null;
    this.phase='handoff';
    return '2/3 · Makina u parkua. Vazhdo në këmbë te ura.';
  }
}
