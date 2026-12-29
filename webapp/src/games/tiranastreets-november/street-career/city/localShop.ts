import type { BusinessDoor } from '../../../tirana-street-life/businessDoor.mjs';
import { collectionColour, collectionCounter, collectionWall, isCollection } from './shopCollections';
import type { BusinessRoom } from './BusinessRoom';

// These are visual cues, not floor-plan surveys. See docs/tirana-business-185.
// Use a chain's products only for matching trades. A clothing store in the
// archive also happens to be named Mon Cheri.
export function shopReference({ id, name, kind, trade: doorTrade }: BusinessDoor) {
  if (kind === 'grocery' && doorTrade === 'supermarket') {
    if (/^spar$/i.test(name)) return 'spar';
    if (/^big market$/i.test(name)) return 'big';
    if (/^conad$/i.test(name)) return 'conad';
    if (id === 'node/8833033917' && /^kmy$/i.test(name)) return 'kmy';
  }
  if (kind === 'finance' && doorTrade === 'money_transfer' && /^western union$/i.test(name)) return 'western';
  if (kind === 'cafe') {
    if (doorTrade === 'cafe' && /^mulliri(?: (?:i )?vjet[ëe]r)?$/i.test(name)) return 'mulliri';
    if (/^mon ch[eé]ri(?: (?:coffee|caffee) shop)?$/i.test(name)) return 'mon';
    if (/^sophie(?: caffe(?: (?:&|and) snacks)?)?$/i.test(name)) return 'sophie';
    if (id === 'node/4602176085' && name === 'Harli Kafe') return 'harli20';
    if (id === 'node/10101347122' && name === 'Harli') return 'harli';
  }
  if (kind === 'tech') {
    if (doorTrade === 'telecommunication' && /^digicom$/i.test(name)) return 'digicom';
    if (['telecommunication', 'electronics', 'mobile_phone'].includes(doorTrade) && /^digitalb$/i.test(name))
      return 'digitalb';
    if (doorTrade === 'electronics' && name === 'Neptun') return 'appliances';
    if (
      (doorTrade === 'mobile_phone' || doorTrade === 'telecommunication') &&
      (name === 'Vodafone' || name === 'One')
    )
      return 'sim';
  }
  if (kind === 'office' && id === 'commercial-frontage/node/11180620474' && name === 'Choose Balkans')
    return 'tours';
  if (
    kind === 'sports' &&
    id === 'commercial-frontage/node/7890561600' &&
    name === 'Rock Tirana Climbing Gym'
  )
    return 'rock';
  if (kind === 'bakery') {
    if (id === 'commercial-frontage/node/6841201387' && name === 'Pastiçeri Reka') return 'reka';
    if (id === 'node/6898137785' && name === 'Papa’s bakery') return 'papa';
  }
  if (kind === 'dining') {
    if (id === 'commercial-frontage/node/11965378992' && name === 'KungFu Noodle Bar') return 'kung';
    if (id === 'node/2751711280' && name === 'Stephen Center B&B') return 'stephen';
    if (id === 'node/11160371209' && name === 'Morsi') return 'morsi';
  }
}

export function localTable(door: BusinessDoor) {
  switch (shopReference(door)) {
    case 'harli20':
    case 'harli':
      return 0xffebcc;
    case 'stephen':
    case 'kung':
      return 0xfff7ed;
  }
}

export function localAccent(door: BusinessDoor) {
  const ref = shopReference(door);
  if (isCollection(ref)) return collectionColour(ref);
  switch (ref) {
    case 'mon':
      return 0x743929;
    case 'harli':
      return 0x163f75;
    case 'harli20':
      return 0x70858d;
    case 'stephen':
      return 0x68b8ab;
    case 'papa':
      return 0x699e89;
    case 'sophie':
      return 0x721834;
  }
}

// One graphic in the existing shop sign slot. No online images, ratings,
// prices or extra font downloads. Text is generated only when entering.
export function localBackdrop(r: BusinessRoom, door: BusinessDoor) {
  const reference = shopReference(door);
  const { box } = r;
  if (isCollection(reference)) {
    collectionWall(r, reference);
    return true;
  }
  if (reference === 'mon') {
    box(0xb75125, 0, 1.52, -3.24, 3.12, 3.03, 0.11);
    box(0x211b20, 0, 2.34, -3.14, 3.04, 0.78, 0.08);
    box(0x17191f, 0, 1.48, -3.055, 3.02, 0.045, 0.38);
    for (let i = -8; i <= 8; i++) {
      const x = i * 0.17,
        red = Math.abs(i) > 2;
      box(red ? 0xbd162c : 0xf2ebc7, x, 1.69, -3.04, 0.154, 0.37, 0.184);
      box(red ? 0xffe3a8 : 0x376748, x, 1.67, -2.941, 0.117, 0.09, 0.02);
      box(0x482525, x, 1.86, -2.95, 0.15, 0.018, 0.017);
    }
    r.panel(0, 2.34, -3.094, 2.96, 0.71, 192, (ctx) => {
      ctx.fillStyle = '#2a1016';
      ctx.fillRect(0, 0, 768, 192);
      ctx.textAlign = 'center';
      for (const [i, label] of ['KAFE', 'MON CHÉRI', 'ËMBËLSIRA'].entries()) {
        const x = i * 256;
        ctx.fillStyle = '#a20727';
        ctx.fillRect(x + 3, 2, 250, 188);
        ctx.fillStyle = '#fff1dc';
        ctx.font = 'bold 30px system-ui';
        ctx.fillText(label, x + 128, 49, 230);
        for (let k = 0; k < 5; k++) {
          ctx.fillRect(x + 28, 74 + k * 20, 114 + (((i + k) * 31) % 45), 5);
          ctx.fillRect(x + 205, 74 + k * 20, 21, 5);
        }
      }
    });
    for (const x of [-1.16, 1.16]) {
      box(0x1d1a1c, x, 2.893, -1.48, 0.018, 0.411, 0.018);
      r.part('round', 0x242027, x, 2.56, -1.48, 0.329, 0.27, 0.329);
      r.part('glow', 0xffecbd, x, 2.42, -1.48, 0.205, 0.014, 0.205);
    }
    return true;
  }
  if (reference === 'harli20') {
    box(0xaca698, 0, 1.5, -3.24, 3.09, 3, 0.1);
    for (let i = -3; i <= 3; i++) box(0xa96d42, i * 0.49, 1.56, -3.058, 0.041, 0.99, 0.26);
    for (let i = 0; i < 3; i++) box(0xd09964, 0, 1.08 + i * 0.473, -3.058, 2.98, 0.046, 0.26);
    for (let i = 0; i < 12; i++) {
      const x = ((i % 6) - 2.5) * 0.49,
        y = 1.245 + Math.floor(i / 6) * 0.473;
      r.part('round', i % 2 ? 0xa96630 : 0x744a2c, x, y, -3.049, 0.205, 0.28, 0.205);
      r.part('round', 0x2b2422, x, y + 0.158, -3.049, 0.212, 0.035, 0.212);
    }
    r.sign(door.name, 0, 2.34, -3.045, 3.06, 0.5);
    return true;
  }
  if (reference === 'harli') {
    // Recessed blue arches beneath the copper grid and light strips.
    box(0x14305a, 0, 1.52, -3.23, 3.07, 3.04, 0.12);
    for (const x of [-0.97, 0, 0.97]) {
      for (let i = 0; i < 12; i++) {
        const a = ((i + 0.5) * Math.PI) / 12;
        box(
          0xd69b51,
          x + 0.429 * Math.cos(a),
          2.29 + 0.429 * Math.sin(a),
          -3.125,
          0.115,
          0.035,
          0.04,
          0,
          0,
          a - Math.PI / 2
        );
      }
      for (const side of [-1, 1]) box(0xc79d56, x + 0.429 * side, 1.55, -3.125, 0.035, 1.48, 0.04);
      for (const y of [1.1, 1.49, 1.88]) {
        box(0x7c502c, x, y, -3.04, 0.824, 0.04, 0.23);
        r.part('glow', 0xffd493, x, y - 0.031, -2.94, 0.77, 0.015, 0.024);
      }
    }
    r.sign(door.name, 0, 2.19, -3.03, 1.21, 0.32);
    for (const z of [-1.87, -0.82]) {
      for (let j = -9; j <= 9; j++) box(0xb17144, j * 0.152, 2.831, z, 0.014, 0.32, 0.014);
      for (const y of [2.67, 2.83, 2.99]) box(0xcf8650, 0, y, z, 2.86, 0.019, 0.024);
      r.part('glow', 0xffe4b5, 0, 2.646, z, 2.79, 0.022, 0.034);
    }
    for (const x of [-1.4, 1.4]) box(0xbc7544, x, 2.67, -1.345, 0.022, 0.027, 1.05);
    return true;
  }
  if (reference === 'rock') {
    // The reception wall is a sample of holds, not a new climbable obstacle.
    box(0x58666b, 0, 1.51, -3.22, 3.07, 3, 0.119);
    for (let i = -4; i <= 4; i++)
      for (let k = 0; k < 4; k++) {
        const y = 1.01 + k * 0.48 + (i % 2) * 0.16;
        if (y > 1.86 && y < 2.56) continue;
        r.part(
          'fruit',
          [0xeb8854, 0xd7ce55, 0x73b0ba][(i + 4 + k) % 3],
          i * 0.32,
          y,
          -3.105,
          0.24,
          0.108,
          0.18,
          0,
          0,
          Math.sin(i * 2 + k)
        );
      }
    r.sign(door.name, 0, 2.21, -3.041, 2.7, 0.42);
    return true;
  }
  return false;
}

export function fitLocalShop(r: BusinessRoom, door: BusinessDoor) {
  const reference = shopReference(door);
  if (isCollection(reference)) {
    collectionCounter(r, reference);
    return true;
  }
  // Reserve the readable space next to the attendant for the featured
  // item. The register moves to the far end only in rooms using it.
  if (!reference || ['harli', 'harli20', 'rock', 'papa'].includes(reference)) return false;
  const { box } = r;
  const disc = (color: number, x: number, y: number, z: number, w: number, h: number) =>
    r.part('round', color, x, y, z, w, h, w);
  const white = 0xfff4dc,
    cocoa = 0x542414;
  if (reference === 'appliances') {
    // Compact dehumidifier with grille, inspection slot and control pad.
    box(0xe8e9e4, 0.66, 1.3, -1.5, 0.388, 0.51, 0.275);
    box(0x546779, 0.66, 1.199, -1.359, 0.056, 0.19, 0.013);
    box(0x40494f, 0.66, 1.56, -1.48, 0.2, 0.018, 0.07);
    for (let i = 0; i < 7; i++) box(0x495158, 0.66, 1.36 + 0.024 * i, -1.359, 0.311, 0.01, 0.01);
  }
  if (reference === 'sim') {
    // Service display only. No offer, price, external link or transaction.
    box(0x333a40, 0.69, 1.066, -1.43, 0.73, 0.042, 0.26);
    for (const x of [0.49, 0.68, 0.87]) {
      box(white, x, 1.22, -1.5, 0.165, 0.27, 0.024);
      box(0xd1b15a, x, 1.181, -1.485, 0.067, 0.054, 0.012);
      for (const j of [-1, 1]) box(cocoa, x + 0.011 * j, 1.181, -1.477, 0.003, 0.051, 0.004);
    }
    r.panel(0.68, 1.285, -1.482, 0.54, 0.089, 128, (ctx) => {
      ctx.fillStyle = '#16293c';
      ctx.fillRect(0, 0, 768, 128);
      ctx.fillStyle = 'white';
      ctx.font = 'bold 81px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText('SIM · Turist', 384, 93, 715);
    });
  }
  if (reference === 'mon' || reference === 'sophie') {
    const red = reference === 'mon';
    for (const x of [0.5, 0.72, 0.94]) {
      const z = x === 0.72 ? -1.51 : -1.33;
      disc(white, x, 1.12, z, 0.104, 0.15);
      disc(red ? 0xe14826 : 0x711330, x, 1.14, z, 0.112, 0.082);
      r.part('fruit', white, x, 1.14, z + 0.055, 0.046, 0.046, 0.01);
      disc(red ? white : 0x201d1e, x, 1.2, z, 0.124, 0.017);
      if (red) {
        for (let i = 0; i < 5; i++)
          r.part(
            'fruit',
            white,
            x + 0.029 * Math.sin(i * 1.2566),
            1.22,
            z + 0.029 * Math.cos(i * 1.2566),
            0.054,
            0.053,
            0.052
          );
        r.part('fruit', 0xee8f74, x, 1.24, z, 0.036, 0.027, 0.033);
      } else disc(0x211c1e, x, 1.219, z, 0.11, 0.023);
    }
  }
  if (reference === 'kung' || reference === 'morsi') {
    const noodles = reference === 'kung';
    for (const x of [0.49, 0.87]) {
      const z = -1.48;
      disc(noodles ? 0x6c6765 : white, x, 1.086, z, 0.226, 0.082);
      disc(noodles ? 0x282223 : white, x, 1.131, z, 0.279, 0.022);
      disc(noodles ? 0xe19c48 : 0x597437, x, 1.145, z, 0.238, 0.013);
      if (noodles && x < 0.68) {
        for (let i = 0; i < 6; i++)
          box(
            0xffd592,
            x,
            1.165 + i * 0.003,
            z + (i - 3) * 0.023,
            0.148,
            0.009,
            0.014,
            0,
            0.14 * Math.sin(i),
            0
          );
      }
      if (noodles && x > 0.68) {
        disc(white, x, 1.17, z, 0.143, 0.017);
        r.part('fruit', 0xfcb42a, x, 1.19, z, 0.066, 0.04, 0.066);
      }
      for (let i = 0; i < 8; i++)
        r.part(
          'fruit',
          i % 2 ? (noodles ? 0xf68744 : 0x99a746) : white,
          x + Math.sin(i * 2) * 0.077,
          1.16,
          z + Math.cos(i * 2) * 0.067,
          0.048,
          0.032,
          0.056
        );
      if (noodles)
        for (const dz of [-0.024, 0.024]) box(0x7f4631, x, 1.055, -1.268 + dz, 0.295, 0.014, 0.014);
      else r.part('fruit', white, x, 1.18, z, 0.093, 0.068, 0.084);
    }
  }
  if (reference === 'reka') {
    box(0xb5adaa, 0.725, 1.064, -1.5, 0.886, 0.038, 0.426);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 6; i++) {
        const x = 0.38 + i * 0.138,
          z = -1.63 + j * 0.13;
        disc(white, x, 1.102, z, 0.109, 0.038);
        r.part('fruit', [cocoa, 0xf3eacc, 0xb98346][j], x, 1.154, z, 0.105, 0.098, 0.105);
      }
  }
  if (reference === 'stephen' || reference === 'tours') {
    const tour = reference === 'tours';
    box(0x84512d, 0.545, 1.231, -1.454, 0.529, 0.366, 0.055);
    box(0x644326, 0.545, 1.067, -1.455, 0.563, 0.044, 0.238);
    const label = tour ? 'Theth · Valbonë' : 'Mëngjes';
    r.panel(0.545, 1.231, -1.422, 0.495, 0.311, 384, (ctx) => {
      ctx.fillStyle = tour ? '#17324a' : '#253231';
      ctx.fillRect(0, 0, 768, 384);
      ctx.fillStyle = '#ffe7af';
      ctx.textAlign = 'center';
      ctx.font = 'bold 103px Georgia, serif';
      ctx.fillText(label, 384, 144, 711);
      ctx.fillRect(81, 193, 606, 4);
      ctx.font = 'bold 95px system-ui';
      ctx.fillText(tour ? 'Liqeni i Ohrit' : 'Vezë Benedikt', 384, 301, 700);
    });
  }
  return true;
}

export function localWelcome(door: BusinessDoor): [string, string] | undefined {
  switch (shopReference(door)) {
    case 'spar':
    case 'big':
      return ['Supermarket', 'Perimet e freskëta i ke në arkat ngjitur me kasën.'];
    case 'conad':
      return ['Supermarket', 'Kavanozat me turshi i kemi në të djathtë.'];
    case 'kmy':
      return ['Supermarket', 'Pranë kasës kemi edhe salca dhe nudëlls.'];
    case 'mulliri':
      return ['Kafene', 'Si e përgatit kafen në shtëpi? Për moka ta bluajmë këtu.'];
    case 'digicom':
      return ['Internet', 'Po kërkon lidhje me fibër optike? Shiko pajisjet në banak.'];
    case 'digitalb':
      return ['Televizion', 'Të interesojnë kanalet sportive? Shiko ekranin në të djathtë.'];
    case 'western':
      return ['Sportel', 'Për informacion mbi transfertat, mund të presësh këtu.'];
    case 'sim':
      return ['Telefoni', 'Po kërkon kartë SIM për udhëtimin? Shiko stendën në të djathtë.'];
    case 'appliances':
      return ['Elektroshtëpiake', 'Mbi banak po ekspozojmë një pajisje për uljen e lagështisë.'];
    case 'tours':
      return ['Udhëtime', 'Mund të të tregoj për Liqenin e Ohrit ose shtegun Theth–Valbonë.'];
    case 'rock':
      return [
        'Ngjitje sportive',
        'Kemi kurse ngjitjeje dhe pajisje me qira. I sheh kapëset me ngjyra në mur?'
      ];
    case 'mon':
      return ['Kafene', 'Kafe apo diçka të ëmbël? Shiko menunë mbi banak.'];
    case 'sophie':
      return ['Kafene', 'Si të duket një kapuçino me një panine?'];
    case 'stephen':
      return ['Mëngjes', 'Për mëngjes kemi edhe vezë Benedikt.'];
    case 'kung':
      return ['Kuzinë', 'Mbi banak ke nudëlls dhe oriz të skuqur.'];
    case 'morsi':
      return ['Restorant', 'Mund të provosh pastat e gjelbra me djathë.'];
    case 'reka':
      return ['Pastiçeri', 'Në të djathtë ke një përzgjedhje ëmbëlsirash.'];
  }
}
