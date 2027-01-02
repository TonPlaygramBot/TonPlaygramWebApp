import type { BusinessDoor, BusinessKind } from '../../../tirana-street-life/businessDoor.mjs';
import type { BusinessRoom } from './BusinessRoom';
import { cafeCounter, cafeStyle, cafeTable, cafeWall, coffeeShelf } from './cafeFittings';
import { bakeryBadge, bakeryShelf, bakerySign, bakeryStyle, bakeryWall } from './bakeryFittings';
import { bakeCafeLight } from './cafeLight';
import { furnishGarage } from './garage';
import { furnishLobby } from './lodging';
import { furnishWash } from './washFittings';
import { tradeDisplay } from './tradeDisplays';
import { fitBackbar } from './shopBackbar';
import { localWelcome, fitLocalShop, localAccent, localTable, localBackdrop } from './localShop';

// The dialogue describes the simulated scene, never a real inventory or price.
export const trades: Record<BusinessKind, [string, string]> = {
  cafe: ['Kafene', 'Mirë se erdhe! Aparati i ekspresit është te banaku. Zgjidh një tavolinë.'],
  bar: ['Bar', 'Mirëmbrëma! Mund të ulesh te tavolina pranë dritares.'],
  dining: ['Restorant', 'Mirë se erdhe! Tavolinat janë gati për drekë.'],
  bakery: ['Furrë', 'Mirë se erdhe! Shiko tepsitë te banaku.'],
  gelato: ['Akullore', 'Cilën shije do të provoje? Shiko vitrinën e ftohtë.'],
  grocery: ['Ushqimore', 'Pijet i gjen pranë rafteve me ushqime.'],
  produce: ['Fruta dhe perime', 'Shiko arkat e frutave në të dyja anët.'],
  deli: ['Ushqimore', 'Produktet i kemi në vitrinën pranë banakut.'],
  pharmacy: ['Farmaci', 'Mirë se erdhe në farmaci. Si mund të të ndihmoj?'],
  cosmetics: ['Kozmetikë', 'Mund t’i shohësh flakonët në raftet anësore.'],
  barber: ['Sallon', 'Karrigia pranë pasqyrës është e lirë.'],
  apparel: ['Veshje', 'Hidh një sy te varëset. Cila ngjyrë të pëlqen?'],
  footwear: ['Këpucë', 'Shiko modelet në rafte. Çfarë numri mban?'],
  florist: ['Lule', 'Zgjidh ngjyrat për buqetën tënde.'],
  tech: ['Teknologji', 'Ekranet janë në ekspozim në të dyja anët.'],
  books: ['Libra', 'Shfleto raftet. Çfarë të pëlqen të lexosh?'],
  jewellery: ['Bizhuteri', 'Shiko unazat në vitrinë.'],
  workshop: ['Pajisje', 'Shiko pajisjet në raftet përgjatë murit.'],
  cycle: ['Biçikleta', 'Biçikletën në ekspozim e gjen pranë murit.'],
  car_wash: ['Lavazh', 'Mirë se erdhe! Prit pas vijës së verdhë derisa të mbarojmë shpëlarjen.'],
  garage: ['Autoservis', 'Po punoj te disku i frenave. Çfarë problemi ka makina?'],
  automotive: ['Automjete', 'Shiko gomat në ekspozim.'],
  sports: ['Sport', 'Topat i gjen në raftet e sallës.'],
  home: ['Shtëpi', 'Shiko këndin me ndenjëse pranë hyrjes.'],
  lodging: ['Recepsion', 'Mirë se erdhe! Mund të pushosh te divani pranë dritares.'],
  clinic: ['Recepsion', 'Mund të presësh te ndenjëset pranë hyrjes.'],
  finance: ['Sportel', 'Mirë se erdhe! Prit radhën pranë sportelit.'],
  office: ['Zyrë', 'Mirë se erdhe! Mund të ulesh në pritje.']
};

// A trade identifies a service, never the layout of an individual branch.
export function tradeWelcome(door: BusinessDoor): [string, string] {
  if (door.trade === 'motorcycle_repair')
    return ['Servis motorësh', 'Mirë se erdhe! Çfarë problemi ka motori?'];
  const welcome = localWelcome(door);
  if (welcome) return welcome;
  return tradeDisplay(door.trade)?.welcome ?? trades[door.kind];
}

const ink = 0x263036,
  brass = 0xc59954,
  light = 0xffe0a4,
  ivory = 0xf8f0dc;
const colours = [0x994935, 0x245052, 0x434c68, 0x785846, 0x515e38, 0x8a3837];
const stock = [0xe6c07b, 0xdc684b, 0x668391, 0xc4cfad, 0xd9b489, 0xf1e3c7, 0x51615d];
const halfPi = Math.PI / 2;
const shelfCount: Partial<Record<BusinessKind, number>> = {
  florist: 4,
  books: 24,
  tech: 6,
  sports: 6,
  jewellery: 8,
  produce: 8,
  cosmetics: 8
};

export function furnish(r: BusinessRoom, door: BusinessDoor, night: number) {
  const { kind } = door;
  if (kind === 'car_wash') return furnishWash(r, door.name, night);
  const optics = door.trade === 'optician';
  const travel = door.trade === 'travel_agency' || door.trade === 'office_travel_agent';
  const bakery = door.id === 'user-byrektore-unit2';
  const food = ['cafe', 'bar', 'dining', 'bakery', 'gelato'].includes(kind);
  const display = ['bakery', 'deli', 'gelato'].includes(kind);
  const service = ['clinic', 'finance', 'office', 'home'].includes(kind);
  const plan = tradeDisplay(door.trade);
  const bakeShop = bakeryStyle(door);
  // Counter, pendant and wall positions coincide with the café's light bake.
  if (bakeShop) r.setCafeLight(bakeCafeLight(night, 1.83, 1.83));
  const accent =
    localAccent(door) ??
    (bakeShop?.sign ? parseInt(bakeShop.sign.bg.slice(1), 16) : undefined) ??
    (bakery ? 0x842b27 : kind === 'pharmacy' ? 0x106b58 : colours[Math.floor(r.random() * colours.length)]);
  const cafe = cafeStyle(door, accent);
  const seating = cafe ?? bakeShop?.seating;
  const pick = () => stock[Math.floor(r.random() * stock.length)];
  const { box } = r;
  const part = r.part.bind(r);
  const wood = (x: number, y: number, z: number, w: number, h: number, d: number) =>
    part('wood', 0xffdfae, x, y, z, w, h, d);
  const lamp = (x: number, y: number, z: number, w: number, d: number) =>
    part('glow', light, x, y, z, w, 0.018, d);
  const round = (c: number, x: number, y: number, z: number, w: number, h: number) =>
    part('round', c, x, y, z, w, h, w);

  // Ground, dado, reveals, acoustic ceiling and warm recessed light strips.
  box(0x8a7e70, 0, -0.046, 0, 5.4, 0.08, 6.6);
  for (let i = -4; i <= 4; i++)
    for (let j = -5; j <= 5; j++) {
      const c =
        bakery && j >= 3 ? 0xba8063 : kind === 'bar' ? 0x8c7967 : kind === 'garage' ? 0x949d9f : cafe?.floor ?? 0xd7c9b2;
      part('stone', c - Math.floor(r.random() * 10) * 0x010101, i * 0.6, -0.01, j * 0.6, 0.596, 0.02, 0.596);
    }
  box(0xede3d5, 0, 3.17, 0, 5.44, 0.14, 6.66);
  part('wall', 0xe0d7c7, 0, 1.56, -3.35, 5.5, 3.12, 0.1);
  for (const side of [-1, 1]) {
    part('wall', cafe?.wall ?? 0xe9e2d3, side * 2.75, 1.56, 0, 0.1, 3.12, 6.64);
    if (bakery) {
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 15; j++)
          box(
            side > 0 ? accent : 0xc3c4c3,
            side * 2.68,
            0.155 + 0.31 * i,
            -3.08 + 0.44 * j,
            0.037,
            0.305,
            0.435
          );
    } else wood(side * 2.68, 0.56, 0, 0.04, 1.1, 6.6);
    box(ink, side * 2.65, 0.06, 0, 0.045, 0.12, 6.6);
    box(brass, side * 2.655, 1.14, 0, 0.04, 0.025, 6.6);
    box(ink, side * 2.36, 3.005, 0, 0.68, 0.17, 6.6);
    lamp(side * 2.06, 2.912, 0, 0.04, 6.58);
    for (const z of [-2.35, -0.3, 1.86]) {
      round(ink, side * 1.44, 3.065, z, 0.23, 0.07);
      lamp(side * 1.44, 3.025, z, 0.14, 0.14);
    }
    // A frosted shopfront towards the street. Keep the glass out of the
    // city depth buffer when the player looks back towards the door.
    part('glow', night > 0.55 ? 0x243949 : 0xc0d2d8, side * 1.35, 1.47, 3.34, 2.7, 3, 0.08);
    for (const x of [0.55, 1.7, 2.64]) box(ink, x * side, 1.5, 3.24, 0.065, 3, 0.08);
    for (const y of [0.17, 1.02, 2.54]) box(ink, 1.35 * side, y, 3.23, 2.7, 0.07, 0.1);
    part('metal', brass, side * 0.45, 1.11, 3.18, 0.032, 0.48, 0.04);
    r.footprint(side * 2.635, 0, 0.19, 6.5);
  }
  if (kind === 'garage') {
    furnishGarage(r, door);
    return r.build();
  }
  if (kind === 'lodging') {
    furnishLobby(r, door, plant);
    return r.build();
  }
  // Seam contact under the back counter and skirtings.
  part('shade', 0x2a1610, 0, 0.007, -1.225, 4.8, 0.001, 0.54);
  // Wall panels, a sign high enough to clear a standing attendant, and POS.
  const laminate = kind === 'pharmacy' || kind === 'tech' || kind === 'grocery';
  if (!localBackdrop(r, door)) {
    box(laminate ? 0xc5cec9 : 0x815538, 0, 1.49, -3.24, 3.08, 2.98, 0.1);
    if (laminate) {
      for (const side of [-1, 1])
        part('glow', 0xe4ffff, side * 1.455, 1.501, -3.171, 0.025, 2.96, 0.043);
    } else {
      for (let i = -13; i <= 13; i++) box(0x4d291d, i * 0.11, 1.48, -3.18, 0.014, 2.96, 0.018);
    }
    fitBackbar(r, kind, accent);
    box(ink, 0, 2.21, -3.12, 2.74, 0.52, 0.1);
    if (bakeShop?.sign) bakerySign(r, bakeShop.sign);
    else
      r.sign(bakery ? 'BYREKTORE' : door.name || tradeWelcome(door)[0], 0, 2.21, -3.064, 2.68, 0.46, bakery);
    lamp(0, 1.94, -3.12, 2.52, 0.042);
  }
  if (bakery) {
    // Louvered wall unit, dark right-hand tiled reveal, terracotta threshold.
    box(ivory, -2.47, 2.32, 0.3, 0.38, 0.56, 0.86);
    for (let j = 0; j < 11; j++) box(ink, -2.265, 2.1 + j * 0.04, 0.3, 0.031, 0.019, 0.59);
  }
  box(ink, 0, 0.48, -1.5, 4.56, 0.96, 0.52);
  if (laminate) {
    for (let i = -2; i <= 2; i++) {
      const x = i * 0.9;
      box(accent, x, 0.52, -1.22, 0.892, 0.79, 0.05);
      box(0xeeeae1, x, 0.478, -1.197, 0.892, 0.583, 0.026);
    }
    if (kind === 'pharmacy') {
      box(accent, 0, 0.478, -1.176, 0.428, 0.149, 0.025);
      box(accent, 0, 0.478, -1.172, 0.149, 0.428, 0.025);
    }
    box(0xe4e9e6, 0, 1, -1.5, 4.68, 0.09, 0.64);
  } else {
    const slats = bakeShop?.sign ? (bakeShop.bread ? 0x544d46 : 0x476265) : (cafe?.counter ?? accent);
    for (let i = -19; i <= 19; i++) box(slats, i * 0.115, 0.52, -1.22, 0.104, 0.79, 0.05);
    if (bakeShop) bakeryBadge(r, bakeShop, accent);
    box(brass, 0, 0.14, -1.19, 4.5, 0.028, 0.018);
    part('wood', ivory, 0, 1, -1.5, 4.68, 0.09, 0.64);
  }
  lamp(0, 0.947, -1.2, 4.48, 0.025);
  r.footprint(0, -1.5, 4.68, 0.64);
  const register = fitLocalShop(r, door) ? 1.76 : 0.83;
  registerStand(r, register, !service);
  if (cafe) cafeCounter(r, cafe, night);

  function plant(x: number, z: number, y: number, flowers = false) {
    round(0xb16951, x, y + 0.135, z, 0.31, 0.27);
    round(0x633d2c, x, y + 0.274, z, 0.275, 0.012);
    for (let j = 0; j < (flowers ? 6 : 10); j++) {
      const a = j * 2.4;
      const h = 0.22 + r.random() * 0.27;
      part(
        'fruit',
        j % 2 ? 0x496835 : 0x77905a,
        x + 0.09 * Math.cos(a),
        y + 0.32 + h * 0.36,
        z + 0.09 * Math.sin(a),
        0.088,
        h,
        0.046,
        0.5 * Math.sin(a),
        0,
        -0.5 * Math.cos(a)
      );
      if (flowers)
        part(
          'fruit',
          j % 3 ? 0xd76061 : 0xf5c383,
          x + 0.121 * Math.cos(a),
          y + 0.32 + h * 0.71,
          z + 0.121 * Math.sin(a),
          0.105,
          0.115,
          0.11
        );
    }
  }
  function chair(x: number, z: number, side: number, c: number) {
    for (const a of [-1, 1])
      for (const b of [-1, 1]) box(ink, x + a * 0.185, 0.22, z + b * 0.175, 0.035, 0.44, 0.035);
    box(c, x, 0.46, z, 0.46, 0.067, 0.438);
    for (const a of [-1, 1]) box(ink, x + 0.18 * a, 0.635, z + side * 0.2, 0.026, 0.37, 0.028);
    box(c, x, 0.788, z + side * 0.21, 0.45, 0.23, 0.042, -side * 0.11);
  }
  function bottle(x: number, y: number, z: number, c: number) {
    round(c, x, y + 0.122, z, 0.094, 0.244);
    round(c, x, y + 0.27, z, 0.046, 0.08);
    round(brass, x, y + 0.315, z, 0.047, 0.023);
    // Face labels into the shop instead of wrapping a second cylinder around
    // each bottle. Reuse the box batch already drawn for product packaging.
    if (z < -2.8) box(ivory, x, y + 0.13, z + 0.046, 0.065, 0.069, 0.009);
    else box(ivory, x - Math.sign(x) * 0.046, y + 0.13, z, 0.009, 0.069, 0.065);
  }
  const kit = { r, accent, pick, round };
  if (plan?.counter) {
    plan.counter(kit);
  } else if (display) {
    r.contact(-1.29, 1.045, -1.46, 1.5, 0.421);
    box(ink, -1.29, 1.083, -1.46, 1.73, 0.07, 0.53);
    part('glass', 0xaddae2, -1.29, 1.281, -1.461, 1.72, 0.36, 0.527);
    for (const x of [-2.14, -0.44])
      for (const z of [-1.72, -1.2]) box(brass, x, 1.289, z, 0.023, 0.356, 0.023);
    for (const y of [1.286, 1.464]) {
      box(ink, -1.29, y, -1.46, 1.74, 0.024, 0.54);
      lamp(-1.29, y - 0.024, -1.24, 1.65, 0.04);
      for (let j = 0; j < 6; j++) {
        const x = (bakeShop ? -1.99 : -2) + j * 0.28;
        if (bakeShop) {
          const top = y - 0.145;
          const bottom = y < 1.4 ? 1.118 : 1.298;
          box(0xc0b5a4, x, (top + bottom) / 2, -1.46, 0.257, top - bottom, 0.413);
          r.contact(x, top, -1.46, 0.181, 0.303);
          box(brass, x, y, -1.187, 0.255, 0.009, 0.007);
        } else box(0xc3c1b5, x, y - 0.154, -1.46, 0.257, 0.018, 0.413);
        for (const z of [-1.56, -1.36]) {
          if (bakery) {
            // Cut portions on two trays. Light edges between the baked layers.
            box(0xe6a955, x, y - 0.108, z, 0.226, 0.07, 0.164);
            box(0xf8cf80, x, y - 0.103, z, 0.229, 0.014, 0.168);
            box(j % 2 ? 0xbc6421 : 0xd58331, x, y - 0.064, z, 0.232, 0.02, 0.168);
            box(0x8e4a24, x, y - 0.053, z, 0.007, 0.002, 0.244, 0, 0.86);
          } else if (plan?.tray) {
            plan.tray(kit, x, y, z, j);
          } else if (kind === 'bakery') {
            part('fruit', j % 2 ? 0xe5ae57 : 0xd48938, x, y - 0.086, z, 0.237, 0.105, 0.161);
            for (const dx of [-0.056, 0, 0.056])
              box(0xf8cf80, x + dx, y - 0.042, z, 0.011, 0.017, 0.078, 0, 0.34);
          } else part('fruit', kind === 'gelato' ? pick() : 0xc87a60, x, y - 0.086, z, 0.237, 0.105, 0.176);
        }
      }
    }
  }
  for (const side of [-1, 1]) {
    plant(side * 2.09, 2.78, 0, kind === 'florist');
    r.footprint(side * 2.09, 2.78, 0.48, 0.48);
    for (const y of [0.95, 1.45, 1.95, 2.45]) {
      wood(side * 2.035, y, -3.076, 0.91, 0.047, 0.37);
      lamp(side * 2.035, y - 0.035, -2.925, 0.83, 0.029);
      if (y < 2.4) r.contact(side * 2.035, y + 0.0235, -3.05, 0.613, 0.18);
      if (y < 2.4 && cafe) coffeeShelf(r, cafe, side * 2.035, y);
      else if (y < 2.4 && bakeShop) bakeryShelf(r, bakeShop, side * 2.035, y + 0.0235, accent);
      else if (y < 2.4)
        for (let j = -2; j <= 2; j++) {
          if (kind === 'bar') bottle(side * 2.035 + j * 0.155, y + 0.03, -3.052, pick());
          else if (food) {
            const c = pick();
            round(c, side * 2.035 + j * 0.155, y + 0.152, -3.052, 0.116, 0.256);
            round(brass, side * 2.035 + j * 0.155, y + 0.284, -3.052, 0.123, 0.024);
            if (bakery) round(ivory, side * 2.035 + j * 0.155, y + 0.151, -3.052, 0.118, 0.084);
            else box(ivory, side * 2.035 + j * 0.155, y + 0.151, -2.995, 0.084, 0.084, 0.012);
          } else {
            box(pick(), side * 2.035 + j * 0.155, y + 0.155, -3.052, 0.126, 0.25, 0.185);
            box(ivory, side * 2.035 + j * 0.155, y + 0.135, -2.955, 0.084, 0.081, 0.01);
          }
        }
    }
    const sideDisplay = side < 0 ? plan?.left : plan?.right;
    if (sideDisplay) {
      sideDisplay(kit, side);
      continue;
    }
    if (travel || optics) {
      const frame = travel ? 0x365456 : 0x99b4bd;
      for (const dz of [-0.38, 0.82, 2.02]) {
        box(ink, side * 2.654, 1.932, dz, 0.076, 1.1, 0.918);
        box(frame, side * 2.602, 1.932, dz, 0.038, 0.998, 0.828);
        if (optics) {
          for (const dy of [-0.284, 0, 0.284]) lamp(side * 2.574, 1.93 + dy, dz, 0.024, 0.742);
        } else {
          part('fruit', light, side * 2.566, 2.155, dz - 0.112, 0.021, 0.227, 0.227);
          for (let i = 0; i < 4; i++)
            box(
              pick(),
              side * (2.56 - i * 0.012),
              1.674,
              dz - 0.247 + i * 0.161,
              0.01,
              0.166 + r.random() * 0.323,
              0.169
            );
        }
      }
    }
    if (food || service || kind === 'barber') {
      for (const z of [0, 1.715]) {
        const x = seating ? cafeTable(r, seating, side, z) : side * 1.83;
        if (kind === 'barber') {
          box(ink, side * 2.614, 1.62, z, 0.08, 1.84, 1.12);
          box(0x9aafb2, side * 2.562, 1.62, z, 0.036, 1.74, 1);
          for (const dz of [-0.535, 0.535])
            part('glow', ivory, side * 2.548, 1.62, z + dz, 0.042, 1.78, 0.03);
          round(ink, x, 0.044, z, 0.56, 0.087);
          round(0x9a9386, x, 0.325, z, 0.18, 0.56);
          box(ink, x, 0.605, z, 0.661, 0.164, 0.698);
          box(accent, x - side * 0.29, 0.925, z, 0.15, 0.616, 0.7);
          for (const dz of [-0.34, 0.34]) box(ink, x, 0.784, z + dz, 0.6, 0.155, 0.097);
          r.footprint(x, z, 1, 0.97);
        } else if (service) {
          box(ink, x, 0.216, z, 0.64, 0.388, 1.35);
          box(accent, x, 0.454, z, 0.72, 0.13, 1.44);
          box(accent, x + side * 0.297, 0.77, z, 0.159, 0.665, 1.44, 0, 0, -side * 0.08);
          for (const dz of [-0.67, 0.67]) wood(x, 0.534, z + dz, 0.67, 0.268, 0.09);
          r.footprint(x, z, 0.75, 1.47);
        } else {
          if (!seating) part('wood', localTable(door) ?? 0xffdfae, x, 0.762, z, 0.892, 0.062, 0.698);
          round(ink, x, 0.371, z, 0.088, 0.736);
          round(ink, x, 0.025, z, 0.44, 0.047);
          for (const dir of [-1, 1]) {
            if (!seating) chair(x, z + dir * 0.577, dir, bakery ? 0xe8b237 : accent);
            placeSetting(r, kind, x, z + dir * 0.175, dir);
          }
          // Folded napkins between the place settings, next to the wall.
          const holder = x + side * (cafe?.ref === 'harli' ? 0.222 : 0.332);
          r.contact(holder, 0.793, z, 0.132, 0.213);
          box(ink, holder, 0.849, z, 0.117, 0.112, 0.181);
          box(brass, holder, 0.892, z, 0.12, 0.017, 0.184);
          for (const dir of [-1, 1])
            box(ivory, holder + dir * 0.019, 0.927, z, 0.018, 0.069, 0.142, 0, 0, -dir * 0.248);
          if (!seating) r.footprint(x, z, 0.945, 1.645);
          box(ink, x, 2.812, z, 0.015, 0.545, 0.015);
          round(cafe?.shade ?? accent, x, 2.454, z, 0.381, 0.217);
          round(brass, x, 2.345, z, 0.386, 0.022);
          round(light, x, 2.323, z, 0.326, 0.03);
        }
      }
      if (cafe) cafeWall(r, cafe, side, night);
      else if (bakeShop) bakeryWall(r, bakeShop, side, accent);
      else if (food && !bakery) {
        box(ink, side * 2.642, 1.858, 0.857, 0.074, 1.088, 2.827);
        for (let j = 0; j < 10; j++) box(accent, side * 2.598, 1.858, -0.462 + j * 0.29, 0.03, 0.935, 0.254);
      }
    } else if (kind === 'cycle' || kind === 'automotive') {
      for (const z of [0.05, 1.795]) {
        const x = side * 2.073;
        for (const dz of [-0.527, 0.527]) {
          part('ring', ink, x, 0.345, z + dz, 0.69, 0.69, kind === 'cycle' ? 0.224 : 0.892, 0, halfPi);
          for (let i = 0; i < 6; i++)
            part('metal', ivory, x, 0.345, z + dz, 0.017, 0.55, 0.014, (i * Math.PI) / 6);
        }
        if (kind === 'cycle') {
          for (const dir of [-1, 1]) {
            box(accent, x, 0.577, z + dir * 0.271, 0.054, 0.707, 0.054, -dir * 0.87);
            box(ink, x, 0.741, z + dir * 0.214, 0.035, 0.618, 0.036, -dir * 0.266);
            box(ink, x, 1.036, z + dir * 0.146, dir < 0 ? 0.394 : 0.144, 0.059, 0.172);
          }
          box(accent, x, 0.365, z, 0.043, 0.044, 1.036);
        }
        r.footprint(x, z, 0.87, 1.742);
      }
    } else fitAisle(side);
  }

  function fitAisle(side: number) {
    const x = side * 2.312;
    const count = door.trade === 'beverages' ? 8 : (shelfCount[kind] ?? 12);
    const levels =
      kind === 'apparel' || kind === 'florist' ? [0.18, 1.26, 2.34] : [0.232, 0.75, 1.268, 1.786, 2.304];
    box(accent, side * 2.618, 1.295, 0.778, 0.07, 2.55, 3.474);
    r.footprint(x, 0.778, 0.681, 3.52);
    for (const dz of [-0.96, 0.771, 2.516]) wood(x, 1.278, dz, 0.64, 2.549, 0.043);
    for (const y of levels) {
      wood(x, y, 0.778, 0.648, 0.046, 3.516);
      lamp(side * 2.023, y - 0.03, 0.778, 0.027, 3.382);
      if (y > 2.2) continue;
      if (kind !== 'apparel') {
        for (const dz of [-0.09, 1.642]) r.contact(x, y + 0.023, dz, 0.312, 1.25);
      }
      if (kind === 'grocery' || kind === 'pharmacy' || kind === 'produce') {
        // Stock cards clip over the lip of the shelf, below the products.
        box(ink, side * 1.984, y, 0.778, 0.017, 0.048, 3.462);
        for (let i = 0; i < 4; i++) {
          const dz = -0.936 + (i + 0.5) * 0.8535;
          box(ivory, side * 1.971, y, dz, 0.013, 0.079, 0.201);
          box(kind === 'pharmacy' ? accent : brass, side * 1.962, y, dz, 0.009, 0.026, 0.158);
        }
      }
      if (kind === 'apparel') {
        // Run the rail through the hanging hooks, clear of the upper shelf.
        part('metal', brass, x, y + 0.995, 0.778, 0.025, 0.025, 3.44);
      }
      for (let i = 0; i < count; i++) {
        const z = -0.936 + ((i + 0.5) * 3.414) / count;
        const color = pick();
        const h = 0.23 + r.random() * 0.154;
        const top = y + 0.023;
        switch (kind) {
          case 'apparel':
            box(color, x, top + 0.56, z, 0.412, 0.702, 0.103);
            for (const a of [-1, 1])
              box(color, x + a * 0.235, top + 0.731, z, 0.126, 0.35, 0.097, 0, 0, a * 0.37);
            // A hook lies in the XY plane around the Z-axis rail.
            part('ring', brass, x, top + 0.948, z, 0.097, 0.099, 0.12);
            box(ivory, x - side * 0.211, top + 0.43, z, 0.011, 0.072, 0.05);
            break;
          case 'sports':
            part('fruit', color, x, top + 0.2, z, 0.398, 0.398, 0.398);
            break;
          case 'florist':
            plant(x, z, top, true);
            break;
          case 'footwear':
            part('fruit', color, x - side * 0.026, top + 0.083, z, 0.354, 0.113, 0.156);
            box(color, x + side * 0.109, top + 0.108, z, 0.117, 0.126, 0.142);
            box(ivory, x, top + 0.019, z, 0.414, 0.038, 0.164);
            break;
          case 'tech': {
            box(ink, x, top + 0.195, z, 0.06, 0.287, 0.417, 0, 0, -side * 0.12);
            const screen = [0x34506a, 0x3f787e, 0x734975][Math.floor(i / 2)];
            r.part('glow', screen, x - side * 0.035, top + 0.199, z, 0.012, 0.25, 0.371, 0, 0, -side * 0.12);
            box(ink, x - side * 0.058, top + 0.091, z, 0.009, 0.031, 0.372, 0, 0, -side * 0.12);
            for (let j = -1; j <= 1; j++)
              box(
                j ? ivory : color,
                x - side * 0.064,
                top + 0.093,
                z + j * 0.033,
                0.008,
                0.017,
                0.018,
                0,
                0,
                -side * 0.12
              );
            box(ink, x, top + 0.029, z, 0.197, 0.058, 0.202);
            break;
          }
          case 'produce':
            box(0x64452b, x, top + 0.066, z, 0.515, 0.131, 0.257);
            for (const v of [-0.148, 0, 0.148])
              part('fruit', i % 2 ? 0xd25029 : 0x97b55e, x + v, top + 0.162, z, 0.135, 0.141, 0.152);
            break;
          case 'cosmetics':
          case 'grocery':
            if (kind === 'cosmetics' || door.trade === 'beverages' || i % 2) {
              bottle(x, top, z, color);
              break;
            }
            // A folded box with a crimped top and printed panel.
            box(color, x, top + h / 2, z, 0.253, h, 0.194);
            box(ivory, x, top + h, z, 0.257, 0.02, 0.198);
            box(ivory, x - side * 0.13, top + h * 0.54, z, 0.009, 0.135, 0.166);
            box(color, x - side * 0.136, top + h * 0.6, z, 0.009, 0.034, 0.124);
            break;
          case 'pharmacy': {
            const band = [0x238070, 0x358094, 0xc5833c, 0x6576a9][Math.floor(i / 3)];
            const boxHeight = 0.183 + (Math.floor(i / 3) % 2) * 0.11;
            const px = x - side * 0.158;
            box(ivory, x, top + boxHeight / 2, z, 0.31, boxHeight, 0.213);
            box(band, px, top + boxHeight * 0.666, z, 0.011, 0.063, 0.212);
            box(0x5b6463, px, top + 0.044, z, 0.009, 0.016, 0.116);
            break;
          }
          case 'books':
          case 'workshop':
          case 'deli': {
            const width = kind === 'books' ? 0.113 : 0.217;
            box(color, x, top + h / 2, z, 0.294, h, width);
            box(
              ivory,
              x - side * 0.149,
              top + h * 0.632,
              z,
              0.009,
              0.048,
              width * 0.88
            );
            break;
          }
          case 'jewellery':
            box(ink, x, top + 0.039, z, 0.25, 0.07, 0.205);
            part('ring', brass, x, top + 0.129, z, 0.138, 0.138, 0.124, 0, halfPi);
            break;
        }
      }
    }
  }
  r.build();
}

function placeSetting(r: BusinessRoom, kind: BusinessKind, x: number, z: number, dir: number) {
  const { box } = r;
  const d = kind === 'dining' ? 0.264 : 0.153;
  r.contact(x, 0.793, z, d * 0.9, d * 0.9);
  r.part('round', kind === 'bar' ? 0x683c24 : ivory, x, 0.803, z, d, 0.02, d);
  if (kind === 'dining') {
    const fork = x + dir * 0.201;
    r.part('round', 0xe8d8bf, x, 0.814, z, 0.21, 0.005, 0.21);
    box(ivory, fork, 0.797, z, 0.098, 0.008, 0.211);
    for (const dx of [-0.022, 0.022])
      r.part('metal', 0xc6ccc9, fork + dx, 0.805, z, 0.013, 0.008, 0.166);
    r.part('metal', 0xc6ccc9, fork + 0.022, 0.806, z - dir * 0.058, 0.029, 0.008, 0.086);
    return;
  }
  if (kind === 'gelato') {
    r.part('round', 0x548a8f, x, 0.864, z, 0.125, 0.102, 0.125);
    for (const dx of [-0.029, 0.029])
      r.part('fruit', dx < 0 ? 0xf1a8a4 : 0xffe1a4, x + dx, 0.925, z, 0.071, 0.068, 0.077);
    box(ivory, x + dir * 0.048, 0.966, z, 0.012, 0.117, 0.015, 0, 0, -dir * 0.384);
    return;
  }
  if (kind === 'bar') {
    r.part('round', dir < 0 ? 0xb06620 : 0x8a4326, x, 0.905, z, 0.094, 0.184, 0.094);
    r.part('round', ivory, x, 1.007, z, 0.095, 0.02, 0.095);
    return;
  }
  r.part('round', ivory, x, 0.858, z, 0.097, 0.09, 0.097);
  r.part('round', 0x643411, x, 0.904, z, 0.084, 0.004, 0.084);
  r.part('fruit', 0xe0b784, x, 0.907, z, 0.052, 0.005, 0.042);
  if (kind === 'cafe') {
    r.part('ring', ivory, x - dir * 0.06, 0.865, z, 0.057, 0.063, 0.06);
  } else {
    // Other food rooms only need the existing box batch for a square grip.
    for (const y of [0.846, 0.888]) box(ivory, x - dir * 0.062, y, z, 0.042, 0.011, 0.016);
    box(ivory, x - dir * 0.078, 0.867, z, 0.01, 0.046, 0.016);
  }
}

function registerStand(r: BusinessRoom, x: number, reader: boolean) {
  const { box } = r;
  r.contact(x, 1.045, -1.44, 0.33, 0.211);
  box(ink, x, 1.056, -1.44, 0.326, 0.022, 0.195);
  box(ink, x, 1.15, -1.44, 0.095, 0.182, 0.1);
  box(ink, x, 1.306, -1.43, 0.49, 0.29, 0.049, -0.18);
  box(0x616563, x, 1.28, -1.398, 0.07, 0.035, 0.01, -0.18);
  for (const dx of [-0.131, 0.131])
    for (let j = 0; j < 4; j++)
      box(0x101617, x + dx, 1.324 + 0.015 * j, -1.407 - j * 0.0027, 0.093, 0.007, 0.006, -0.18);
  if (!reader) return;
  // Tilt the keypad and customer display together around the reader's base.
  const px = x + 0.398;
  r.contact(px, 1.045, -1.38, 0.153, 0.198);
  box(0x151b22, px, 1.083, -1.387, 0.139, 0.076, 0.161);
  box(ink, px, 1.146, -1.346, 0.147, 0.206, 0.048, -0.55);
  r.part('glow', 0x94d2cb, px, 1.21, -1.354, 0.112, 0.062, 0.008, -0.55);
  for (let i = 0; i < 4; i++) {
    const dy = 0.006 - i * 0.025;
    for (let j = 0; j < 3; j++)
      box(
        i < 3 ? ivory : [0xc03626, 0xe0b649, 0x2c9d73][j],
        px + (j - 1) * 0.037,
        1.161 + dy * Math.cos(0.55),
        -1.322 - dy * Math.sin(0.55),
        0.029,
        0.018,
        0.009,
        -0.55
      );
  }
}
