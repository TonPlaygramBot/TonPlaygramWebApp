// Presentation only: no changes to the seeded weather clock or road grip.
const unit=n=>Number.isFinite(n)?Math.max(0,Math.min(1,n)):0;
const smooth=(a,b,n)=>{const t=unit((n-a)/(b-a));return t*t*(3-2*t);};

/** Separate the thin road film and occasional standing water. Visibility gates
 * on active precipitation so clear weather never displays coloured patches. */
export function wetStreetPresentation(rain,wetness) {
  const falling=unit(rain),damp=unit(wetness);
  const film=smooth(.025,.9,falling)*damp;
  const pooled=smooth(.17,.9,falling)*smooth(.29,.94,damp);
  return {
    film,pooled,
    roughnessScale:1-.59*film,
    asphaltValue:1-.15*film,
    normalScale:1-.22*film,
    puddleRoughness:.19-.075*pooled
  };
}

/** Warm low sun, cooler open sky. Overcast weather mutes both the scattering
 * and specular contrast rather than silently switching time or weather. */
export function streetTwilight({golden,night,cloud}) {
  const warm=unit(golden)*(1-unit(cloud)*.67);
  const twilight=unit(night)*(1-unit(night))*4;
  return {warm,blue:twilight*(1-unit(cloud)*.28)};
}
