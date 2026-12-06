// Quaternius Universal Animation Library Standard, PickUp_Table, CC0 1.0.
// Root-space left hand offset relative to the upper arm and the first frame,
// sampled at 25 equal intervals including both endpoints. No root motion.
const FRAMES=[
 [0,0,0],[.01053,.00352,.0081],[.02985,.0122,.03435],[.03802,.02314,.08036],
 [.0197,.03405,.13743],[-.02636,.04511,.18824],[-.08565,.05721,.21716],[-.14405,.07135,.22395],
 [-.21187,.0949,.22544],[-.29149,.12888,.21975],[-.36946,.16523,.19546],[-.43689,.20329,.15211],
 [-.48587,.24332,.10025],[-.51388,.2799,.05736],[-.52413,.30483,.04001],[-.51992,.31041,.05176],
 [-.50242,.2966,.07914],[-.47191,.26836,.10855],[-.42993,.23152,.13028],[-.37665,.17745,.14237],
 [-.30211,.10227,.1389],[-.20419,.03392,.11025],[-.10349,-.00112,.06268],[-.02881,-.00443,.01853],[0,0,0],
];
export const ROYALE_PICKUP_SECONDS=25/30;

export function sampleRoyalePickup(now, start, available, speed) {
 if (!available || !Number.isFinite(now) || !Number.isFinite(start)) return undefined;
 const age=now-start;
 if (age <= 0 || age >= ROYALE_PICKUP_SECONDS) return undefined;
 const phase=age/ROYALE_PICKUP_SECONDS, f=phase*(FRAMES.length-1), i=Math.floor(f);
 const a=FRAMES[i], b=FRAMES[i+1], t=f-i;
 const sample=k=>a[k]+(b[k]-a[k])*t;
 const running=Number.isFinite(speed)?Math.min(1,Math.abs(speed)/8):1;
 const weight=1-running*.65;
 return {x:-sample(0)*.36*weight,y:sample(1)*.45*weight,z:sample(2)*.55*weight,
  release:Math.sin(Math.PI*phase)**2*.85*weight};
}
