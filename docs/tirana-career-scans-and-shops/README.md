# Tirana 27 · Avatar Studio dhe bizneset në Career

Krahasimet përdorin kodin e lojës në Chromium me SwiftShader. Për çdo çift u mbajtën të njëjta kamera, ndriçimi dhe hyrjet. Baza është `c3d1b1a0`. Pamjet rrjedhin nga skenat e izoluara të aplikacionit. Mbeten për t'u provuar një xhiro e plotë në qytet dhe performanca në telefon fizik.

## Koka e skanuar

Katër pamje të modelit të provës së studios, 1300 × 1450 px secila, kaluan përmes `scanSet`, eksportit GLB dhe rihapjes me `headScene`. Këndet e matura për tri fotot e fytyrës ishin −31°, 4° dhe 38°. Krahasimet më poshtë janë renderime të modelit të rihapur në 536 × 536 px.

| Detaji | Para | Pas |
|---|---|---|
| Lidhja e nofullës me qafën | ![Nofulla para](beard-before.webp) | ![Nofulla pas](beard-after.webp) |
| Flokët pas kokës | ![Flokët para](hair-before.webp) | ![Flokët pas](hair-after.webp) |
| Profili dhe veshi | ![Profili para](right-before.webp) | ![Profili pas](right-after.webp) |
| Vija e flokëve | ![Balli para](above-before.webp) | ![Balli pas](above-after.webp) |

- Bashkimi i qafës përdor hapa të plotë të rrjetës. Prova e re dështoi në brinjën 386–531 përpara korrigjimit. Tani kontrollon të 168 brinjët e jashtme të hapjes. I njëjti GLB i rihapur me kodin e korrigjuar e mbylli çarjen nën mjekër.
- Konturi i veshit përshtatet në disa lartësi. Në tetë çifte konturesh sintetike, gabimi mesatar absolut i projeksionit përballë ra nga 0,305 në 0,164 mm dhe anash nga 0,848 në 0,608 mm në shkallën e modelit të provës. Këto shifra përshkruajnë konturin artificial. Saktësia anatomike te njerëzit mbetet e pamatur.
- Studio lexon pjesë të maskuara nga fotot origjinale të ballit dhe zverkut. Dy prerjet shtesë zënë deri 2,25 MiB të dhëna të përkohshme RGBA. Tekstura e pasme ngushtohet bashkë me koordinatat UV pranë pikës ku bashkohen fijet. Rezolucioni përfundimtar mbetet i njëjtë. Mbeten disa zona të buta pranë veshëve dhe shtrembërim i vogël në flokë.
- Për të përfituar detajet e reja të fotografive, rikrijo avatarin nga katër pamje me dritë të njëtrajtshme, veshët dhe qafën të dukshme. Për dy pamjet anësore përdor kthesa rreth 30–45°. Pjesët e fshehura vlerësohen nga modeli bazë. Pamja bazë e Turit nuk ndryshon.

## Vitrinat

Në Career, xhami merr ngjyrën e horizontit, qiellit dhe rrugës sipas motit dhe orës. Profili ekonomik anashkalon detajin e imët të guarnicionit. Reflektimi është përafrim lokal në material. Nuk shtohet kamerë reflektimi. Pamjet u morën në `StreetLifeLayer` në 840 × 600 px, 3,57 m para xhamit. Të katër vendet u provuan në orën 12 dhe 19 me vlera të kontrolluara të qiellit. Tabela jep thirrjet e vizatimit dhe trekëndëshat e shtresës së dukshme, të pandryshuar në çdo çift.

| Vendndodhja | Para | Pas |
|---|---|---|
| Bar Foster · node/4406511693 · mbrëmje · 16 / 32 145 | ![Foster para](foster-night-before.webp) | ![Foster pas](foster-night-after.webp) |
| Optika Tirana · node/4192480800 · ditë · 14 / 32 542 | ![Optika para](optika-day-before.webp) | ![Optika pas](optika-day-after.webp) |
| Masati · node/4191934272 · ditë · 14 / 33 462 | ![Masati para](masati-day-before.webp) | ![Masati pas](masati-day-after.webp) |
| Spar Express · node/4549925244 · mbrëmje · 13 / 37 993 | ![Spar para](spar-night-before.webp) | ![Spar pas](spar-night-after.webp) |

## Nga brenda

`BusinessInterior` në 870 × 590 px me punonjësin e lojës. Shkalla e drurit dhe e suvasë ndjek dimensionet e objekteve. Dyshemeja përdor 16 variante guri. Te marketet u shtuan shporta, produkte, skaneri dhe kuponi. Emrat dhe vendet vijnë nga harta e projektit. Mobilimi është interpretim sipas llojit të biznesit. Përputhja me ambientet private reale nuk është verifikuar.

| Ambienti | Para | Pas |
|---|---|---|
| ECO market · node/4554649219 · 13 thirrje, 24 847 → 25 735 trekëndësha | ![Kasa para](market-before.webp) | ![Kasa pas](market-after.webp) |
| Le Blanche · node/3508550545 · 14 thirrje, 19 537 trekëndësha | ![Banaku para](cafe-before.webp) | ![Banaku pas](cafe-after.webp) |
| Le Blanche · dyshemeja · 12 thirrje, 16 996 trekëndësha | ![Guri para](floor-before.webp) | ![Guri pas](floor-after.webp) |

Kontrolli automatik provoi 3 177 ambiente kandidate në 104 kategori, me 60 pika kalimi për secilin. Te 363 kasa u shtuan nga 888 trekëndësha pa rritur numrin e grupeve të vizatimit. Kufiri i matur për mobilimin statik mbeti 10 grupe dhe 20 446 trekëndësha. Qasja nga rruga për çdo adresë kërkon verifikim të veçantë.

Teksturat e reja kanë së bashku 53 412 bajte kundrejt 61 843 për drurin e mëparshëm. Dyshemeja kaloi nga një teksturë procedurale 128² në një hartë të ngarkuar 512². Kjo shton një kërkesë për skedar dhe afërsisht 1,25 MiB për mipmap-et me bazë RGBA8, përfshirë nivelin bazë. Materialet me ngjyrë mbeten të përdorshme kur shkarkimi dështon.

### Burimet dhe riprodhimi

Të dhënat e fasadave vijnë nga arkivi i projektit `streetLifeData.mjs` i datës 2026-09-10, [© OpenStreetMap contributors, ODbL](https://www.openstreetmap.org/copyright). Materialet [Oak Veneer 01](https://polyhaven.com/a/oak_veneer_01) dhe [Marble 01](https://polyhaven.com/a/marble_01) janë nga Poly Haven, [CC0](https://polyhaven.com/license). Burimet janë tashmë në projekt. Për të rigjeneruar dy skedarët WebP dhe për të kontrolluar ndryshimet përdor këto komanda nga rrënja.

```sh
node webapp/src/games/tiranastreets-november/street-career/city/prepareRoomFinishes.mjs
node --test test/tiranaShopWindows.test.mjs test/tiranaShopFixtures.test.mjs
npm --prefix webapp run test:navigation -- shared/avatarScanner ShopWindowLayer BusinessDoorRuntime ShopFinish BusinessInterior.navigation TradeRooms.navigation LocalShop.navigation --maxWorkers=1 --minWorkers=1 --testTimeout=125000
(cd webapp && ./node_modules/.bin/vite-node scripts/tirana/auditCareerRooms.ts --rows)
```
