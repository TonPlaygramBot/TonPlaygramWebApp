import {BRIDGE} from '../tirana-tabakeve/quarterCore.mjs';
import {MARKET_DELIVERY} from './street-career/marketDelivery.mjs';

export const AMBIENCE_INTERVAL=.2;
export const AMBIENCE_TRAFFIC_RADIUS=70;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ramp=x=>{const t=clamp(x);return t*t*(3-2*t);};
const proximity=(p,anchor,range)=>ramp(1-Math.hypot(p.x-anchor.x,p.z-anchor.z)/range);

/** Fictional sound bed anchored to the existing Streets corridor. The visual
 * clock is read-only; the market's simulated bustle is not an opening-hours claim. */
export function cityAmbience(position,{daylight,hour,rain},vehicles,vehicleId,inAircraft,elevation) {
  const market=proximity(position,MARKET_DELIVERY.pickup,112);
  const water=proximity(position,BRIDGE,110);
  const morning=ramp((hour-5.5)/1.8)*(1-ramp((hour-13)/4));
  const ground=inAircraft?0:1-ramp((Math.max(0,elevation)-7)/33);
  const cabin=vehicleId ? .42 : 1;
  let traffic=0;
  for(const v of vehicles) {
    if(v.id===vehicleId||v.destroyed||v.burning||(!v.driver&&!v.npcDriver)||!Number.isFinite(v.speed))continue;
    traffic+=proximity(position,v,AMBIENCE_TRAFFIC_RADIUS)*clamp(Math.abs(v.speed)/12);
    if(traffic>=4)break;
  }
  const activity=clamp(traffic/4);
  const bustle=market*morning*(.5+daylight*.5);
  const city=ground*cabin*(.014+daylight*.009+activity*.026+bustle*.021+rain*.013)*(1-water*.45);
  const river=ground*cabin*water*(.034+rain*.013);
  return {cityGain:city,cityCutoff:(420+activity*150+bustle*630+rain*350)*(vehicleId ? .57 : 1),
    riverGain:river,riverCutoff:950+rain*500};
}
