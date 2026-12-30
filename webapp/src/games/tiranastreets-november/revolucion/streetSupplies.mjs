import { clearPath } from './arcadePhysics.mjs';
import { districts } from './cityWalk.mjs';

export const supplyLimits = {chalk:12, ink:16, flare:6};
export const careerLimits = {...supplyLimits, ink:32, flare:12};
const amount = {chalk:3, ink:4, flare:2};
const label = {chalk:'Guri', ink:'Gurë të vegjël', flare:'Flaka'};

// District-local pavement. Keep the entrance, first rally circle, stars,
// wearables, parking bays and the continuous central walking line clear.
// Later rows vary between streets without consuming any crowd random draws.
const spots = /** @type {const} */ ([
  ['chalk',-1.95,-4.9], ['flare',1.65,-9.55], ['ink',-2.7,-8.6],
  ['chalk',1.8,-12.7], ['chalk',-5.2,-16.9], ['flare',5.25,-18.3],
  ['ink',1.8,-21.2], ['chalk',-5.35,-24.1], ['flare',-1.7,-27.5],
  ['chalk',5.1,-30], ['ink',-5.2,-33.2], ['chalk',1.7,-36.8],
  ['flare',-5.1,-40.5], ['chalk',-1.8,-43.6], ['ink',5.25,-47.2],
  ['chalk',-5.15,-50.9], ['flare',1.75,-54.3], ['chalk',5.23,-57.8],
  ['ink',-1.65,-61.3], ['flare',5.1,-64.9], ['chalk',1.85,-68.2]
]);

export const supplySites = districts.map((_, district) =>
  spots.map(([kind,x,z], id) => ({
    kind,
    x: id > 5 && id < spots.length - 2 && (id + district) % 3 === 0 ? -x : x,
    z: id > 5 ? z + ((district * 3 + id) % 5 - 2) * .21 : z
  }))
);

// A run owns its inventory and claims. View changes and district joins
// never manufacture new items. A full pocket leaves the entire pile in place.
export function createSupplies() {
  return supplySites.map(row => row.map(site => amount[site.kind]));
}

export function collectSupplies(s, dt) {
  const t = s.tour;
  if (!(dt > 0) || !t?.supplies || t.walking || t.ride?.active >= 0 || s.outcome ||
      s.session.camera.kind === 'spectator' || s.contact.risk || s.duel.player.fall) return;
  const stock = s.duel.player.ammo, remaining = t.supplies[t.district];
  const limits = s.session?.config?.career ? careerLimits : supplyLimits;
  if (stock.chalk >= limits.chalk && stock.ink >= limits.ink && stock.flare >= limits.flare) return;
  const row = supplySites[t.district];
  for (let i = 0; i < row.length; i++) {
    const item = row[i], kind = item.kind;
    if (!remaining[i] || stock[kind] >= limits[kind] ||
        (s.player.x-item.x)**2 + (s.player.z-item.z)**2 > 1.15**2 ||
        !clearPath(s, s.player, item)) continue;
    const count = Math.min(remaining[i], limits[kind] - stock[kind]);
    stock[kind] += count;
    remaining[i] -= count;
    s.gearNotice = label[kind] + ' +' + count + '  ·  ' + stock[kind] + '/' + limits[kind];
    s.gearNoticeTime = 1.65;
    s.events.push('pickup');
    return;
  }
}
