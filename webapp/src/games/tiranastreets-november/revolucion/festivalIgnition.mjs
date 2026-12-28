// A local presentation clock, advanced by simulation steps only. It does not
// affect the projectile, scoring, other players, or the standalone arcade.
export const sparkAt = .13;
export const throwWindow = 7;
export const flaskStyle = p => p.careerLighter ? (6 - p.ammo.flare % 3) % 3 : 0;

export function beginIgnition(p) {
  const a=p.action;
  if (!p.careerLighter || a.author!==-1 || (a.kind!=='flare' && a.kind!=='nova')) return;
  a.ignition=0;
  if (a.kind==='flare') a.skin=flaskStyle(p);
}

export function advanceGesture(a,held,dt) {
  a.age+=dt;
  if (a.ignition==null || a.spent) return;
  a.ignition+=dt;
  // A tap retains the existing contact frame. Holding freezes anticipation,
  // releasing starts a single uninterrupted throw. Include its duration in
  // the deadline so the item actually leaves the hand at seven seconds.
  if (a.kind!=='flare') return;
  if (!held) a.releasing=true;
  if (!a.releasing) a.age=Math.max(Math.min(sparkAt,a.ignition),a.ignition-throwWindow+(a.wind-sparkAt));
  if (a.ignition >= sparkAt+throwWindow-1e-9) a.age=Math.max(a.age,a.wind);
}

export function throwSeconds(a) {
  if (!a || a.spent || a.kind!=='flare' || !(a.ignition>=sparkAt)) return;
  return Math.max(1,Math.ceil(sparkAt+throwWindow-a.ignition));
}

const ease = n => { const t=Math.max(0,Math.min(1,n));return t*t*(3-2*t); };

// Local hand space. The animated lid and left-hand IK use the same target.
export function lighterPose(a,right,support) {
  if (a?.ignition==null || a.spent) return;
  const end=Math.min(.32,a.wind);
  if (a.ignition>=end) return;
  const t=a.ignition;
  const reach=ease(t/sparkAt)*(1-ease((t-sparkAt)/(end-sparkAt)));
  const home=support ?? {right:-.22,height:1.03,forward:.29};
  const target=support ? {right:right.right-.078,height:right.height-.04,forward:right.forward+.12}
    : {right:.045,height:1.388,forward:.455};
  return {
    right:home.right+(target.right-home.right)*reach,
    height:home.height+(target.height-home.height)*reach,
    forward:home.forward+(target.forward-home.forward)*reach,
    lid:ease((t-.02)/.075)*(1-ease((t-(end-.09))/.09)), glow:t>=.095 && t<Math.min(.208,end-.06)
  };
}
