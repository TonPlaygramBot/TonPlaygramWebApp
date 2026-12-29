# Tirana 27 · Bizneset në Career

Baza e provës është `1e04e947`. Hape `/games/tiranastreets?mode=ai&activity=street-career` në shëtitje të lirë. Në këmbë, afrohu nga trotuari te dera, shtyp **Hyr**, përdor levën dhe rrëshqit gishtin mbi ambient për të kthyer kokën. Në kompjuter funksionojnë edhe WASD dhe shigjetat. Te banaku shtyp **Përshëndet**. Nëse GPS është i lirë, mund të zgjedhësh të kthehesh në rrugë me itinerar drejt sallës ose fushës së lojërave më të afërt në vijë të drejtë. **Dil** të kthen në pozicionin e ruajtur.

Gjatë vizitës pezullohet simulimi i rrugës. Dhoma përdor renderuesin dhe ciklin ekzistues të klubit. Qyteti nuk rindërtohet. Janë mjedise të veçanta me ecje, kufij mobiliesh dhe punonjës. Dritaret e jashtme ruajnë modelet e mëparshme. Përdoren dy personazhe të zakonshme nga ekipi ekzistues i qytetit. Kur modeli vonohet ose dështon, mbeten në dispozicion ecja dhe dalja. Në 12 hollet publike ekzistuese mobiliet shfaqen drejtpërdrejt në qytet, me deri dy thirrje vizatimi për një holl të afërt. Këto hyrje ruajnë gjeometrinë e tyre të kalimit.

## Mbulimi dhe verifikimi

[Shkarko listën e kontrollit](Tirana27-bizneset.html) nga GitHub dhe hape lokalisht. [Pamja e listës në telefon të emuluar](list.png) tregon filtrat dhe lidhjet për kontroll manual. Testuar në Chromium me gjerësi 360 px, me kërkim për Bar Aleanca dhe Myslym Shyri, filtra dhe ndarje në faqe. Nuk u nisën kërkesa të jashtme gjatë kërkimit lokal.

| Të dhënat e projektit | Regjistrime |
| --- | ---: |
| Kandidatë për hyrje në 25 kategori | 3 137 |
| Fasada për kontroll | 327 |
| Pika shtesë në arkivin qendror | 339 |
| Regjistrime shtesë të tabelave, kryesisht banka e hotele | 390 |
| Gjithsej në listë | 4 193 |

Numrat përfaqësojnë regjistrime. I njëjti biznes mund të dalë me identifikues të ndryshëm. Kandidatët janë në 1 893 objekte me 393 emërtime jo të zbrazëta rrugësh. 270 kandidatë janë pa emër. Në 294 raste ekziston orar në simulim. Kur orari mungon, loja lejon hyrjen nëse vitrina dhe dera janë aktive. Qepenat e mbyllur, hyrjet nga pas murit, mungesa e modelit të dyqanit, misionet aktive dhe automjetet e përjashtojnë kërkesën. Klubet e lojërave ruajnë përparësinë. Për 8 objekte me akses tjetër në të njëjtën godinë duhet verifikuar bashkëjetesa në terren. Mbetet për t'u provuar qasja fizike te secila derë. Lista nuk provon mbulimin e gjithë Tiranës.

- © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Të dhënat e rrugëve dhe bizneseve në listë ruajnë këtë licencë. Arkivi qendror i projektit `STREET_SOURCE` është marrë më 10 shtator 2026. Regjistrimet kanë data të ndryshme redaktimi. Bashkohen vetëm burimet e hartës së projektit. Pikat pa hyrje të mbështetur nga modeli mbeten për shqyrtim.
- [Byrektorja e Njësisë 2](../tirana-petro-nini-shop-fittings.md) përdor si referencë fotot pa datë të dhëna nga përdoruesi. Janë interpretuar tabela, pllakat, ngjyrat, pajisja në mur dhe karriget. Pozicioni i hyrjes del nga shkallët e majta. Thellësia, plani, banaku, produktet dhe punonjësit janë artistikë. Ambientet e tjera janë skema sipas aktivitetit.
- Teksturat ekzistuese [ambientCG Wood Floor 070](../../webapp/public/assets/arena/woodfloor070-LICENSE.md) dhe [Poly Haven Plastered Wall 02](../../webapp/public/assets/tirana-streets/materials/storefront-scan-sources.json) janë CC0. Nuk shkarkohen foto të bizneseve në telefon.
- [Business Profile](https://developers.google.com/my-business/reference/businessinformation/rest/v1/accounts.locations/list) liston vendndodhjet për llogarinë përkatëse. [Kushtet e Maps](https://cloud.google.com/maps-platform/terms) kufizojnë nxjerrjen e përmbajtjes dhe gjenerimin e aseteve prej saj. Lidhjet e kërkimit hapin Google Maps vetëm me zgjedhje të lexuesit. Nuk u importua katalog nga Google, nuk u verifikuan të gjitha degët dhe nuk u përdorën foto nga Google si asete.

## Provat vizuale

Hyrja reale e Career përmes BlackwaterNovember në Chromium me WebGL SwiftShader, profili ekonomik. Prova lokale pozicionoi lojtarin pranë hyrjeve. Vizatimi i qytetit të jashtëm tejkaloi kohën e provës dhe u anashkalua për provën e UI dhe të ambienteve. Vazhduan simulimi i Career, përzgjedhja e derës dhe vizatimi i dhomës. Pamjet e kësaj radhe janë para rregullimit të fundit të vitrinës. U provuan kthimi në rrugë, hyrja e dytë dhe GPS drejt Todi Shkurtit me 99 pika.

| Bar Aleanca · 390 × 844 | Masati · 390 × 844 | Njësia 2 · 360 × 800 |
| --- | --- | --- |
| ![Përshëndetje](inside-greet.png) | ![Masati](masati-greeting.png) | ![Hyrja](inside-unit2.png) |

Krahasim i veçantë i komponentit aktual të dhomës në Chromium me të njëjtat modele njerëzore. Këto pamje kontrollojnë gjeometrinë, teksturat, kornizimin dhe butonat. Butoni i itinerarit përdor destinacionin e klubit ekzistues. Janë fotografi të renderimit lokal, pa prova performance të telefonit.

| Njësia 2 · hyrja | Pas uljes së vitrinës | Kafene |
| --- | --- | --- |
| ![Byrektorja](bakery.png) | ![Kontakti me punonjësin](bakery2.png) | ![Kafene](cafe.png) |

| Farmaci | Veshje | Fruta | Sallon |
| --- | --- | --- | --- |
| ![Farmaci](pharmacy.png) | ![Veshje](apparel.png) | ![Fruta](produce.png) | ![Sallon](barber.png) |

## Matjet e izoluara

Krahasimi i shtresës dekorative ShopfrontDetails në Node 24 me të njëjtën hartë prej 34 084 ndërtesash dhe 99 544 segmentesh. U indeksuan faqet e përshtatshme dhe u ripërdorën matricat që nuk ndryshuan. Mediana e pesë përsëritjeve pas ngrohjes, me rend të alternuar. Përgatitja e 748 fasadave dha të njëjtat të dhëna. U krahasuan 240 përditësime çdo 250 ms për secilin skenar, përfshirë renditjen, dukshmërinë, matricat dhe kufijtë. Koordinatat e nisjes janë (−120, −50) në hartën e lojës. Për lëvizjen x rritet me 0,4 ose 3,75 metra për mostër dhe z ndryshon sipas −50 + 40 sin(0,035 i).

| Punë CPU | Baza | Kandidati |
| --- | ---: | ---: |
| Përgatitja e pozicioneve | 158,74 ms | 49,93 ms |
| Një përditësim pa lëvizje | 23,84 µs | 0,14 µs |
| Në këmbë | 28,08 µs | 11,50 µs |
| Në makinë | 71,97 µs | 38,50 µs |
| Në makinë, ekonomik | 23,06 µs | 13,52 µs |

Në gjashtë vizitat e komponentit WebGL u regjistruan 18–19 thirrje vizatimi dhe 19 325–38 473 trekëndësha duke përfshirë personazhin. Në dalje mbetën burimet e përbashkëta të modeleve njerëzore. Nuk u mat memoria fizike GPU. Shifrat e shtresës së fasadave nuk matin kohën e hapjes së aplikacionit ose FPS. Nuk u provua telefon fizik, Telegram, iOS apo vizatimi i plotë i jashtëm në lëvizje.

## Riprodhimi

Nga rrënja, me Node 24 dhe varësitë e instaluara.

```sh
node webapp/scripts/tirana/auditCareerStorefronts.mjs
node webapp/scripts/tirana/auditCareerStorefronts.mjs --rows > /tmp/tirana-rooms.json
node webapp/scripts/tirana/reviewCareerBusinesses.mjs > /tmp/Tirana27-bizneset.html
node --test --test-concurrency=1 test/tiranaRegionalDetails.test.mjs test/tiranaRegionalValidation.test.mjs test/tiranaArterialFrontages.test.mjs test/tiranaReviewedMyslymFronts.test.mjs
node --test --test-concurrency=1 test/tiranaCareerStorefrontAudit.test.mjs test/tirana-petro-nini-stairs.test.mjs test/tirana-petro-raised-landing.test.mjs test/tiranaPetroMarketRow.test.mjs test/tiranaPetroNiniFrontages.test.mjs test/tiranaPublicFoyers.test.mjs test/tiranaStreetCareer.integration.test.mjs test/tiranaStreetCareer.test.mjs
npm --prefix webapp run test:navigation -- BusinessVisit BusinessInterior BusinessDoorRuntime ShopfrontDetails BusinessAttendant PublicFoyerFittings retailStreet durresRetailStreetscape --maxWorkers=1 --minWorkers=1 --testTimeout=120000
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.neighbourhood.json
(cd webapp && node_modules/.bin/vitest run --environment jsdom --maxWorkers=1 --minWorkers=1 --testTimeout=120000 src/games/tirana-neighbourhood/{optionalStartupPair.material,BenchWalkFits.navigation,treeSoilMaterial.navigation}.test.ts)
```

## Krahasimi me Trustpilot · 29 dhjetor 2026

Kontrollova [kërkimin për Tiranën](https://www.trustpilot.com/search?query=Tirana) dhe faqet publike të kompanive. Në përmbajtjen që u hap nuk identifikova fotografi të brendshme që mund t'i lidhja me siguri me këto degë. Logoja, vlerësimi i kompanisë dhe fotografia e profilit nuk përcaktojnë planin e dyqanit. Asnjë foto apo koment i Trustpilot nuk është futur në lojë.

Tre regjistrime në listë kanë lidhje me profilin e kompanisë sipas emrit dhe domenit të faqes në arkivin OSM. Për të tjerat me emër ka kërkim manual. Lidhjet hapen vetëm nga lista e kontrollit.

| Regjistrimi | Profili i kompanisë | Çfarë të kontrollohet |
| --- | --- | --- |
| commercial-frontage/node/6841201390 | [Neptun](https://www.trustpilot.com/review/www.neptun.al) | Dega në Rrugën Luigj Gurakuqi dhe hyrja |
| way/1174006990 | [One](https://www.trustpilot.com/review/one.al) | Dega në Bulevardin Bajram Curri dhe ekspozimi i telefonave |
| node/10629990706 | [Tours Albania & Balkans](https://www.trustpilot.com/review/www.tours-albania.com) | Loja shënon Bulevardin Zogu i Parë. Adresa në të dhëna dhe kontakti i kompanisë përmendin Luigj Gurakuqin, me numra të ndryshëm. Pozicioni i lojës mbeti i pandryshuar. |

Kontrollova edhe [Vodafone Albania](https://www.trustpilot.com/review/www.vodafone.al), [Tirana International Airport](https://www.trustpilot.com/review/www.tirana-airport.com) dhe [Tirana Dental Hospital](https://www.trustpilot.com/review/www.tiranadentalhospital.com). Nuk munda të konfirmoj pamjet e një dege të veçantë. Këto kontrolle janë një kampion i vogël. Për të certifikuar një model duhen krahasuar adresa, hyrja, planimetria dhe mobilimi me pamje të datuara për atë degë.

Brenda 3 137 kandidatëve, 25 optika, 37 agjenci udhëtimi dhe 113 pika telefonie kanë variante të banakut, artikujve dhe dialogut. Këto janë interpretime origjinale sipas aktivitetit. Në secilën nga tri provat e komponentit të izoluar në Chromium u matën 19 thirrje vizatimi.

| Optikë · 26 805 trekëndësha | Agjenci · 19 953 | Telefoni · 20 869 |
| --- | --- | --- |
| ![Syze](clinic.png) | ![Glob dhe broshura](office.png) | ![Telefona](tech.png) |

## Kufijtë e verifikimit

Kaluan 67 teste Node, 23 teste Vitest për ambientet dhe fasadat, 6 teste të tjera për materialet dhe trotuaret dhe kontrollet TypeScript të Career dhe Neighbourhood. Fillimisht dështoi kontrolli i tipave të tri provave dhe testi i materialit të suvasë. U përcaktuan tipat e poligoneve e teksturave dhe përmasat reale të teksturës rezervë në provë (1024 × 512). Pas korrigjimit kaluan pa ndryshuar kriteret e pranimit të materialeve në lojë. Build-i i synuar me Vite për hyrjen BlackwaterNovember.jsx kaloi me 3 214 module. BusinessVisit ngarkohet sipas nevojës me 24,23 kB JavaScript dhe 1,72 kB CSS para kompresimit. Kufiri i diskut pengoi provën e build-it të gjithë aplikacionit. Për të riprodhuar provën e hyrjes së lojës, ekzekuto nga webapp me hapësirë të lirë në dosjen e përkohshme.

```sh
node --input-type=module <<'JS'
import { build } from 'vite'
import config from './vite.config.js'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
await build({
  ...config,
  configFile: false,
  plugins: config.plugins.filter(p => !['tonplaygram-copy-public-assets', 'tonplaygram-social-app'].includes(p.name)),
  build: {
    ...config.build,
    outDir: await mkdtemp(join(tmpdir(), 'career-route-')),
    rollupOptions: { preserveEntrySignatures: 'strict', input: {career: 'src/pages/Games/BlackwaterNovember.jsx'} }
  }
})
JS
```
