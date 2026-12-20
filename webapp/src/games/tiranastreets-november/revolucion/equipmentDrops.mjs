export const kitDropLimit=8;
export const kitReadyAge=.8;
export const kitPickupRadius=1.32;
// Shared belt coordinates in the uniform's local frame, in metres.
export const spraySocket={x:.204,y:1.01,z:.132};

// Item positions belong to the district. The book lives at the UI boundary
// so bots, replays and server-side tests never read or write browser storage.
/** @typedef {{id:number,x:number,z:number,age:number,yaw:number,spray:boolean}} KitDrop */
export function equipmentState() {
  return {next:0, drops:/** @type {KitDrop[]} */([]), pickup:/** @type {KitDrop|null} */(null)};
}

export function dropEquipment(s,a) {
  if (a.unit!=='fnsh' || a.equipmentDropped) return;
  const kit=s.session.crowd.kit;
  if (kit.drops.length>=kitDropLimit) kit.drops.shift();
  kit.drops.push({id:++kit.next,x:a.x,z:a.z,yaw:a.yaw,age:0,spray:true});
  a.equipmentDropped=true;
}

export function stepEquipment(s,dt,clearPath) {
  const u=s.session, kit=u.crowd.kit;
  if (!u.field || !(dt>0) || !kit.drops.length) return;
  const p=s.player;
  const eligible=!s.tour?.walking && !(s.tour?.ride?.active>=0) && !s.duel.practice &&
    !s.stagger && !s.contact.risk && !s.duel.player.fall && !s.duel.player.stun &&
    u.camera.kind!=='spectator' && u.camera.kind!=='overview' && !u.dash;
  let closest=-1, best=kitPickupRadius**2;
  for (let i=kit.drops.length-1;i>=0;i--) {
    const d=kit.drops[i];
    d.age+=dt;
    if (d.age>=75) {
      kit.drops.splice(i,1);
      if (closest>i) closest--;
      continue;
    }
    if (!eligible || d.age<kitReadyAge) continue;
    const distance=(p.x-d.x)**2+(p.z-d.z)**2;
    if (distance>best || !clearPath(s,{x:p.x,z:p.z,y:.38},{x:d.x,z:d.z,y:.14})) continue;
    closest=i;
    best=distance;
  }
  if (closest<0) return;
  const [item]=kit.drops.splice(closest,1);
  kit.pickup=item;
  s.events.push('objective');
  s.notice=item.spray ? 'FNSH · Mburojë, shkop dhe spërkatës' : 'FNSH · Mburojë dhe shkop';
  s.noticeTime=2.4;
}
