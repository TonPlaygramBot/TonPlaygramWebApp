import type { BusinessRoom } from './BusinessRoom';

// Reuse the room's existing instance batches. Counters occupy the left half of
// the worktop (y = 1.045). Each replacement for a side aisle owns its collider.
type Kit = {
  r: BusinessRoom;
  accent: number;
  pick: () => number;
  round: (color: number, x: number, y: number, z: number, width: number, height: number) => void;
};
type Side = (kit: Kit, side: number) => void;
type Display = {
  counter?: (kit: Kit) => void;
  tray?: (kit: Kit, x: number, y: number, z: number, index: number) => void;
  left?: Side;
  right?: Side;
};
type Welcome = [string, string];
const plans = new Map<string, Display & { welcome: Welcome }>();
function plan(tags: string, welcome: Welcome, display: Display) {
  for (const tag of tags.split(' ')) plans.set(tag, { welcome, ...display });
}
export function tradeDisplay(tag: string) {
  return plans.get(tag);
}

function shelves(product: Product): Display {
  const side = rack(product);
  return { left: side, right: side };
}

// These are simulated service areas selected by mapped trade, never by a
// substring of the shop name. Keep the dialogue tied to what is visible.
plan('variety_store retail', ['Dyqan', 'Mirë se erdhe! Çfarë po kërkon?'], shelves(pack));
plan('beverages', ['Pije', 'Zgjidh një pije nga rafti.'], { counter: checkout });
plan('watches', ['Ora dore', 'Cili model ore të pëlqen?'], shelves(watch));
plan('tailor', ['Rrobaqepësi', 'Ke sjellë diçka për ta qepur?'], { counter: sewingMachine });
plan('fashion_accessories', ['Aksesorë', 'Shiko çantat në ekspozim.'], shelves(handbag));
plan('baby_goods', ['Artikuj për fëmijë', 'Mund të shikosh krevatin e vogël pranë murit.'], { left: cot });
plan('electrical', ['Materiale elektrike', 'Bobinat e kabllove i gjen në rafte.'], { left: rack(cable) });
plan('pharmacy', ['Farmaci', 'Mirë se erdhe në farmaci. Si mund të të ndihmoj?'], { counter: dispensary });
plan(
  'office_telecommunication office_energy_supplier office_water_utility',
  ['Shërbim klienti', 'Mund t’i paraqesësh dokumentet këtu.'],
  { counter: files }
);
plan('office_graphic_design coworking_space', ['Zyrë', 'Laptopët i kemi pranë recepsionit.'], {
  counter: laptops
});
plan('language_school', ['Shkollë gjuhësh', 'Cilën gjuhë ke dëshirë të mësosh?'], { counter: pencils });
plan('supermarket', ['Supermarket', 'Mund ta lësh shportën te shiriti i kasës.'], { counter: checkout });
plan('convenience grocery', ['Ushqimore', 'Shportën e gjen pranë kasës.'], { counter: checkout });
plan('greengrocer marketplace', ['Fruta dhe perime', 'Zgjidh frutat dhe t’i peshoj këtu.'], {
  counter: scale
});
plan('restaurant', ['Restorant', 'Mirë se erdhe! Tavolinat janë shtruar.'], { counter: servicePass });
plan('fast_food food_court', ['Ushqim i shpejtë', 'Tabakatë janë pranë banakut. Çfarë do të porosisësh?'], {
  counter: trays
});
plan('bar pub', ['Bar', 'Mirëmbrëma! Mund të ulesh te tavolina pranë dritares.'], { counter: taps });
plan('pastry', ['Pastiçeri', 'Cilën nga ëmbëlsirat në vitrinë do të provoje?'], { tray: cake });
plan('confectionery chocolate', ['Ëmbëlsira', 'Shiko çokollatat në vitrinë.'], { tray: chocolate });
plan('seafood', ['Peshk', 'Peshkun e kemi në vitrinën e ftohtë.'], { tray: fish });
plan('butcher', ['Kasap', 'Cilën pjesë të mishit dëshiron?'], { tray: steak });
plan('dairy cheese', ['Bulmet', 'Shiko djathërat në vitrinë.'], { tray: cheese });
plan('beauty', ['Sallon bukurie', 'Mund të ulesh pranë pasqyrës me drita.'], { left: vanity });
plan('perfumery', ['Parfumeri', 'Cilën aromë do të provoje?'], { counter: perfume });
plan('laundry', ['Lavanderi', 'Lavatriçet janë përgjatë murit.'], { left: washers, right: washers });
plan('dry_cleaning', ['Pastrim kimik', 'Rrobat e pastruara janë në varëse.'], { left: washers });
plan('appliance', ['Elektroshtëpiake', 'Mund të krahasosh lavatriçet në ekspozim.'], { left: washers });
plan('fitness_centre sports_centre', ['Palestër', 'Peshat janë te stenda përballë stolit.'], {
  left: weights,
  right: bench
});
plan('hardware doityourself', ['Vegla pune', 'Çekiçët i gjen te paneli i veglave.'], { left: tools });
plan('paint', ['Bojëra', 'Cilën ngjyrë kërkon? Shiko mostrat në kapakë.'], shelves(paint));
plan('lighting', ['Ndriçim', 'Krahaso dritën e llambave të ekspozuara.'], { left: lights, right: lights });
plan('furniture interior_decoration', ['Mobilim', 'Shiko llambat dhe këndin e ndenjes.'], { left: lights });
plan('bed', ['Dyshekë', 'Mund të shikosh krevatin pranë murit.'], { left: bed });
plan('gift', ['Dhurata', 'Cilën ngjyrë fjongoje do për dhuratën?'], shelves(gift));
plan('houseware', ['Enë kuzhine', 'Tenxheret janë në raftet anësore.'], shelves(pan));
plan('art', ['Art', 'Hidh një sy te punimet në mur.'], { left: gallery, right: gallery });
plan('photo', ['Fotografi', 'Shiko fotografitë e ekspozuara në mur.'], { counter: cameras, left: gallery });
plan('camera', ['Aparate fotografike', 'Mund të krahasosh objektivat te banaku.'], { counter: cameras });
plan('computer office_it', ['Kompjuterë', 'Laptopët mund t’i shohësh këtu te banaku.'], { counter: laptops });
plan('video_games', ['Videolojëra', 'Cilën nga levat e lojërave do të provoje?'], { counter: gamepads });
plan('craft_electronics_repair', ['Servis elektronik', 'Cilën pajisje ke sjellë për riparim?'], {
  left: tools
});
plan('shoe_repair craft_shoemaker', ['Këpucar', 'Çfarë duhet të rregullojmë te këpucët?'], { left: tools });
plan('stationery', ['Kancelari', 'Lapsat me ngjyra i ke këtu te banaku.'], { counter: pencils });
plan('copyshop', ['Fotokopje', 'Sa kopje të duhen? Fotokopjuesi është gati.'], { counter: copier });
plan('post_office office_courier', ['Dërgesa', 'Ke ardhur për të marrë apo për të dërguar një pako?'], {
  counter: parcels
});
plan('money_transfer', ['Transferta parash', 'Mirë se erdhe! Mund të afrohesh te sporteli.'], {
  counter: teller
});
plan('bank', ['Sportel bankar', 'Mirë se erdhe! Prit radhën te sporteli.'], { counter: teller });
plan('bureau_de_change', ['Këmbim valutor', 'Cilën monedhë do të këmbesh?'], { counter: teller });
plan('office_estate_agent', ['Pasuri të paluajtshme', 'Po kërkon një banesë? Shiko maketin te banaku.'], {
  counter: house
});
plan(
  'office_lawyer office_notary office_accountant office_insurance office_company',
  ['Zyrë', 'Mirë se erdhe! Mund t’i lësh dokumentet këtu.'],
  { counter: files }
);
plan('driving_school', ['Autoshkollë', 'E provojmë pozicionin e duarve në timon?'], { counter: wheel });
plan('car_rental', ['Makina me qira', 'Për sa ditë të duhet makina?'], { counter: wheel });
plan('car car_parts', ['Automjete', 'Mund ta shohësh timonin këtu te banaku.'], { counter: wheel });
plan('dentist', ['Klinikë dentare', 'Mirë se erdhe! Mund të presësh përballë karriges dentare.'], {
  left: dentalChair
});
plan('clinic doctors', ['Recepsion', 'Për vizitën, paraqitu fillimisht te recepsioni.'], { counter: files });

const ink = 0x263036,
  brass = 0xc59954,
  ivory = 0xf8f0dc,
  steel = 0xb6c1c1;
const halfPi = Math.PI / 2;

// Chilled display. The tray surface lies 145 mm below the light strip at y.
function fish({ r }: Kit, x: number, y: number, z: number, j: number) {
  // Fish on ice. Body, fan tail and eye fit within a single tray.
  r.part('fruit', j % 2 ? 0x72969a : 0x88aeb6, x - 0.017, y - 0.107, z, 0.179, 0.067, 0.091);
  for (const dir of [-1, 1])
    r.box(0x52737f, x + 0.09, y - 0.107, z + dir * 0.014, 0.064, 0.019, 0.021, 0, -dir * 0.46);
  r.part('fruit', ink, x - 0.07, y - 0.087, z + 0.018, 0.021, 0.019, 0.021);
}
function cheese({ round }: Kit, x: number, y: number, z: number, j: number) {
  round(j % 2 ? ivory : 0xeab85e, x, y - 0.09, z, 0.181, 0.104);
  round(0xd99448, x, y - 0.094, z, 0.186, 0.041);
}
function steak({ r }: Kit, x: number, y: number, z: number, j: number) {
  r.part('fruit', ivory, x, y - 0.098, z, 0.234, 0.092, 0.169);
  r.part('fruit', j % 2 ? 0xa13e34 : 0xc8584d, x, y - 0.089, z, 0.213, 0.092, 0.147);
  r.box(0xf6c8ad, x, y - 0.052, z, 0.012, 0.021, 0.104, 0, 0.42);
}
function cake({ r, round }: Kit, x: number, y: number, z: number, j: number) {
  round(0xbe6c37, x, y - 0.108, z, 0.165, 0.067);
  round(ivory, x, y - 0.068, z, 0.169, 0.025);
  r.part('fruit', j % 2 ? 0xa73634 : 0x573728, x, y - 0.042, z, 0.051, 0.054, 0.051);
}
function chocolate({ r }: Kit, x: number, y: number, z: number, j: number) {
  for (const dx of [-0.07, 0, 0.07]) {
    r.box(j % 2 ? 0x64311c : 0x3f2418, x + dx, y - 0.117, z, 0.063, 0.051, 0.129);
    r.box(0xd7a169, x + dx, y - 0.09, z, 0.007, 0.006, 0.103, 0, 0.268);
  }
}

function checkout({ r, accent }: Kit) {
  const { box } = r;
  box(steel, -1.31, 1.07, -1.49, 1.72, 0.05, 0.51);
  box(ink, -1.31, 1.102, -1.49, 1.66, 0.016, 0.44);
  box(ink, -0.66, 1.26, -1.64, 0.24, 0.31, 0.09);
  r.part('glow', 0xdc4e45, -0.66, 1.295, -1.592, 0.166, 0.021, 0.01);
  box(accent, -1.72, 1.13, -1.49, 0.54, 0.04, 0.36);
  for (const dir of [-1, 1]) {
    box(accent, -1.72 + dir * 0.26, 1.235, -1.49, 0.021, 0.22, 0.36);
    for (let i = -4; i <= 4; i++)
      box(accent, -1.72 + i * 0.056, 1.235, -1.49 + dir * 0.17, 0.032, 0.22, 0.023);
    box(accent, -1.72, 1.346, -1.49 + dir * 0.17, 0.55, 0.042, 0.024);
    box(ink, -1.72 + dir * 0.15, 1.432, -1.49, 0.028, 0.188, 0.023, 0, 0, dir * 0.39);
  }
  box(ink, -1.72, 1.516, -1.49, 0.25, 0.03, 0.03);
}
function scale({ r, round }: Kit) {
  r.box(ink, -1.24, 1.123, -1.49, 0.55, 0.156, 0.43);
  r.part('glow', 0xaaddab, -1.24, 1.123, -1.27, 0.29, 0.059, 0.016);
  round(steel, -1.24, 1.23, -1.49, 0.41, 0.063);
  for (const dx of [-0.09, 0.086]) r.part('fruit', 0xb73928, -1.24 + dx, 1.33, -1.49, 0.161, 0.151, 0.16);
}
function servicePass({ r, round }: Kit) {
  for (const x of [-1.9, -1.51]) {
    for (let i = 0; i < 5; i++) round(ivory, x, 1.058 + i * 0.024, -1.46, 0.326, 0.021);
  }
  round(ink, -0.87, 1.084, -1.46, 0.41, 0.077);
  r.part('fruit', steel, -0.87, 1.122, -1.46, 0.39, 0.361, 0.39);
  round(brass, -0.87, 1.316, -1.46, 0.079, 0.041);
}
function trays({ r, round, accent }: Kit) {
  for (let i = 0; i < 6; i++)
    r.box(i % 2 ? accent : ivory, -1.74, 1.059 + i * 0.027, -1.49, 0.57, 0.026, 0.39);
  for (const x of [-1.2, -0.97, -0.74]) {
    round(accent, x, 1.158, -1.49, 0.15, 0.225);
    round(ivory, x, 1.274, -1.49, 0.167, 0.025);
    r.box(ink, x, 1.338, -1.49, 0.016, 0.129, 0.016, 0, 0, -0.11);
  }
}
function taps({ r, round, accent }: Kit) {
  r.box(ink, -1.28, 1.062, -1.476, 1.22, 0.031, 0.397);
  for (const x of [-1.736, -0.824]) round(brass, x, 1.276, -1.55, 0.108, 0.419);
  r.part('round', brass, -1.28, 1.471, -1.55, 0.136, 1.067, 0.136, 0, 0, halfPi);
  for (const x of [-1.58, -1.28, -0.98]) {
    r.box(ink, x, 1.471, -1.443, 0.04, 0.045, 0.207);
    round(steel, x, 1.427, -1.362, 0.044, 0.114);
    round(accent, x, 1.579, -1.362, 0.059, 0.19);
    round(ivory, x, 1.658, -1.362, 0.061, 0.018);
  }
}
function perfume({ r, round, pick }: Kit) {
  r.box(ink, -1.3, 1.079, -1.49, 1.3, 0.068, 0.34);
  for (let i = 0; i < 5; i++) {
    const x = -1.77 + i * 0.235;
    r.part('fruit', pick(), x, 1.213, -1.49, 0.2, 0.21, 0.152);
    round(brass, x, 1.332, -1.49, 0.065, 0.056);
    r.box(ivory, x, 1.383, -1.49, 0.121, 0.058, 0.069);
  }
}
function cameras({ r }: Kit) {
  for (const x of [-1.85, -1.34, -0.83]) {
    r.box(ink, x, 1.162, -1.582, 0.315, 0.233, 0.151);
    r.box(steel, x, 1.306, -1.581, 0.121, 0.056, 0.109);
    r.part('round', ink, x, 1.159, -1.401, 0.206, 0.231, 0.206, halfPi);
    r.part('round', steel, x, 1.159, -1.284, 0.197, 0.019, 0.197, halfPi);
    r.part('round', 0x324a5b, x, 1.159, -1.269, 0.164, 0.012, 0.164, halfPi);
  }
}
function laptops({ r, pick }: Kit) {
  for (const x of [-1.774, -1.05]) {
    r.box(steel, x, 1.061, -1.46, 0.572, 0.032, 0.379);
    r.box(ink, x, 1.079, -1.517, 0.497, 0.009, 0.178);
    r.box(ink, x, 1.259, -1.66, 0.57, 0.383, 0.029, -0.26);
    r.part('glow', pick(), x, 1.259, -1.643, 0.521, 0.338, 0.01, -0.26);
  }
}
function gamepads({ r, pick }: Kit) {
  for (const x of [-1.78, -1.27, -0.76]) {
    r.box(ink, x, 1.152, -1.478, 0.328, 0.142, 0.083, -0.31);
    for (const dir of [-1, 1]) {
      r.part('fruit', ink, x + dir * 0.145, 1.136, -1.478, 0.106, 0.207, 0.102, 0, 0, dir * 0.3);
      r.box(ivory, x - 0.097, 1.171, -1.433, dir > 0 ? 0.018 : 0.073, dir > 0 ? 0.073 : 0.018, 0.012, -0.31);
      r.part('fruit', pick(), x + 0.104 + dir * 0.023, 1.166, -1.435, 0.028, 0.027, 0.015);
    }
  }
}
function pencils({ r, round, accent, pick }: Kit) {
  for (const x of [-1.78, -1.34, -0.9]) {
    round(accent, x, 1.146, -1.49, 0.192, 0.202);
    for (let i = -3; i <= 3; i++)
      r.box(
        pick(),
        x + i * 0.024,
        1.296,
        -1.49 + 0.03 * (i % 2),
        0.021,
        0.267 + r.random() * 0.074,
        0.021,
        0,
        0,
        -i * 0.087
      );
  }
}
function copier({ r }: Kit) {
  r.box(ivory, -1.358, 1.219, -1.52, 0.81, 0.348, 0.448);
  r.box(ink, -1.358, 1.276, -1.289, 0.49, 0.079, 0.016);
  r.box(0xffffff, -1.358, 1.27, -1.25, 0.327, 0.009, 0.1);
  r.box(ink, -1.358, 1.41, -1.52, 0.843, 0.049, 0.45);
  r.box(ivory, -1.358, 1.474, -1.52, 0.814, 0.094, 0.437);
  r.part('glow', 0x8cbfd8, -1.025, 1.311, -1.29, 0.105, 0.059, 0.021);
}
function parcels({ r }: Kit) {
  for (const [x, y, w, h] of [
    [-1.748, 1.045, 0.588, 0.312],
    [-1.765, 1.357, 0.42, 0.237],
    [-1.085, 1.045, 0.62, 0.222]
  ]) {
    r.box(0xc4935a, x, y + h / 2, -1.48, w, h, 0.401);
    r.box(0xeabb77, x, y + h / 2, -1.48, 0.058, h + 0.003, 0.403);
    r.box(ivory, x + w * 0.265, y + h * 0.587, -1.273, w * 0.299, h * 0.39, 0.009);
  }
}
function teller({ r, accent }: Kit) {
  // Two panes around the document slot. No simulated balances or rates.
  for (const x of [-2.11, -0.529]) r.box(ink, x, 1.563, -1.28, 0.047, 1.032, 0.046);
  r.box(ink, -1.32, 2.068, -1.28, 1.59, 0.036, 0.046);
  r.part('glass', 0x9bc1ca, -1.32, 1.638, -1.28, 1.546, 0.836, 0.033);
  r.box(accent, -1.32, 1.219, -1.28, 1.55, 0.031, 0.046);
  r.box(ink, -1.32, 1.063, -1.41, 0.49, 0.039, 0.381);
}
function house({ r, accent }: Kit) {
  r.part('wood', ivory, -1.325, 1.074, -1.478, 1.092, 0.058, 0.462);
  r.box(ivory, -1.325, 1.283, -1.478, 0.802, 0.36, 0.355);
  for (const dir of [-1, 1]) {
    r.box(accent, -1.325 + dir * 0.22, 1.552, -1.478, 0.503, 0.045, 0.436, 0, 0, -dir * 0.437);
    r.box(0x557482, -1.325 + dir * 0.24, 1.305, -1.297, 0.145, 0.168, 0.017);
  }
  r.box(0x85533c, -1.325, 1.225, -1.297, 0.145, 0.244, 0.017);
}
function files({ r, pick }: Kit) {
  for (let i = 0; i < 6; i++) {
    const x = -1.938 + i * 0.101;
    r.box(pick(), x, 1.234, -1.49, 0.096, 0.378, 0.298);
    r.box(ivory, x, 1.292, -1.337, 0.069, 0.121, 0.012);
  }
  r.box(ink, -0.98, 1.057, -1.463, 0.333, 0.025, 0.421);
  r.box(ivory, -0.98, 1.074, -1.463, 0.307, 0.013, 0.381);
  r.box(brass, -0.98, 1.086, -1.633, 0.159, 0.01, 0.059);
}
function wheel({ r }: Kit) {
  r.box(ink, -1.331, 1.073, -1.483, 0.601, 0.056, 0.321);
  r.box(steel, -1.331, 1.242, -1.536, 0.095, 0.314, 0.082);
  r.part('ring', ink, -1.331, 1.387, -1.451, 0.579, 0.579, 0.297);
  r.box(steel, -1.331, 1.387, -1.451, 0.487, 0.055, 0.042);
  r.box(steel, -1.331, 1.262, -1.451, 0.072, 0.225, 0.04);
  r.part('round', ink, -1.331, 1.387, -1.444, 0.165, 0.086, 0.165, halfPi);
}

// Inset wall modules end before the potted plants and leave the centre lane
// unobstructed all the way to the clerk, even at the initial camera angle.
function washers({ r, accent }: Kit, side: number) {
  const x = side * 2.14;
  r.footprint(x, 0.76, 0.924, 3.32);
  for (const z of [-0.334, 0.76, 1.854]) {
    r.box(ivory, x, 0.578, z, 0.815, 1.156, 1.042);
    r.box(accent, side * 1.725, 1.011, z, 0.039, 0.193, 1);
    r.part('glow', 0x93c6cb, side * 1.701, 1.012, z + 0.19, 0.012, 0.081, 0.204);
    r.part('round', steel, side * 1.694, 1.012, z - 0.18, 0.129, 0.067, 0.129, 0, 0, halfPi);
    r.part('round', 0x243e4d, side * 1.727, 0.494, z, 0.633, 0.059, 0.633, 0, 0, halfPi);
    r.part('ring', steel, side * 1.693, 0.494, z, 0.741, 0.741, 0.41, 0, halfPi);
  }
  r.part('wood', ivory, x, 1.199, 0.76, 0.879, 0.085, 3.32);
}
function vanity({ r, round, accent, pick }: Kit, side: number) {
  for (const z of [-0.073, 1.637]) {
    r.box(ink, side * 2.629, 1.727, z, 0.083, 1.422, 1.185);
    r.box(steel, side * 2.578, 1.728, z, 0.031, 1.285, 1.047);
    for (const dz of [-0.549, 0.549])
      for (let j = -2; j <= 2; j++)
        r.part('glow', ivory, side * 2.562, 1.739 + j * 0.263, z + dz, 0.079, 0.082, 0.083);
    r.box(accent, side * 2.4, 0.431, z, 0.432, 0.862, 1.172);
    r.part('wood', ivory, side * 2.346, 0.899, z, 0.59, 0.074, 1.254);
    for (const dz of [-0.34, -0.147, 0.257]) {
      round(pick(), side * 2.309, 1.013, z + dz, 0.109, 0.154);
      round(brass, side * 2.309, 1.11, z + dz, 0.082, 0.04);
    }
    round(ink, side * 1.731, 0.031, z, 0.429, 0.061);
    round(steel, side * 1.731, 0.309, z, 0.086, 0.51);
    round(accent, side * 1.731, 0.603, z, 0.498, 0.116);
    r.footprint(side * 2.052, z, 1.164, 1.272);
  }
}
function weights({ r }: Kit, side: number) {
  const x = side * 2.171;
  r.footprint(x, 0.797, 0.799, 3.281);
  for (const dz of [-0.764, 2.358]) r.box(ink, x, 0.738, dz, 0.62, 1.476, 0.075);
  for (let j = 0; j < 3; j++) {
    const size = 0.34 - j * 0.048;
    const h = 0.287 + j * 0.526;
    r.box(steel, x, h - 0.028, 0.797, 0.779, 0.056, 3.172);
    for (let i = 0; i < 6; i++) {
      const z = -0.49 + i * 0.515;
      r.box(steel, x, h + size / 2, z, 0.512, 0.059, 0.059);
      for (const dir of [-1, 1])
        r.part('round', ink, x + dir * 0.265, h + size / 2, z, size, 0.124, size, 0, 0, halfPi);
    }
  }
}
function bench({ r, accent }: Kit, side: number) {
  const x = side * 1.976;
  r.footprint(x, 0.739, 1.061, 2.264);
  for (const z of [0.129, 1.371]) {
    r.box(ink, x, 0.055, z, 0.874, 0.107, 0.09);
    r.box(steel, x, 0.261, z, 0.112, 0.402, 0.116);
  }
  r.box(accent, x, 0.518, 1.349, 0.476, 0.119, 0.71);
  r.box(accent, x, 0.721, 0.339, 0.476, 0.119, 1.316, 0.327);
  r.box(ink, x, 0.497, 0.109, 0.127, 0.634, 0.092);
}
function dentalChair({ r, round }: Kit, side: number) {
  const x = side * 1.926;
  r.footprint(side * 2.02, 0.814, 1.187, 2.746);
  r.box(ivory, x, 0.093, 0.777, 0.747, 0.186, 1.175);
  round(steel, x, 0.378, 0.779, 0.377, 0.563);
  r.box(0x368e90, x, 0.737, 0.819, 0.759, 0.176, 0.834);
  r.box(0x368e90, x, 1.061, 0.032, 0.729, 0.155, 1.019, 0.742);
  r.box(ivory, x, 1.447, -0.379, 0.421, 0.19, 0.337, 0.742);
  r.box(0x368e90, x, 0.593, 1.622, 0.58, 0.145, 0.894, 0.339);
  // Articulated exam light on a separate column.
  round(ivory, side * 2.46, 0.931, 0.346, 0.109, 1.862);
  r.box(steel, side * 2.193, 1.997, 0.346, 0.687, 0.079, 0.076, 0, 0, -side * 0.497);
  r.box(steel, x, 2.056, 0.031, 0.087, 0.092, 0.689, -0.199);
  r.box(ivory, x, 1.977, -0.282, 0.505, 0.232, 0.128, -0.45);
  r.part('glow', 0xe5fcff, x, 1.944, -0.216, 0.431, 0.153, 0.031, -0.45);
}
function tools({ r, accent }: Kit, side: number) {
  r.footprint(side * 2.257, 0.776, 0.777, 3.247);
  r.box(accent, side * 2.294, 0.436, 0.776, 0.688, 0.872, 3.191);
  r.part('wood', ivory, side * 2.257, 0.915, 0.776, 0.772, 0.086, 3.242);
  r.box(ink, side * 2.608, 1.695, 0.776, 0.087, 1.478, 3.201);
  for (let j = 0; j < 8; j++) {
    const z = -0.588 + j * 0.39;
    r.box(steel, side * 1.935, 0.701, z, 0.041, 0.039, 0.223);
    r.box(0xc4955b, side * 2.491, 1.757, z, 0.067, 0.721, 0.067);
    if (j % 2) r.box(steel, side * 2.491, 2.087, z, 0.107, 0.134, 0.311);
    else {
      r.box(steel, side * 2.491, 1.327, z, 0.027, 0.423, 0.03);
      r.box(accent, side * 2.491, 1.841, z, 0.088, 0.55, 0.094);
    }
    r.box(brass, side * 2.491, 1.654, z, 0.171, 0.02, 0.105);
  }
}
function lights({ r, round, pick }: Kit, side: number) {
  const x = side * 2.121;
  r.footprint(x, 0.789, 0.762, 3.277);
  for (const z of [-0.301, 0.789, 1.879]) {
    const h = 1.14 + r.random() * 0.491;
    round(ink, x, 0.036, z, 0.532, 0.072);
    round(brass, x, h / 2, z, 0.048, h);
    round(pick(), x, h, z, 0.677, 0.435);
    round(brass, x, h + 0.219, z, 0.68, 0.021);
    r.part('glow', 0xffe0a4, x, h - 0.239, z, 0.396, 0.082, 0.396);
  }
}
function bed({ r, accent }: Kit, side: number) {
  const x = side * 2.033;
  r.footprint(x, 0.811, 1.161, 2.357);
  r.part('wood', ivory, x, 0.224, 0.811, 1.146, 0.448, 2.311);
  r.part('wood', ivory, x, 0.737, -0.314, 1.16, 1.472, 0.085);
  r.box(ivory, x, 0.571, 0.86, 1.115, 0.246, 2.169);
  r.part('fruit', ivory, x, 0.769, 0.077, 0.798, 0.215, 0.461);
  r.box(accent, x, 0.731, 1.314, 1.126, 0.099, 1.284);
  r.box(0xcda16e, x, 0.792, 0.744, 1.139, 0.08, 0.188);
}
function gallery({ r, pick }: Kit, side: number) {
  for (const z of [-0.34, 0.79, 1.92]) {
    r.part('wood', brass, side * 2.628, 1.726, z, 0.079, 1.225, 1.007);
    r.box(ivory, side * 2.579, 1.726, z, 0.026, 1.143, 0.938);
    r.box(pick(), side * 2.557, 1.726, z, 0.021, 0.957, 0.771);
    r.part('fruit', 0xffd890, side * 2.541, 1.967, z - 0.129, 0.018, 0.28, 0.28);
    r.box(pick(), side * 2.531, 1.464, z, 0.016, 0.443, 0.771);
  }
}

type Product = (kit: Kit, x: number, top: number, z: number) => void;
function rack(product: Product): Side {
  return (kit, side) => {
    const x = side * 2.313,
      { r, accent } = kit;
    r.footprint(x, 0.784, 0.678, 3.416);
    r.box(accent, side * 2.617, 1.293, 0.784, 0.068, 2.549, 3.419);
    for (const y of [0.246, 0.933, 1.62, 2.307]) {
      r.part('wood', ivory, x, y, 0.784, 0.651, 0.05, 3.411);
      r.part('glow', 0xffe0a4, side * 2.038, y - 0.034, 0.784, 0.03, 0.016, 3.337);
      if (y < 2) for (let i = 0; i < 5; i++) product(kit, x, y + 0.025, -0.561 + i * 0.672);
    }
  };
}
function gift({ r, pick }: Kit, x: number, y: number, z: number) {
  const h = 0.247 + r.random() * 0.207;
  const c = pick();
  r.box(c, x, y + h / 2, z, 0.421, h, 0.432);
  r.box(c, x, y + h, z, 0.451, 0.062, 0.46);
  r.box(ivory, x, y + h / 2 + 0.016, z, 0.453, h + 0.034, 0.057);
  r.box(ivory, x, y + h / 2 + 0.016, z, 0.057, h + 0.034, 0.462);
  for (const dir of [-1, 1])
    r.part('fruit', ivory, x, y + h + 0.073, z + dir * 0.057, 0.075, 0.074, 0.143, dir * -0.445);
}
function paint({ r, round, pick }: Kit, x: number, y: number, z: number) {
  const c = pick();
  round(ivory, x, y + 0.221, z, 0.398, 0.442);
  round(c, x, y + 0.236, z, 0.403, 0.19);
  round(steel, x, y + 0.446, z, 0.431, 0.031);
  round(c, x, y + 0.464, z, 0.367, 0.015);
}
function pan({ r, round, pick }: Kit, x: number, y: number, z: number) {
  round(pick(), x, y + 0.122, z, 0.423, 0.244);
  round(steel, x, y + 0.258, z, 0.449, 0.031);
  round(ink, x, y + 0.31, z, 0.112, 0.075);
  for (const d of [-1, 1]) r.box(ink, x, y + 0.19, z + d * 0.245, 0.139, 0.063, 0.114);
}
function pack({ r, pick }: Kit, x: number, y: number, z: number) {
  const h = 0.266 + r.random() * 0.24;
  r.box(pick(), x, y + h / 2, z, 0.407, h, 0.495);
  r.box(ivory, x, y + h * 0.77, z, 0.409, 0.088, 0.39);
}
function watch({ r, pick }: Kit, x: number, y: number, z: number) {
  r.box(ink, x, y + 0.043, z, 0.329, 0.086, 0.327);
  r.box(pick(), x, y + 0.289, z, 0.041, 0.416, 0.102);
  r.part('round', brass, x, y + 0.286, z, 0.203, 0.068, 0.203, 0, 0, halfPi);
  r.part('round', ivory, x, y + 0.286, z, 0.169, 0.083, 0.169, 0, 0, halfPi);
  r.box(ink, x, y + 0.315, z, 0.094, 0.069, 0.012);
  r.box(ink, x, y + 0.282, z + 0.032, 0.094, 0.011, 0.063);
}
function handbag({ r, pick }: Kit, x: number, y: number, z: number) {
  r.box(pick(), x, y + 0.157, z, 0.204, 0.314, 0.373);
  r.box(brass, x, y + 0.239, z, 0.213, 0.048, 0.066);
  for (const dir of [-1, 1])
    r.part('ring', ink, x + dir * 0.064, y + 0.315, z, 0.205, 0.228, 0.125, 0, halfPi);
}
function cable({ r, pick }: Kit, x: number, y: number, z: number) {
  const c = pick();
  r.part('round', c, x, y + 0.223, z, 0.36, 0.317, 0.36, 0, 0, halfPi);
  for (const dir of [-1, 1]) {
    r.part('round', ink, x + dir * 0.158, y + 0.223, z, 0.446, 0.027, 0.446, 0, 0, halfPi);
    r.part('round', c, x + dir * 0.171, y + 0.223, z, 0.139, 0.019, 0.139, 0, 0, halfPi);
  }
}
function sewingMachine({ r, accent, round }: Kit) {
  r.box(ivory, -1.292, 1.094, -1.477, 0.67, 0.098, 0.304);
  r.box(ivory, -1.084, 1.277, -1.477, 0.196, 0.294, 0.208);
  r.box(ivory, -1.277, 1.455, -1.477, 0.588, 0.126, 0.208);
  r.box(steel, -1.51, 1.304, -1.477, 0.012, 0.203, 0.012);
  round(accent, -1.124, 1.609, -1.477, 0.093, 0.181);
  r.part('round', ink, -0.981, 1.363, -1.477, 0.181, 0.079, 0.181, 0, 0, halfPi);
  r.box(accent, -1.565, 1.158, -1.477, 0.415, 0.026, 0.307);
}
function cot({ r, accent }: Kit, side: number) {
  const x = side * 2.037;
  r.footprint(x, 0.804, 1.111, 1.901);
  r.box(accent, x, 0.312, 0.804, 1.044, 0.624, 1.815);
  r.box(ivory, x, 0.671, 0.804, 1.032, 0.113, 1.809);
  for (const dir of [-1, 1]) {
    r.part('wood', ivory, x, 0.919, 0.804 + dir * 0.901, 1.084, 0.637, 0.057);
    r.box(ivory, x + dir * 0.501, 1.186, 0.804, 0.053, 0.062, 1.81);
    for (let i = -6; i <= 6; i++)
      r.box(ivory, x + dir * 0.501, 0.942, 0.804 + i * 0.132, 0.033, 0.454, 0.033);
  }
}
function dispensary({ r, accent }: Kit) {
  for (const x of [-1.817, -1.467, -1.117]) {
    r.box(ivory, x, 1.251, -1.5, 0.276, 0.412, 0.172);
    r.box(0xdacab4, x, 1.451, -1.5, 0.278, 0.026, 0.178);
    for (const [w, h] of [
      [0.123, 0.04],
      [0.04, 0.123]
    ])
      r.box(accent, x, 1.264, -1.411, w, h, 0.007);
  }
  for (const [w, h] of [
    [0.57, 0.18],
    [0.18, 0.57]
  ])
    r.part('glow', 0x56ebae, 0, 0.525, -1.181, w, h, 0.013);
}
