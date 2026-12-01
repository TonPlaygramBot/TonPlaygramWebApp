// Optional offline presentation only: use the existing validated Lana circuit.
export const NIGHT_BOULEVARD_ID = 'tirana-gjollesha-lana';
export function isNightBoulevard(id, requested, hasOtherMode=false) {
  return requested === true && id === NIGHT_BOULEVARD_ID && !hasOtherMode;
}
export const NIGHT_BOULEVARD_LIGHT=Object.freeze({
  exposure:1.12, environment:.36, sky:'#172636', fog:'#223347',
  fill:'#a7bfdc', ground:'#766857', fillIntensity:1.03,
  sun:'#bdccea', direct:1.15, fixture:'#ffe1a5', edge:'#dbe7e4'
});
