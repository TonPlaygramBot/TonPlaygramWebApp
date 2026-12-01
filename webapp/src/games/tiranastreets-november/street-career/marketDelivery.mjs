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
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class MarketDelivery {
  phase='pickup';
  leg=null;
  mapTask(nearbyCar){
    const target=this.phase==='park'&&nearbyCar
      ? point('vehicle:'+nearbyCar.id,nearbyCar.x,nearbyCar.z,'Makina më e afërt')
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
    return {name,detail,phase:this.phase,...(target?{point:target,followStopId:target.id}:{})};
  }
  footStop(){
    return this.phase==='pickup'||this.phase==='handoff'?MARKET_DELIVERY[this.phase]:null;
  }
  visit(id){
    if(this.footStop()?.id!==id)return null;
    if(this.phase==='pickup'){
      this.phase='park';
      return '1/3 · Porosia u mor. Gjej një makinë dhe nisu drejt Lanës.';
    }
    this.phase='complete';
    return '3/3 · Porosia u dorëzua!';
  }
  enter(car){
    if(this.phase==='park')this.leg={id:car.id,x:car.x,z:car.z};
  }
  exit(car){
    if(this.phase!=='park')return null;
    const leg=this.leg;this.leg=null;
    if(!leg||leg.id!==car.id||distance(leg,car)<45||
      distance(car,MARKET_DELIVERY.park)>MARKET_PARK_RADIUS||Math.abs(car.speed)>2.5)return null;
    this.phase='handoff';
    return '2/3 · Makina u parkua. Vazhdo në këmbë te ura.';
  }
}
