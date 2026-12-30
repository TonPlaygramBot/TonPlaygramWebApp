# Tirana 27 · Klubet, parqet dhe personazhet e Career

Hap `/games/tiranastreets?mode=ai&activity=street-career` dhe zgjidh **Tirana Live → Clubs**. Filtro sipas lojës ose zgjidh **Park tables · Murlan & Domino**. Ndiq udhëzimin në këmbë te hyrja e klubit ose te tavolina. Hape ambientin me butonin që shfaqet në ekran. Zgjidh lojën, luaj dhe kthehu te tavolina e ruajtur. Për të parë kthimin te e njëjta tavolinë, provo Dominon në Parkun Ali Demi dhe pastaj Murlanin te Parku i Galerisë.

## Çfarë përmban harta

- 23 hyrje klubesh në fasada, 12 parqe me nga dy tavolina, dy fusha tenisi, dy pika garash në sheshe dhe Piramida. Aktivitetet përdorin katalogun ekzistues. Te hyrjet hapet pamja e sallës 3D dhe prej saj loja. Ecja e lirë brenda çdo salle mbetet për zhvillim.
- Pozicionet e klubeve janë zgjedhje të lojës. Konturet e ndërtesave, shtigjet dhe parqet vijnë nga harta e projektit, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Koordinatat janë në metra në sistemin e Career. Pikat e vjetra të takimeve dhe misioneve ruhen.
- Tabelat e jashtme dhe orenditë ngarkohen kur afrohesh brenda 110 m dhe hiqen përtej 125 m. Modeli i tavolinës për sallën ngarkohet në vizitë. Filtri dhe GPS punojnë edhe kur modeli i hyrjes mungon.

## Kontrolle vizuale në Chromium me SwiftShader

Pamje të izoluara nga komponentët e lojës në 560 × 680. Sfondi neutral përdoret për të kontrolluar kontaktin me duart, tekstin, përmasat dhe drejtimin e figurës. Prova e plotë e qytetit në të njëjtin kompjuter nuk arriti te kontrolli i lojtarit brenda 350 sekondave. Mesazhi i fundit ishte “Adding textured city facades…”. Logu tregoi edhe kërkesa HTTP 404. Shkaku i vonesës mbetet i pakonfirmuar.

| Hekurani | Baca | Agroni | Arben Kola |
|---|---|---|---|
| ![Tabela e Hekuranit](hekuran.webp) | ![Flamuri i Bacës](baca.webp) | ![Flamuri i Agronit](agron.webp) | ![Flamuri i Arbenit](arben.webp) |

Pamjet përdorin modelet dhe flamujt ekzistues. Personazhet e turmës lëshojnë shtizën kur u duhen duart për veprime të tjera. Modelet me 22 nyje nuk kanë skelet të veçantë për gishtat. Testi mat pëllëmbët dhe kontaktin me shtizën.

Shtiza vazhdon afërsisht 12 cm poshtë dorës së dytë. Kur era dobësohet, pala e lirë bie dhe mblidhet. Kur forcohet, vala përhapet nga shtiza drejt skajit të pëlhurës. Testet krahasojnë formën në 30, 60 dhe 120 përditësime për sekondë. Opsioni për lëvizje të reduktuar e mban flamurin të qetë.

| Gjatë mbledhjes | Në pala | Duke u hapur |
|---|---|---|
| ![Baca 5 s](baca5.webp) | ![Baca 8 s](baca8.webp) | ![Baca 12 s](baca12.webp) |

| Hyrja në Bllok | Murlan | Domino |
|---|---|---|
| ![Hyrja e klubit](door.webp) | ![Tavolina e letrave](murlanroyale.webp) | ![Tavolina e dominosë](domino-royal.webp) |

Hyrja përdori 2 thirrje vizatimi dhe 494 trekëndësha. Murlani përdori 1 thirrje dhe 684 trekëndësha, Domino 1 thirrje dhe 1 488 trekëndësha. Numrat vlejnë për secilin objekt veçmas.

## Riprodhimi i testeve

Nga rrënja e projektit me Node dhe varësitë e webapp të instaluara, ekzekuto këto komanda.

```bash
C=webapp/src/games/tiranastreets-november/street-career/city
node --test "$C/venues.test.mjs" test/tiranaOneCity.test.mjs test/tirana27-career-rally-delivery.test.mjs
node --test test/tiranaBoundaryFinishes.test.mjs test/tiranaYardGateArt.test.mjs test/tiranaCityCompletionRuntime.test.mjs
node --test "$C/neutralVenueFlag.test.mjs" "$C/venueGuestPolicy.test.mjs"
node "$C/neutralGuestPlacard.qa.mjs"
npm --prefix webapp run test:navigation -- CareerMarchGuests VenuePanel RallyDelivery VenueFixtures clubTables clubSnooker BusinessVisit ClubDoor FacadeMatrices careerCast --maxWorkers=1 --minWorkers=1 --testTimeout=95000
webapp/node_modules/.bin/tsc -p webapp/tsconfig.street-career.json
```

Në provën e fasadave me 320 dritare të dukshme dhe katër pjesë për dritare, buferët e matricave kërkuan 230 400 bajte në ngarkimin fillestar. Kur dritaret mbetën të njëjta, përditësimi pasues kaloi nga 230 400 në 0 bajte. Ndërrimi i dy vendeve fqinje kërkoi 512 bajte. Kjo provë mat ngarkimin e buferëve. FPS dhe p95 në telefon duhen matur në pajisje reale.
