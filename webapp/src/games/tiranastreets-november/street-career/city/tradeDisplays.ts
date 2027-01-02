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

plan('cafe coffee', ['Kafene', 'Mirë se erdhe! E bluajmë kafen këtu pranë ekspresit.'], {
  counter: espresso
});
plan('optician', ['Optikë', 'Shiko skeletet në stendë. Cila formë të pëlqen?'], { counter: frames });
plan('mobile_phone telecommunication', ['Telefoni', 'Mund t’i krahasosh telefonat mbi banak.'], {
  counter: handsets
});
plan(
  'travel_agency office_travel_agent',
  ['Agjenci udhëtimi', 'Po planifikon një udhëtim? Broshurat i gjen mbi banak.'],
  { counter: brochures }
);
plan('bakery', ['Furrë', 'Mirë se erdhe! Shiko tepsitë te banaku.'], { tray: rolls });
plan('ice_cream', ['Akullore', 'Cilën shije do të provoje? Shiko vitrinën e ftohtë.'], { tray: gelato });
plan('deli', ['Delikatesa', 'Dëshiron një pjatë me djathëra dhe sallam?'], { tray: antipasti });
plan('hairdresser barber', ['Parukeri', 'Karrigia pranë pasqyrës është e lirë. Si do t’i presim flokët?'], {
  counter: styling
});
plan('clothes fashion boutique', ['Veshje', 'Hidh një sy te varëset ose te këmishët mbi banak.'], {
  counter: shirts
});
plan('books', ['Librari', 'Librat e ekspozuar mund t’i shfletosh këtu.'], { counter: books });
plan('library', ['Bibliotekë', 'Mund të shfletosh librin e hapur te banaku.'], { counter: reading });
plan('chemist', ['Kujdes personal', 'Shiko sapunët e lëngshëm mbi banak.'], { counter: pumps });
plan('cosmetics', ['Kozmetikë', 'Cilën nuancë buzëkuqi po kërkon?'], { counter: lipstick });
plan('bicycle', ['Biçikleta', 'Shiko helmetat mbi banak dhe biçikletat anash.'], { counter: helmets });
plan('jewelry', ['Bizhuteri', 'Çfarë lloj varëseje po kërkon?'], { counter: pendants });
plan('florist', ['Lule', 'Zgjidh ngjyrat për buqetën tënde.'], { counter: bouquets });
plan('shoes', ['Këpucë', 'Cilin numër dëshiron të provosh?'], { counter: sneakers });
plan('sports', ['Sport', 'Peshat e dorës i gjen te banaku.'], { counter: dumbbells });
plan('tyres', ['Goma', 'Shiko profilin e gomës në ekspozim.'], { counter: tyre });
plan('electronics', ['Elektronikë', 'Kufjet janë mbi banak. Mund t’i provosh.'], { counter: headphones });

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
const sponge = [0xe1a056, 0x673729, 0xc38943, 0x542b20, 0xde9f4d, 0x9a4824];
const glaze = [0xbf2240, 0x48221a, 0x91a14b, 0xf3cf9a, 0xef9199, 0x723a22];
function cake({ r, round }: Kit, x: number, y: number, z: number, j: number) {
  const base = y - 0.145;
  const n = (j + (y < 1.4 ? 3 : 0)) % 6;
  if (n % 2) {
    // Two layers, with the filling and ganache proud of the cut edges.
    r.box(sponge[n], x, base + 0.039, z, 0.184, 0.078, 0.132);
    for (const dy of [0.025, 0.059]) r.box(ivory, x, base + dy, z, 0.186, 0.011, 0.134);
    r.box(glaze[n], x, base + 0.085, z, 0.19, 0.014, 0.138);
    for (const dx of [-0.045, 0, 0.045])
      r.box(n === 3 ? 0x502314 : 0xe7b06e, x + dx, base + 0.094, z, 0.005, 0.004, 0.128, 0, 0.33);
  } else {
    round(sponge[n], x, base + 0.018, z, 0.162, 0.036);
    round(ivory, x, base + 0.055, z, 0.154, 0.038);
    round(glaze[n], x, base + 0.079, z, 0.16, 0.01);
    for (const dx of [-0.018, 0.018])
      r.part('fruit', n === 2 ? 0x633833 : 0xb1152f, x + dx, base + 0.1, z, 0.036, 0.036, 0.036);
  }
}
function chocolate({ r }: Kit, x: number, y: number, z: number, j: number) {
  for (const dx of [-0.07, 0, 0.07]) {
    r.box(j % 2 ? 0x64311c : 0x3f2418, x + dx, y - 0.119, z, 0.063, 0.052, 0.129);
    r.box(0xd7a169, x + dx, y - 0.09, z, 0.007, 0.006, 0.103, 0, 0.268);
  }
}

function checkout({ r, accent, round }: Kit) {
  const { box } = r;
  box(steel, -1.31, 1.07, -1.49, 1.72, 0.05, 0.51);
  box(ink, -1.31, 1.102, -1.49, 1.66, 0.016, 0.44);
  box(ink, -0.66, 1.26, -1.64, 0.24, 0.31, 0.09);
  r.part('glow', 0xdc4e45, -0.66, 1.295, -1.592, 0.166, 0.021, 0.01);
  box(accent, -1.72, 1.13, -1.49, 0.54, 0.04, 0.36);
  for (const dir of [-1, 1]) {
    box(accent, -1.72 + dir * 0.26, 1.235, -1.49, 0.021, 0.22, 0.36);
    for (let i = -4; i <= 4; i++)
      box(
        accent,
        -1.72 + i * 0.056,
        1.235,
        -1.49 + dir * 0.17,
        0.032,
        0.22,
        0.023
      );
    box(accent, -1.72, 1.346, -1.49 + dir * 0.17, 0.55, 0.042, 0.024);
    box(
      ink,
      -1.72 + dir * 0.15,
      1.432,
      -1.49,
      0.028,
      0.188,
      0.023,
      0,
      0,
      dir * 0.39
    );
  }
  box(ink, -1.72, 1.516, -1.49, 0.25, 0.03, 0.03);
  // Anchor the carrying handle to the two rims. Each arm previously
  // ended in mid-air over the empty centre of the basket.
  for (const dir of [-1, 1])
    box(ink, -1.72 + dir * 0.186, 1.347, -1.49, 0.029, 0.028, 0.34);
  const drink = (x: number, z: number, base: number, color: number) => {
    round(color, x, base + 0.112, z, 0.091, 0.224);
    round(ivory, x, base + 0.128, z, 0.093, 0.084);
    round(color, x, base + 0.254, z, 0.048, 0.06);
    round(steel, x, base + 0.292, z, 0.051, 0.016);
    box(color, x, base + 0.126, z + 0.046, 0.038, 0.026, 0.003);
  };
  drink(-1.722, -1.566, 1.15, 0x47694b);
  drink(-1.829, -1.566, 1.15, 0x9b422b);
  drink(-1.06, -1.61, 1.11, 0x456682);
  // Folded cartons on the conveyor, with the seam above both sloping faces.
  for (const [x, c] of [
    [-1.327, 0xc17430],
    [-1.201, 0x4c796e]
  ]) {
    box(ivory, x, 1.202, -1.418, 0.11, 0.184, 0.088);
    box(c, x, 1.196, -1.418, 0.111, 0.093, 0.089);
    for (const side of [-1, 1])
      box(
        ivory,
        x,
        1.312,
        -1.418 + side * 0.022,
        0.11,
        0.007,
        0.058,
        side * 0.68
      );
    box(c, x, 1.338, -1.418, 0.111, 0.018, 0.008);
  }
  // Belt guides, scanner and receipt. No prices or store-specific inventory.
  for (const side of [-1, 1])
    box(steel, -1.31, 1.11, -1.49 + side * 0.23, 1.68, 0.03, 0.016);
  box(steel, -0.66, 1.125, -1.42, 0.276, 0.03, 0.167);
  box(ink, -0.66, 1.142, -1.42, 0.202, 0.006, 0.117);
  r.part('glow', 0xdf514b, -0.66, 1.146, -1.42, 0.165, 0.002, 0.005);
  box(ivory, -0.66, 1.443, -1.64, 0.1, 0.082, 0.004, 0.28);
  for (let i = 0; i < 5; i++)
    box(
      ink,
      -0.66,
      1.423 + i * 0.01,
      -1.643 + i * 0.00285,
      0.08 - (i % 3) * 0.013,
      0.003,
      0.002,
      0.28
    );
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

function frames({ r }: Kit) {
  // Compact fitting mirror at the far end, beside the stepped trays.
  r.box(ink, -2.187, 1.057, -1.566, 0.133, 0.024, 0.238);
  r.box(steel, -2.187, 1.227, -1.566, 0.027, 0.341, 0.027);
  r.box(ink, -2.187, 1.506, -1.566, 0.195, 0.298, 0.028, -0.09);
  r.box(0xadc5cb, -2.187, 1.506, -1.55, 0.178, 0.276, 0.012, -0.09);
  // Three staggered trays with separate temples, rims and bridges.
  for (let j = 0; j < 3; j++) {
    const z = -1.29 - j * 0.17,
      y = 1.088 + j * 0.107;
    r.box(ink, -1.28, (1.045 + y) / 2, z, 1.65, y - 1.045, 0.164);
    for (let i = 0; i < 6; i++) {
      const x = -1.945 + i * 0.265,
        c = i % 2 ? brass : 0x9e7151;
      r.box(c, x, y + 0.046, z + 0.054, 0.036, 0.007, 0.008);
      for (const dir of [-1, 1]) {
        r.part('ring', c, x + 0.047 * dir, y + 0.044, z + 0.054, 0.076, 0.062, 0.032);
        r.box(c, x + 0.083 * dir, y + 0.035, z, 0.008, 0.01, 0.126, -0.29);
      }
    }
  }
}
function brochures({ r, round, pick }: Kit) {
  // A travel desk with a tilted globe and tiered brochure rail.
  round(ink, -1.77, 1.072, -1.48, 0.264, 0.05);
  round(brass, -1.77, 1.178, -1.48, 0.035, 0.192);
  r.part('fruit', 0x51889d, -1.77, 1.371, -1.48, 0.416, 0.416, 0.416);
  r.part('ring', brass, -1.77, 1.371, -1.48, 0.56, 0.56, 0.108, 0, 0.85, 0.31);
  // Stylised land patches on the desk globe.
  for (const a of [-0.75, 0.18, 0.98]) {
    r.part(
      'fruit',
      0x9fac68,
      -1.77 + Math.sin(a) * 0.194,
      1.37 + 0.06 * Math.sin(a * 3),
      -1.48 + Math.cos(a) * 0.194,
      0.106,
      0.157,
      0.033,
      0,
      a,
      0.27
    );
  }
  for (let i = 0; i < 2; i++) {
    const y = 1.077 + 0.11 * i,
      z = -1.345 - i * 0.136;
    r.box(ink, -0.929, (y + 1.045) / 2, z, 0.795, y - 1.045, 0.127);
    for (let j = 0; j < 4; j++) {
      const x = -1.211 + j * 0.188;
      r.box(pick(), x, y + 0.141, z, 0.163, 0.28, 0.029, -0.19);
      r.box(ivory, x, y + 0.204, z + 0.006, 0.123, 0.026, 0.008, -0.19);
    }
  }
}
function handsets({ r, pick }: Kit) {
  r.box(ivory, -1.28, 1.082, -1.45, 1.56, 0.069, 0.346);
  for (let i = 0; i < 5; i++) {
    const x = -1.85 + i * 0.285;
    r.box(ink, x, 1.142, -1.45, 0.121, 0.05, 0.127);
    r.box(ink, x, 1.247, -1.45, 0.119, 0.221, 0.024, -0.29);
    r.part('glow', pick(), x, 1.247, -1.436, 0.105, 0.197, 0.006, -0.29);
    r.box(ink, x, 1.341, -1.464, 0.036, 0.014, 0.009, -0.29);
    for (const dx of [-0.032, 0, 0.032]) r.box(ivory, x + dx, 1.18, -1.412, 0.02, 0.02, 0.005, -0.29);
    r.box(steel, x, 1.124, -1.324, 0.136, 0.016, 0.046);
  }
}

// Espresso cups and the drip tray sit below each group head. The grinder
// stands at the end of the machine, clear of the entrance sightline.
function espresso({ r, round, accent }: Kit) {
  const { box } = r;
  box(ink, -1.167, 1.09, -1.464, 0.864, 0.09, 0.456);
  box(ink, -1.167, 1.34, -1.646, 0.864, 0.46, 0.092);
  r.part('metal', 0xcac2b7, -1.167, 1.52, -1.46, 0.89, 0.21, 0.43);
  box(accent, -1.167, 1.546, -1.241, 0.884, 0.097, 0.013);
  box(ink, -1.167, 1.636, -1.46, 0.864, 0.022, 0.421);
  for (let i = -6; i <= 6; i++) box(steel, -1.167 + i * 0.059, 1.14, -1.41, 0.033, 0.01, 0.277);
  for (const x of [-1.36, -0.979]) {
    round(steel, x, 1.394, -1.39, 0.145, 0.057);
    round(ink, x, 1.352, -1.39, 0.133, 0.03);
    round(steel, x, 1.322, -1.39, 0.031, 0.035);
    box(ink, x, 1.354, -1.292, 0.04, 0.039, 0.159);
    round(ivory, x, 1.199, -1.388, 0.097, 0.108);
    round(0x57290f, x, 1.252, -1.388, 0.084, 0.005);
    r.part('ring', ivory, x + 0.059, 1.202, -1.388, 0.057, 0.061, 0.065);
    for (const dx of [-0.084, -0.028, 0.028, 0.084])
      r.part('glow', dx < 0 ? 0x80deaf : ivory, x + dx, 1.537, -1.232, 0.026, 0.019, 0.012);
  }
  const x = -1.846;
  round(ink, x, 1.077, -1.48, 0.308, 0.064);
  round(steel, x, 1.237, -1.48, 0.194, 0.263);
  box(ink, x, 1.318, -1.36, 0.12, 0.059, 0.13);
  round(ink, x, 1.366, -1.48, 0.238, 0.031);
  round(0x623925, x, 1.478, -1.48, 0.227, 0.198);
  round(ink, x, 1.584, -1.48, 0.241, 0.026);
}
function rolls({ r }: Kit, x: number, y: number, z: number, j: number) {
  if (y < 1.4 && j % 2 === 0) {
    // Sandwich rolls, scored on the crown.
    for (const dx of [-0.055, 0.055]) {
      r.part('fruit', 0xc27739, x + dx, y - 0.101, z, 0.111, 0.088, 0.144);
      r.box(0xfedda7, x + dx, y - 0.06, z, 0.016, 0.009, 0.068, 0, 0.23);
    }
  } else if (j % 3 === 0) {
    // A braided loaf.
    for (let i = -1; i <= 1; i++)
      r.part(
        'fruit',
        i === 0 ? 0xc4722f : 0xe2a453,
        x + i * 0.059,
        y - 0.094,
        z,
        0.113,
        0.102,
        0.147,
        0,
        -0.26
      );
  } else {
    r.part('fruit', j % 2 ? 0xe5ae57 : 0xb26932, x, y - 0.0925, z, 0.237, 0.105, 0.161);
    for (const dx of [-0.056, 0, 0.056])
      r.box(0xf8cf80, x + dx, y - (dx ? 0.05 : 0.042), z, 0.014, 0.013, 0.078, 0, 0.34);
  }
}
function gelato({ r }: Kit, x: number, y: number, z: number, j: number) {
  const color = [0x71361a, 0xedb9a1, 0xfce3b3, 0xb2c777, 0x99495a, 0xffdf55][j];
  r.box(color, x, y - 0.116, z, 0.234, 0.053, 0.172);
  for (const dx of [-0.054, 0.054]) r.part('fruit', color, x + dx, y - 0.082, z, 0.124, 0.09, 0.176);
}
function antipasti(kit: Kit, x: number, y: number, z: number, j: number) {
  if (j % 2) {
    cheese(kit, x, y, z, j);
    return;
  }
  for (let i = 0; i < 4; i++) {
    kit.round(0x97362e, x + (i - 1.5) * 0.036, y - 0.135 + i * 0.016, z, 0.124, 0.016);
    kit.round(0xe5c7a5, x + 0.019 + (i - 1.5) * 0.036, y - 0.126 + i * 0.016, z + 0.02, 0.019, 0.003);
  }
}
function styling({ r, round, accent }: Kit) {
  const { box } = r;
  box(ink, -1.325, 1.058, -1.46, 1.31, 0.026, 0.347);
  for (const x of [-1.825, -1.58]) {
    round(accent, x, 1.195, -1.459, 0.142, 0.248);
    round(steel, x, 1.362, -1.459, 0.055, 0.088);
    box(ink, x, 1.423, -1.455, 0.054, 0.036, 0.164);
    box(steel, x, 1.417, -1.366, 0.042, 0.032, 0.017);
  }
  round(steel, -1.285, 1.167, -1.476, 0.205, 0.195);
  for (const dx of [-0.039, 0.039]) {
    box(ink, -1.285 + dx, 1.298, -1.476, 0.03, 0.22, 0.039, 0, 0, -dx * 4);
    round(0x8d5530, -1.285 + dx * 1.48, 1.441, -1.476, 0.106, 0.106);
  }
  // Display clippers in their charging base.
  box(accent, -0.888, 1.108, -1.477, 0.19, 0.074, 0.157);
  box(steel, -0.888, 1.232, -1.477, 0.112, 0.222, 0.08, -0.11);
  box(ink, -0.888, 1.356, -1.489, 0.133, 0.042, 0.061);
  for (let i = -4; i <= 4; i++) box(steel, -0.888 + i * 0.015, 1.381, -1.489, 0.01, 0.025, 0.037);
}
function shirts({ r, pick }: Kit) {
  for (const x of [-1.73, -1.18, -0.63]) {
    for (let i = 0; i < 4; i++) {
      const y = 1.078 + i * 0.066;
      r.box(pick(), x, y, -1.49, 0.444, 0.065, 0.412);
      r.box(ivory, x + 0.133, y, -1.281, 0.066, 0.035, 0.008);
    }
    for (const side of [-1, 1])
      r.box(ivory, x + side * 0.055, 1.336, -1.584, 0.096, 0.046, 0.125, 0, side * 0.48);
    r.box(ivory, x, 1.311, -1.409, 0.034, 0.01, 0.221);
  }
}
function books({ r, pick }: Kit) {
  for (let i = 0; i < 4; i++) {
    const x = -1.86 + i * 0.39,
      h = i % 2 ? 0.444 : 0.387;
    r.box(ink, x, 1.063, -1.489, 0.328, 0.036, 0.305);
    r.box(pick(), x, 1.081 + h / 2, -1.49, 0.313, h, 0.07, -0.212);
    r.box(ivory, x, 1.147 + h / 2, -1.464, 0.25, 0.076, 0.02, -0.212);
    r.box(ink, x, 1.147 + h / 2, -1.45, 0.214, 0.012, 0.009, -0.212);
    r.box(ink, x, 1.113, -1.39, 0.336, 0.067, 0.019);
  }
}
function reading({ r, accent, pick }: Kit) {
  for (let j = 0; j < 5; j++) {
    r.box(pick(), -1.731, 1.077 + 0.064 * j, -1.481, 0.353, 0.064, 0.45);
    r.box(ivory, -1.731, 1.077 + 0.064 * j, -1.258, 0.334, 0.044, 0.007);
  }
  for (const dir of [-1, 1]) {
    const x = -0.972 + dir * 0.18;
    r.box(accent, x, 1.086, -1.496, 0.367, 0.019, 0.451, 0, 0, dir * 0.163);
    r.box(ivory, x, 1.121, -1.496, 0.349, 0.054, 0.422, 0, 0, dir * 0.163);
    for (let i = -3; i <= 3; i++)
      r.box(0x625d58, x - 0.005 * dir, 1.151, -1.496 + i * 0.043, 0.275, 0.005, 0.009, 0, 0, dir * 0.163);
  }
}
function pumps({ r, pick, round }: Kit) {
  for (let j = 0; j < 5; j++) {
    const x = -1.88 + j * 0.288,
      y = j % 2 ? 1.33 : 1.4;
    round(pick(), x, (1.045 + y) / 2, -1.477, 0.194, y - 1.045);
    round(ivory, x, 1.19, -1.477, 0.197, 0.11);
    round(steel, x, y + 0.028, -1.477, 0.062, 0.056);
    r.box(ink, x + 0.032, y + 0.065, -1.477, 0.139, 0.029, 0.043);
  }
}
function lipstick({ r, round }: Kit) {
  r.box(ink, -1.253, 1.076, -1.48, 1.079, 0.062, 0.276);
  const shades = [0x792638, 0xec977b, 0xe85c54, 0xda294f, 0xb34468, 0xc77950, 0x892443];
  for (const [j, c] of shades.entries()) {
    const x = -1.679 + 0.142 * j;
    round(ink, x, 1.169, -1.48, 0.068, 0.136);
    round(brass, x, 1.246, -1.48, 0.059, 0.059);
    round(c, x, 1.311, -1.48, 0.043, 0.079);
    r.part('fruit', c, x, 1.351, -1.48, 0.042, 0.027, 0.042, 0, 0, 0.37);
  }
}
function helmets({ r, pick }: Kit) {
  for (const x of [-1.73, -1.15, -0.57]) {
    r.part('fruit', pick(), x, 1.232, -1.472, 0.43, 0.322, 0.489);
    r.box(ink, x, 1.108, -1.465, 0.32, 0.126, 0.303);
    for (const dx of [-0.094, 0, 0.094])
      r.part('fruit', ink, x + dx, 1.35 - (dx ? 0.019 : 0), -1.421, 0.044, 0.057, 0.231, -0.22);
    r.box(ink, x, 1.211, -1.268, 0.371, 0.042, 0.155, 0.122);
  }
}
function pendants({ r, round, accent }: Kit) {
  for (const x of [-1.747, -1.271, -0.795]) {
    round(ink, x, 1.068, -1.496, 0.324, 0.046);
    r.part('fruit', accent, x, 1.232, -1.496, 0.401, 0.365, 0.225);
    round(accent, x, 1.408, -1.496, 0.175, 0.154);
    // Link the shoulders to the centre of the pendant clear of the velvet.
    for (const dir of [-1, 1]) {
      r.box(brass, x + dir * 0.079, 1.326, -1.396, 0.012, 0.245, 0.012, -0.249, 0, -dir * 0.709);
    }
    r.part('ring', brass, x, 1.193, -1.364, 0.095, 0.113, 0.11);
    r.part('fruit', ivory, x, 1.193, -1.362, 0.058, 0.065, 0.034);
  }
}
function bouquets({ r, pick, round }: Kit) {
  for (const x of [-1.76, -1.261, -0.762]) {
    round(0xba7f55, x, 1.145, -1.461, 0.231, 0.2);
    round(ivory, x, 1.218, -1.461, 0.243, 0.04);
    const c = pick();
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI) / 3,
        dx = i === 6 ? 0 : 0.136 * Math.cos(a),
        dz = i === 6 ? 0 : 0.136 * Math.sin(a);
      const y = i === 6 ? 1.514 : 1.447;
      r.box(
        0x395e31,
        x + dx * 0.712,
        1.336,
        -1.461 + dz * 0.712,
        0.028,
        i === 6 ? 0.352 : 0.282,
        0.028,
        dz * 2.7,
        0,
        -dx * 2.7
      );
      r.part('fruit', i === 6 ? ivory : c, x + dx, y, -1.461 + dz, 0.148, 0.164, 0.153);
    }
  }
}
function sneakers({ r, accent }: Kit) {
  for (const [i, x] of [-1.65, -0.897].entries()) {
    const h = i ? 0.075 : 0.246;
    r.box(i ? accent : ink, x, 1.045 + h / 2, -1.462, 0.656, h, 0.384);
    r.box(ivory, x - 0.166, 1.045 + h / 2, -1.267, 0.21, 0.048, 0.01);
    const y = 1.045 + h;
    r.box(ivory, x, y + 0.029, -1.452, 0.582, 0.058, 0.243);
    r.part('fruit', i ? ink : accent, x, y + 0.104, -1.452, 0.573, 0.15, 0.238);
    r.box(i ? ink : accent, x + 0.156, y + 0.146, -1.452, 0.238, 0.203, 0.223);
    r.part('fruit', ink, x + 0.167, y + 0.246, -1.452, 0.186, 0.029, 0.147);
    for (let j = 0; j < 4; j++)
      r.box(ivory, x - 0.119 + j * 0.043, y + 0.171 + j * 0.004, -1.452, 0.015, 0.015, 0.168, 0, 0.14);
    r.box(ivory, x + 0.093, y + 0.118, -1.339, 0.216, 0.038, 0.011, 0, 0, 0.3);
  }
}
function dumbbells({ r }: Kit) {
  for (const [i, x] of [-1.757, -1.253, -0.749].entries()) {
    const d = 0.269 - 0.046 * i;
    r.part('round', steel, x, 1.045 + d / 2, -1.46, 0.075, 0.427, 0.075, 0, 0, halfPi);
    for (const dir of [-1, 1]) {
      r.part(
        'round',
        [0xd4574c, 0x398d72, 0x477698][i],
        x + 0.139 * dir,
        1.045 + d / 2,
        -1.46,
        d,
        0.117,
        d,
        0,
        0,
        halfPi
      );
    }
  }
}
function tyre({ r }: Kit) {
  const x = -1.31,
    y = 1.38;
  r.part('ring', ink, x, y, -1.48, 0.626, 0.626, 0.887);
  r.part('round', steel, x, y, -1.48, 0.398, 0.134, 0.398, halfPi);
  r.part('round', ink, x, y, -1.406, 0.353, 0.024, 0.353, halfPi);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    r.box(0x30383e, x + 0.312 * Math.cos(a), y + 0.312 * Math.sin(a), -1.48, 0.021, 0.121, 0.144, 0.17, 0, a);
    if (i < 6) r.box(steel, x, y, -1.383, 0.357, 0.021, 0.015, 0, 0, a);
  }
  r.part('round', brass, x, y, -1.371, 0.092, 0.044, 0.092, halfPi);
}
function headphones({ r, accent, round }: Kit) {
  for (const x of [-1.751, -1.27, -0.789]) {
    round(ink, x, 1.063, -1.452, 0.276, 0.036);
    round(steel, x, 1.235, -1.452, 0.039, 0.329);
    r.box(ink, x, 1.416, -1.452, 0.152, 0.049, 0.088);
    for (let i = 0; i < 10; i++) {
      const a = ((i + 0.5) * Math.PI) / 10;
      r.box(
        ink,
        x + 0.14 * Math.cos(a),
        1.308 + 0.14 * Math.sin(a),
        -1.452,
        0.049,
        0.027,
        0.079,
        0,
        0,
        a - halfPi
      );
    }
    for (const dir of [-1, 1]) {
      r.part('round', accent, x + 0.139 * dir, 1.261, -1.452, 0.172, 0.074, 0.172, 0, 0, halfPi);
      r.part('round', ink, x + 0.082 * dir, 1.261, -1.452, 0.181, 0.051, 0.181, 0, 0, halfPi);
    }
  }
}
