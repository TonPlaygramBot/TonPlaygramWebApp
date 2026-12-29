# Tirana 27 · Career në Tiranë

[Banka dhe Rruga e Kavajës · pamjet e shkurtit 2026, krahasimet në Career dhe testet](qendra-2026.md)

Baza e krahasimit është `d4f241a7`. Ndryshimet qëndrojnë në degën e punës. Provë në Chromium me SwiftShader në Linux. Shifrat nuk janë matje në telefon fizik.

## Ambientet e bizneseve

[Burimet e verifikuara dhe datat](referenca.md) dallojnë pamjen e një filiali nga produktet që shet rrjeti. Pamjet vijnë nga komponenti i lojës `BusinessVisit` në një mjedis prove me WebGL, qytetarët GLB të lojës, të njëjtën derë, lëvizje dhe ndriçim ditën. U provuan 20 ambiente të ndryshme me një vizitë të përsëritur, hapje, afrim dhe dalje. Provat nuk përshkuan çdo rrugë deri te dera.

| Dega në hartë | Para | Pas |
|---|---|---|
| SPAR · Himë Kolli, 390 × 844 | ![Para](spar-before.png) | ![Pas](spar-after.png) |
| Mulliri · Myslym Shyri, 390 × 844 | ![Para](mulliri-before.png) | ![Pas](mulliri-after.png) |
| Digicom · Bulevardi Zogu i Parë, 360 × 800 | ![Para](digicom-before.png) | ![Pas](digicom-after.png) |
| DigitAlb · Medar Shtylla, 360 × 800 | ![Para](digitalb-before.png) | ![Pas](digitalb-after.png) |
| Western Union · Bardhok Biba, 390 × 844 | ![Para](western-before.png) | ![Pas](western-after.png) |

Matja me `cd webapp && ./node_modules/.bin/vite-node scripts/tirana/auditCareerRooms.ts --rows` kontrollon të njëjtat 3 137 hyrje kandidate të arkivit © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Çdo ambient ndërtohet kur hapet. Prova kontrollon 60 pika kalimi për dhomë. Nuk përfshin tabelat dhe personazhet në statistikat e mobilimit.

| Tregues | Para | Pas |
|---|---:|---:|
| Kategori me rregull në regjistrin e mobilimit | 76 | 99 |
| Hyrje me rregull në regjistër | 1 927 | 3 137 |
| Hyrje me hollësi nga burime për markën ose degën | 100 | 221 |
| Trekëndësha mesatarisht për mobilimin | 10 935,59 | 10 659,13 |
| Maksimumi i trekëndëshave | 20 866 | 20 446 |
| Maksimumi i grupeve të instancave | 10 | 10 |
| Maksimumi i instancave | 762 | 874 |

Kalimi në regjistër përfshin edhe disa pajisje ekzistuese, si stendat e syzeve dhe të telefonave. Numri i trekëndëshave ndryshoi në 2 323 dhoma. Në 1 641 u ul dhe në 682 u rrit. Për 121 hyrje të tjera u përdorën 48 përputhje Big Market, 21 SPAR, 16 Mulliri, 13 Conad, 12 Western Union, 7 DigitAlb, 3 Digicom dhe një KMY. Emri dhe lloji i aktivitetit duhet të përputhen. Për KMY kërkohet edhe identifikuesi i pikës. Asnjë fotografi, e dhënë klienti ose vlerësim nuk ngarkohet në lojë. Shërbimet financiare janë vetëm dekor. Ambientet janë interpretime artistike të të dhënave të disponueshme.

## Koha e procesorit për dukshmërinë

Në `/games/tiranastreets?mode=ai&activity=street-career` u përdor komponenti i rrugës `BlackwaterNovember` me orën e fiksuar në mesditë, profilin ekonomik, ekran 360 × 800 dhe buffer 324 × 720. Testi krahason vetëm përzgjedhjen dhe kthimin e përkohshëm të indekseve në 14 grupe statike. Simulimi mbahet i ngrirë. I njëjti renderues vizaton me implementimin e bazës dhe me kandidatin, me kopje identike të gjeometrisë. Krahasimi bëhet përpara ndryshimit të Bankës dhe kalimit në Kavajë.

| Këndi | Para | Pas | Thirrje vizatimi · trekëndësha, për të dy |
|---|---|---|---:|
| Bar Aleanca | ![Para](front-before.png) | ![Pas](front-after.png) | 382 · 684 798 |
| Pamje anësore | ![Para](diagonal-before.png) | ![Pas](diagonal-after.png) | 506 · 1 320 410 |

Katër kënde dhanë çifte PNG identike sipas SHA-256. Në dy këndet e tjera numrat ishin 509 · 1 296 942 dhe 394 · 544 980. Pamjet e kthyera shërbejnë vetëm për barazinë e pikselëve në skenën e ngrirë.

| Lëvizja e lentes | Prova 1, ms para → pas | Prova 2 | Prova 3 |
|---|---:|---:|---:|
| E ngadaltë | 1,258 → 0,334 | 1,416 → 0,586 | 1,481 → 0,858 |
| Kthesë | 2,906 → 0,774 | 1,708 → 0,538 | 8,534 → 1,824 |
| E shpejtë | 4,809 → 1,269 | 1,719 → 0,506 | 2,715 → 0,825 |

Për çdo matje u alternuan 10 seri me 80 pozicione, u përjashtuan 3 seritë e ngrohjes dhe u mor mediana e 7 mesatareve të serive. Për hapin t nga 0 në 79, me s përkatësisht 0,0005, 0,04 dhe 0,12, u shtuan `4*t*s` në z dhe `1.5*sin(t*s)` në rrotullimin Y të kamerës fillestare pranë (123,669, 160,034). U matën `select(camera,false)` dhe `restore()`. Ngarkesa e CPU-së në mjedisin e përbashkët luhatej. Matja nuk përfshin GPU-në, simulimin e lojës ose ngarkimin fillestar dhe nuk parashikon FPS në Android apo iOS.

Faqet që nuk ndryshojnë ruajnë prefiksin e indekseve. Testi i dukshmërisë përdor planet aktuale të kamerës edhe gjatë lëvizjeve shumë të vogla. Kur hijet janë aktive, ndërtesat jashtë pamjes mund të hedhin hije brenda saj. Kushtet për hijet ruhen. Nuk u ndryshuan cilësia, rezolucioni, kufiri i FPS ose kontrollet.
