import {environmentRandom} from './weatherCore.mjs';

const clamp=x=>Math.min(1,Math.max(0,x));
const blend=x=>{const t=clamp(x);return t*t*(3-2*t);};

// Extend the city's seeded weather slots. No device date, independent
// particle clock or gameplay random numbers. Temperatures are illustrative.
/**
 * @param {number} seed
 * @param {number} seconds
 * @param {ReturnType<typeof import('./weatherCore.mjs').environmentAt>} base
 */
export function careerClimate(seed,seconds,base,reduced=false) {
  const t=Number.isFinite(seconds)?Math.max(0,seconds):0;
  const {rain:precip,night,cloud}=base;
  // A cold front crosses several rain slots. Snow is unusual in Tirana.
  const front=Math.floor(t/1800);
  const cold=i=>environmentRandom(seed,31000+i);
  const air=cold(front)+(cold(front+1)-cold(front))*blend(t/1800-front);
  const snowFraction=blend((.116-air+.017*night)/.074);
  const snow=precip*snowFraction, rain=precip-snow;
  const slot=Math.floor(t/300),age=t-slot*300;
  const stormEnvelope=blend((age-13)/51)*blend((300-age)/41);
  const storm=rain*stormEnvelope*(.32+.68*environmentRandom(seed,41000+slot));
  const gust=storm*blend(.50+.32*Math.sin(t*.48)+.20*Math.sin(t*.91)+.13*Math.sin(t*1.86));
  const hailStart=65+environmentRandom(seed,43000+slot)*154;
  const hail=storm*blend((storm-.73)/.18)*blend((age-hailStart)/6)*blend((hailStart+34-age)/11);
  const wind=1+gust*1.42;
  // A single muted pulse per distant strike, separated even across slots.
  const strike=Math.floor(t/26),elapsed=t%26-3-17*environmentRandom(seed,42000+strike);
  const flash=reduced || elapsed<0 || elapsed>.91 ? 0 :
    blend((storm-.32)/.47)*blend(elapsed/.112)*Math.exp(-Math.max(0,elapsed-.112)*5.3);
  const bearing=environmentRandom(seed,44000+strike)*Math.PI*2;
  const weights=skyWeights(cloud,night);
  return {...base,rain,snow,hail,gust,storm,flash,strike,bearing,
    windX:base.windX*wind,windZ:base.windZ*wind,
    fog:base.fog*(1+storm*.31+snow*.6+hail*.16),
    name:snow>.22?'Snow':hail>.12?'Hail':storm>.48?'Thunderstorm':base.name,
    streetLight:blend((.28-base.sunHeight+.045*cloud)/.38),
    weights};
}

// The four luminance channels represent clear, broken, overcast and night.
// Keep cloud relief at night without letting a midday dome light the street.
export function skyWeights(cloud,night) {
  const low=blend((cloud-.07)/.45),high=blend((cloud-.52)/.45);
  const dark=night*(1-.76*high);
  return [(1-low)*(1-dark),(low-high)*(1-dark),high*(1-dark),dark];
}
