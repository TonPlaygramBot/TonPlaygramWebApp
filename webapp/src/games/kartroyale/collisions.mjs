// Planar contact response shared by browser and authoritative server.
import { KART_LENGTH, KART_WIDTH } from './racingDimensions.mjs';
// Damage uses closing velocity along the contact normal, never absolute speed.
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const KART_RADIUS = 1.05;
// Modest inertia difference from chassis size; not a hidden racing/AI bonus.
function inverseContactMass(r) {
  const footprint = (r.bodyLength || KART_LENGTH) * (r.bodyWidth || KART_WIDTH);
  return 1 / clamp(footprint / (KART_LENGTH * KART_WIDTH), .85, 1.25);
}
// Elliptical plan footprint keeps metre-scale cars from interpenetrating.
export function footprintRadius(r,nx,nz){
  if(!r.bodyLength||!r.bodyWidth)return KART_RADIUS;
  const forward=Math.sin(r.yaw)*nx+Math.cos(r.yaw)*nz;
  const side=Math.cos(r.yaw)*nx-Math.sin(r.yaw)*nz;
  return Math.hypot(r.bodyLength*.5*forward,r.bodyWidth*.5*side)+.04;
}
export function damageRacer(r, amount) {
  if (!Number.isFinite(amount) || amount <= 0 || r.retired || r.finished)
    return 0;
  r.health = clamp(Number.isFinite(r.health) ? r.health : 100, 0, 100);
  if (r.shieldActive && r.shield > 0) {
    const absorbed = Math.min(r.shield, amount * .8);
    r.shield -= absorbed;
    amount -= absorbed;
  }
  // Arcade bumpers lose momentum, never eliminate a player from the race.
  const damage = Math.min(Math.max(0, r.health - 50), amount);
  r.health -= damage;
  r.hitFlash = Math.max(r.hitFlash || 0, Math.min(0.5, damage / 20));
  if (r.health <= 0) {
    r.retired = true;
    r.speed = 0;
    r.drifting = false;
  }
  return damage;
}
function velocity(r) {
  return {
    x: Math.sin(r.velocityYaw) * r.speed,
    z: Math.cos(r.velocityYaw) * r.speed
  };
}
function applyVelocity(r, x, z) {
  const sign = r.speed < 0 ? -1 : 1;
  r.speed = Math.hypot(x, z) * sign;
  if (Math.abs(r.speed) > 0.01) r.velocityYaw = Math.atan2(x * sign, z * sign);
}
function impact(r, normalSpeed, nx, nz, material = 'kart', severity = 1, localPolish = false) {
  // Feedback stays punchy, but ordinary racing contacts must not end a race.
  // One physical collision can span several contacts/steps: charge it once.
  if ((r.impactCooldown || 0) > 0) return;
  const damage = damageRacer(
    r,
    Math.min(material === 'kart' || material === 'metal' ? 14 : 18, Math.max(0, normalSpeed - 3.5) ** 2 * 0.018 * severity)
  );
  if (normalSpeed > 1.5) {
    // A light paint rub stays planted; only an energetic impact lifts the body.
    r.hop = Math.max(r.hop || 0, clamp((normalSpeed - (localPolish ? 7 : 5)) * .009, 0, .12));
    r.impactId = (r.impactId || 0) + 1;
    r.impactMaterial = material;
    r.impact = clamp(normalSpeed / 28, 0.08, 1);
    r.impactNx = nx;
    r.impactNz = nz;
    r.impactCooldown = 0.3;
    const front = Math.sin(r.yaw) * nx + Math.cos(r.yaw) * nz;
    const key =
      front > 0.35
        ? 'damageFront'
        : front < -0.35
          ? 'damageRear'
          : 'damageSide';
    r[key] = clamp((r[key] || 0) + damage, 0, 100);
  }
  r.collision = Math.max(r.collision || 0, 0.18);
}
// Scale chassis kick by impact angle, independently from hard separation and damage.
function localTwist(closing, speed) {
  const incidence = closing / Math.max(1, speed);
  return .16 + .84 * clamp((incidence - .15) / .52, 0, 1);
}
export function resolveWallContact(r, near, width, dt, damage = true, localPolish = false) {
  const normalX = near.distance > .001 ? (r.x-near.x)/near.distance : -Math.cos(near.yaw||0);
  const normalZ = near.distance > .001 ? (r.z-near.z)/near.distance : Math.sin(near.yaw||0);
  const limit = Math.max(.1,width * .5 - footprintRadius(r,normalX,normalZ));
  if (near.distance <= limit) {
    r.wallContact = false;
    return;
  }
  const nx = (r.x - near.x) / Math.max(near.distance, 0.001);
  const nz = (r.z - near.z) / Math.max(near.distance, 0.001);
  r.x = near.x + nx * limit;
  r.z = near.z + nz * limit;
  const v = velocity(r),
    closing = v.x * nx + v.z * nz;
  if (closing > 0) {
    const tx = v.x - closing * nx,
      tz = v.z - closing * nz;
    // A glancing scrape retains tangential speed. Head-on hits rebound lightly.
    const twist=localPolish?localTwist(closing,Math.hypot(v.x,v.z)):1;
    const restitution = r.wallContact ? 0 : 0.13 * twist;
    const friction = Math.max(0.84, 1 - closing * (localPolish?.0015+.0015*twist:.003));
    applyVelocity(
      r,
      tx * friction - closing * restitution * nx,
      tz * friction - closing * restitution * nz
    );
    if (damage) {
      if (!r.wallContact) impact(r, closing, nx, nz, 'metal', .9, localPolish);
      else damageRacer(r, Math.max(0, closing - 3.5) * 0.035 * dt);
    }
    // Constraint cleanup still clips physical velocity but cannot kick the
    // chassis again. The ordinary primary contact still gives impact feedback.
    if (!localPolish || damage) {
      const kick=(Math.sin(r.yaw)*nz-Math.cos(r.yaw)*nx)*closing;
      r.yawRate += clamp(kick * .035 * twist, -.8, .8);
      r.collisionSpin = clamp((r.collisionSpin || 0)+kick*.045*twist,-.95,.95);
    }
  }
  r.wallContact = true;
  if (r.retired) r.speed = 0;
}
export function resolveKartContact(a, b, localPolish = false) {
  if (
    a.finished ||
    b.finished ||
    a.disconnected ||
    b.disconnected ||
    a.retired ||
    b.retired || Math.abs((a.jumpHeight||0)-(b.jumpHeight||0))>1.2
  )
    return;
  let dx = b.x - a.x,
    dz = b.z - a.z,
    distance = Math.hypot(dx, dz);
  const contactX=distance>1e-6?dx/distance:1,contactZ=distance>1e-6?dz/distance:0;
  const diameter=footprintRadius(a,contactX,contactZ)+footprintRadius(b,contactX,contactZ);
  if (distance >= diameter) return;
  let nx, nz;
  if (distance < 1e-6) {
    nx = a.slot <= b.slot ? 1 : -1;
    nz = 0;
    distance = 0;
  } else {
    nx = dx / distance;
    nz = dz / distance;
  }
  const inverseA = inverseContactMass(a), inverseB = inverseContactMass(b);
  const shareA = inverseA / (inverseA + inverseB), shareB = 1 - shareA;
  const correction = diameter - distance + 0.002;
  a.x -= nx * correction * shareA;
  a.z -= nz * correction * shareA;
  b.x += nx * correction * shareB;
  b.z += nz * correction * shareB;
  const av = velocity(a),
    bv = velocity(b);
  const closing = (av.x - bv.x) * nx + (av.z - bv.z) * nz;
  if (closing <= 0) return; // Separating overlaps never cause phantom damage.
  const impulse = closing * 1.14 / (inverseA + inverseB);
  const tangent = clamp(
    ((av.x - bv.x) * -nz + (av.z - bv.z) * nx) * .2 / (inverseA + inverseB),
    -impulse * 0.22,
    impulse * 0.22
  );
  const ix = nx * impulse - nz * tangent,
    iz = nz * impulse + nx * tangent;
  applyVelocity(a, av.x - ix * inverseA, av.z - iz * inverseA);
  applyVelocity(b, bv.x + ix * inverseB, bv.z + iz * inverseB);
  impact(a, closing * 1.3 * shareA, nx, nz, 'kart', 1, localPolish);
  impact(b, closing * 1.3 * shareB, -nx, -nz, 'kart', 1, localPolish);
  const twist=localPolish?localTwist(closing,Math.hypot(av.x-bv.x,av.z-bv.z)):1;
  a.yawRate -= tangent * .12 * inverseA * twist;
  b.yawRate += tangent * .12 * inverseB * twist;
  // Off-axis impacts rotate the chassis briefly; tyres then regain their line.
  const sideA = Math.sin(a.yaw) * nz - Math.cos(a.yaw) * nx;
  const sideB = Math.sin(b.yaw) * nz - Math.cos(b.yaw) * nx;
  a.collisionSpin = clamp((a.collisionSpin || 0) + sideA * closing * .05 * shareA * twist - tangent * .12 * inverseA * twist, -.85, .85);
  b.collisionSpin = clamp((b.collisionSpin || 0) - sideB * closing * .05 * shareB * twist + tangent * .12 * inverseB * twist, -.85, .85);
  if (a.retired) a.speed = 0;
  if (b.retired) b.speed = 0;
}

// Normal impulse and tangential friction are independent: a scrape can slide
// along steel, while a direct trunk/wall impact absorbs most of the momentum.
export const IMPACT_MATERIALS = Object.freeze({
  concrete: { restitution: .035, friction: .28, damage: 1.25 },
  tree: { restitution: .055, friction: .42, damage: 1.05 },
  metal: { restitution: .12, friction: .12, damage: .9 },
  wood: { restitution: .07, friction: .36, damage: .65 },
  water: { restitution: 0, friction: 1, damage: .35 }
});
/** Outward normal of a static asset. Correction never depends on cooldown. */
export function resolveObstacleContact(r,nx,nz,depth,dt,material='concrete',localPolish=false) {
  const profile=IMPACT_MATERIALS[material]||IMPACT_MATERIALS.concrete;
  r.x+=nx*(depth+.003);r.z+=nz*(depth+.003);
  const v=velocity(r),closing=-(v.x*nx+v.z*nz);
  if(closing>0){
    const tx=v.x+nx*closing,tz=v.z+nz*closing;
    const polish=localPolish&&material!=='water';
    const twist=polish?localTwist(closing,Math.hypot(v.x,v.z)):1;
    const tangent=Math.hypot(tx,tz),friction=Math.max(0,1-profile.friction*closing/Math.max(.001,tangent));
    applyVelocity(r,tx*friction+nx*closing*profile.restitution*twist,tz*friction+nz*closing*profile.restitution*twist);
    impact(r,closing,-nx,-nz,material,profile.damage,polish);
    const spin=(Math.sin(r.yaw)*nz-Math.cos(r.yaw)*nx)*closing*.03*twist;
    r.collisionSpin=clamp((r.collisionSpin||0)+spin,-.9,.9);
    r.yawRate=clamp((r.yawRate||0)+spin,-1.2,1.2);
    if (!polish || closing >= 5) {r.drifting=false;r.driftCharge=0;r.turbo=0;}
  }
  if(material==='water'){
    // A water entry stalls the kart and requests recovery from the last dry
    // road. It never behaves like asphalt or an elastic invisible wall.
    if(!(r.waterRecovery>0)){
      if(r.impactMaterial!=='water'||!r.impactCooldown){
        r.impactId=(r.impactId||0)+1;r.impactMaterial='water';
        r.impact=clamp(Math.hypot(v.x,v.z)/28,.2,1);
        r.impactNx=-nx;r.impactNz=-nz;r.impactCooldown=.3;
      }
      r.waterRecovery=.9;
    }
    r.speed=0;r.boosting=false;r.throttle=0;r.drifting=false;r.turbo=0;
  }
  r.wallContact=true;
}
