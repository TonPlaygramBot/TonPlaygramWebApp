// One debit in the accepted contact path. The floating feedback and
// recovery layers must never independently charge the same contact.
export function debit(target,power,floor=0) {
  const absorbed = Math.min(target.armor, power);
  target.armor -= absorbed;
  const points = Math.min(Math.max(0,target.health-floor),power-absorbed);
  target.health -= points;
  return points;
}
