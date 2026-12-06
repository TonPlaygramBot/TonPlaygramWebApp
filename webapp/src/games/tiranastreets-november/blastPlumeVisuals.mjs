// Decorative only: curves are normalized to the rendered particle lifetime.
const clamp=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const t=clamp(n);return t*t*(3-2*t);};
export const thermalMix=t=>t<.34?ease(t/.34):ease((t-.34)/.66);
export function plumeOpacity(kind,age,life){
 if(!Number.isFinite(age)||!Number.isFinite(life)||age<0||life<=0||age>=life)return 0;
 const t=age/life;
 if(kind===1)return (1-t)*(1-t)*.86;
 const fadeIn=ease(t/(kind===2?.16:.13));
 return fadeIn*(1-ease(t))*(kind===2?.46:.39);
}
export const plumeScale=(kind,t)=>1+(kind===1?1.5:kind===2?2.15:2.6)*ease(t);

// Asymmetric two-lobe silhouette with smooth falloff, no texture read.
export const softPlumeMask=`
 vec2 q = (vUv-.5)*2.;
 vec2 a = q - vec2(-.13,.08);
 vec2 b = (q - vec2(.25,-.12))*vec2(1.22,1.34);
 float cloud = min(dot(a,a),dot(b,b)+.13);
 float border = max(abs(q.x),abs(q.y));
 diffuseColor.a *= (1.-smoothstep(.08,.73,cloud))*(1.-smoothstep(.77,1.,border));
`;
