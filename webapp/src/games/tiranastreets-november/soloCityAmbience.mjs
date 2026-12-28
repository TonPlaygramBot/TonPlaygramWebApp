import {BRIDGE} from '../tirana-tabakeve/quarterCore.mjs';
import {HYDROGRAPHY} from '../tirana-environment/hydrography.mjs';
import {segmentDistance} from '../tirana-city-source/sourceCore.mjs';
import {spatialIndex} from '../tirana-city-completion/placementCore.mjs';
import {MARKET_DELIVERY} from './street-career/marketDelivery.mjs';

export const AMBIENCE_INTERVAL=.2;
export const AMBIENCE_TRAFFIC_RADIUS=70;
const clamp=(x,a=0,b=1)=>Math.min(b,Math.max(a,x));
const ramp=x=>{const t=clamp(x);return t*t*(3-2*t);};
const proximity=(p,anchor,range)=>ramp(1-Math.hypot(p.x-anchor.x,p.z-anchor.z)/range);

// Keep the existing Tabakëve cue. Elsewhere follow the mapped channel,
// including the two banks either side of the central boulevard crossing.
const riverRange=46;
const nearbyLana=spatialIndex(HYDROGRAPHY.paths.filter(p=>p.lana)
  .flatMap(p=>p.line.slice(1).map((b,i)=>[p.line[i],b])),
  ([a,b])=>[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])]);
function waterProximity(p) {
  if(!Number.isFinite(p.x)||!Number.isFinite(p.z))return 0;
  let distance=riverRange;
  for(const [a,b] of nearbyLana(p.x,p.z,riverRange))
    distance=Math.min(distance,segmentDistance(p.x,p.z,a,b));
  return Math.max(proximity(p,BRIDGE,110),.82*ramp(1-distance/riverRange));
}

/** Fictional sound bed anchored to the existing Streets corridor. The visual
 * clock is read-only; the market's simulated bustle is not an opening-hours claim. */
export function cityAmbience(position,{daylight,hour,rain},vehicles,vehicleId,inAircraft,elevation) {
  const market=proximity(position,MARKET_DELIVERY.pickup,112);
  const water=waterProximity(position);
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
    riverGain:river,riverCutoff:(950+rain*500)*(vehicleId ? .65 : 1)};
}
