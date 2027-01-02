import { windowPlan } from './shopWindows.mjs';
import { petroMarketSteps } from '../tirana-tabakeve/petroMarketRow.mjs';

// Interior layouts are original game art. Do not turn a name, a sign or a
// nearby POI into an assertion about what is inside a building.
const uses = new Map(
  Object.entries({
    cafe: 'cafe coffee',
    dining: 'restaurant food_court fast_food',
    bar: 'pub bar',
    bakery: 'bakery pastry confectionery chocolate',
    gelato: 'ice_cream',
    grocery: 'supermarket convenience grocery beverages variety_store',
    produce: 'greengrocer marketplace',
    deli: 'deli dairy cheese butcher seafood',
    pharmacy: 'pharmacy',
    cosmetics: 'chemist perfumery cosmetics beauty',
    barber: 'hairdresser barber',
    apparel: 'clothes fashion boutique baby_goods fashion_accessories tailor dry_cleaning laundry',
    footwear: 'shoes craft_shoemaker shoe_repair',
    florist: 'florist',
    tech: 'mobile_phone electronics computer camera video_games telecommunication craft_electronics_repair',
    books: 'books library stationery copyshop',
    jewellery: 'jewelry watches',
    workshop: 'hardware doityourself paint electrical appliance lighting',
    cycle: 'bicycle',
    automotive: 'car_parts tyres car',
    garage: 'car_repair motorcycle_repair',
    car_wash: 'car_wash',
    sports: 'sports fitness_centre sports_centre',
    home: 'furniture interior_decoration houseware bed retail gift art photo',
    lodging: 'hostel guest_house',
    clinic: 'clinic optician doctors dentist',
    finance: 'money_transfer bureau_de_change bank post_office',
    office: 'office travel_agency driving_school car_rental coworking_space language_school'
  }).flatMap(([kind, tags]) => tags.split(' ').map((tag) => [tag, kind]))
);

export function businessKind(site) {
  if (
    !site.buildingId ||
    site.facadeEntrance ||
    site.wallPlaque ||
    site.visualStyle ||
    site.placementMatch === 'estimated-adjacent-footprint'
  )
    return;
  const use = site.shop || site.kind;
  return uses.get(use) ?? (use?.startsWith('office_') ? 'office' : undefined);
}

// Only Career dresses these existing glass doors. Use the neutral reception
// window tile, subject to the same host and placement checks as entry.
export function careerWindowPlan(site, parts) {
  const kind = businessKind(site);
  if (kind === 'lodging') return windowPlan(site, parts, { tile: 11, flip: false });
  // The recessed wheel display is shared with mapped automotive shops.
  if (kind === 'garage') return windowPlan(site, parts, { tile: 11, flip: false, fitting: 5 });
  const plan = windowPlan(site, parts);
  // Keep the shared bakery display. Only mapped pastry shops get the cake
  // etching in the extra glass-atlas cell, never a guessed name or hours.
  if (kind === 'bakery' && (site.shop || site.kind) === 'pastry' && plan?.showcase === 2) {
    plan.etching = 16;
  }
  return plan;
}

// Transfer to a separate walkable room only on the pavement side of the
// actual rendered door. Local +Z faces out. Scale the 4 m Blender kit once.
export function businessDoor(site, plan, scale = 1) {
  const kind = businessKind(site);
  if (!kind) return;
  // The wash portal is a pair of posts with no glazed door. Its middle
  // opens onto the same pavement as the sill of a conventional shop.
  const wash = kind === 'car_wash';
  if (wash ? !(site.width > 2) : !plan || plan.panes.length < 2) return;
  const pane = wash ? { x: 0, z: 0.13 } : plan.panes.at(-1);
  const nx = Math.sin(site.yaw),
    nz = Math.cos(site.yaw);
  return {
    id: site.id,
    kind,
    trade: site.shop || site.kind,
    name: site.name?.trim() || '',
    street: site.street || '',
    x: site.x + pane.x * scale * nz + pane.z * nx,
    z: site.z - pane.x * scale * nx + pane.z * nz,
    nx,
    nz,
    ...(wash && { halfWidth: site.width * 0.42 })
  };
}

export function doorDistance(door, player) {
  const dx = player.x - door.x,
    dz = player.z - door.z;
  const out = dx * door.nx + dz * door.nz,
    across = dx * door.nz - dz * door.nx;
  if (!(out >= 0 && out <= 3.2 && Math.abs(across) <= (door.halfWidth ?? 1.45))) return Infinity;
  return dx * dx + dz * dz;
}

// The photographed stairwell is a dedicated model outside the ordinary
// window batches. The approach is at the pavement, above the lower landing.
export function unitTwoDoor(reviewed) {
  const bay = reviewed.find((b) => b.name === 'BYREKTORE' && b.buildingId === '651919189');
  if (!bay) return;
  const step = petroMarketSteps(bay).at(-1);
  if (step?.direction !== 'down') return;
  const nx = Math.sin(bay.yaw),
    nz = Math.cos(bay.yaw);
  return {
    id: 'user-byrektore-unit2',
    kind: 'bakery',
    trade: 'bakery',
    name: 'Byrektore',
    street: 'Rruga Petro Nini Luarasi',
    nx,
    nz,
    halfWidth: step.w / 2,
    x: bay.x + step.x * nz,
    z: bay.z - step.x * nx
  };
}
