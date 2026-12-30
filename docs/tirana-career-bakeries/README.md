# Tirana 27 · Furra dhe pastiçeri në Career

Në rrugën `/games/tiranastreets?mode=ai&activity=street-career`, afrohu në këmbë nga ana e trotuarit dhe zgjidh hyrjen e biznesit. Brenda, ec te banaku, provo ndërveprimin me shitësin, kthehu te hyrja dhe dil. Në rrugë, shenja e re **PASTIÇERI** përdor xhamin fiks dhe hapësirë të lirë në teksturën ekzistuese.

## Burimet dhe kufijtë

- [Luara në Myslym Shyri](https://www.openstreetmap.org/node/11987175338) · [13 shkurt 2026](https://panoramax.xyz/#pic=4c9ea809-ffaa-4f8e-97fd-2f7cce68feec). Germa të arta mbi sfond antracit, vija e verdhë dhe motivi i kallirit.
- [Mon Amour në Rrugën e Elbasanit](https://www.openstreetmap.org/node/4975622448) · [27 shkurt 2026](https://panoramax.xyz/#pic=d67f3f94-e0af-4cc0-b60d-2ff42ba7ec62). Shkrimi i bardhë i pjerrët dhe nëntitulli i fasadës së errët.
- Referencat dhe autorët dokumentohen në [katalogun e fasadave](../tirana-city-shopfronts.md). Harta © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Për dy degët përdoren ngjyrat e regjistruara në `observedShops.ts`. Nuk janë importuar fotografi. Identiteti i tabelës në brendësi kërkon përputhjen e ID-së, emrit dhe llojit të biznesit.
- Pozicioni i hyrjes vlerësohet nga harta. Mobilimi, produktet, ndriçimi dhe shenja në xham janë interpretime artistike. Referencat e fasadave nuk vërtetojnë inventarin ose planimetrinë e sotme të lokaleve.

## Prova në Career me prekje

Në Chromium 390 × 844 prova vendosi lojtarin në këmbë 1,5 m para hyrjes së Luara. Loja identifikoi hyrjen. Me **Hyr · Luara** u hap ndërfaqja e dyqanit. Me **Dil** simulimi vazhdoi në të njëjtat koordinata X/Z (-563,56555 / 304,36261) dhe butoni i hyrjes u shfaq sërish.

Për këtë provë u anashkalua vetëm vizatimi 3D i rrugës në kopjen lokale të testit. Simulimi, përzgjedhja e derës dhe renderimi i brendshëm mbetën aktivë. Prova e plotë me rrugën të vizatuar tejkaloi kohën e pritjes në SwiftShader. Në paketën e përkohshme të provës mungonte aseti opsional i qiellit. Hyrja te Mon Amour nga rruga dhe performanca në telefon fizik mbeten për verifikim.

<img src="luara-career.png" alt="Pamja e Luara në Career me komandat me prekje dhe butonin Dil" width="293">

## Pamjet

Kuadrot janë nga `BusinessInterior.draw()` me dyert e hartës, personazhet dhe materialet e lojës. Prova e izoluar në Chromium me SwiftShader përdor të njëjtën kamerë, orë dhe përmasa në të dy versionet. Baza është `80a671ce`. Nuk janë matje të FPS në telefon.

| Këndi | Para | Pas |
| --- | --- | --- |
| Luara | ![Luara para](before-luara-wide.png) | ![Luara pas](after-luara-wide.png) |
| Mon Amour | ![Mon Amour para](before-mon-wide.png) | ![Mon Amour pas](after-mon-wide.png) |
| Vitrina | ![Ëmbëlsirat para](before-mon-pastry.png) | ![Ëmbëlsirat pas](after-mon-pastry.png) |

![Detaj nga tekstura e xhamit](after-etching.png)

## Çfarë u mat

Nga `node webapp/scripts/tirana/auditCareerStorefronts.mjs --rows`, filtrimi sipas `room === 'bakery'` dhe pranisë së `doorXZ` jep 287 hyrje. 236 furra, 44 pastiçeri dhe 6 dyqane ëmbëlsirash marrin mobilimin sipas kategorisë. Byrektorja e personalizuar ruan modelin ekzistues. Kushtet e dukshmërisë, distanca dhe oraret vazhdojnë të zbatohen.

- Në provën pa canvas u ndërtuan dhe u liruan të 287 dhomat për ditën dhe natën. Për secilën u kontrolluan tri korridore drejt banakut. Për mobilimin statik u matën 16 836–22 560 trekëndësha dhe deri në 10 grupe vizatimi. Prova nuk përfshin ecjen në të gjitha rrugët.
- Për të dyja skenat u krahasuan 390 × 844, 360 × 800, salla ditën e natën, vitrina dhe afrimi te banaku. Në të dyja rastet shitësi hyri në zonën e ndërveprimit dhe lojtari u kthye në pikën fillestare.
- Në 6 kuadro të versionit të ri, krahasimi i pikselëve me dhe pa filtrimin e mobilimit dha 0 dallime. Në portret, te vitrina dhe gjatë afrimit numri i thirrjeve të vizatimit mbeti i njëjtë krahasuar me bazën. Brendësia përdor një hartë ndriçimi lokale shtesë prej 64 KiB që lirohet në dalje.
- Testi i veçuar i llogaritjes së dukshmërisë në Node 24.22.3 krahasoi algoritmin ekzistues dhe atë me blloqe prej 12 objektesh, me mobilim të njëjtë përpara ndryshimeve artistike. Mediana e 13 çifteve, me 8 ambiente dhe 720 pozicione kamere për ambient në secilin kalim, ra nga 56,35 në 31,54 µs për pamje. Matja përfshin vetëm këtë pjesë të punës së CPU-së.

| Skena me personazhe | Thirrje para → pas | Trekëndësha para → pas |
| --- | ---: | ---: |
| Luara, 390 × 844 | 19 → 19 | 23 543 → 24 363 |
| Mon Amour, 390 × 844 | 19 → 19 | 24 311 → 24 947 |
| Luara, 844 × 390 | 19 → 19 | 26 825 → 28 333 |
| Mon Amour, 844 × 390 | 19 → 19 | 27 529 → 29 117 |
| Luara, vitrina | 18 → 18 | 20 565 → 21 229 |
| Mon Amour, vitrina | 18 → 18 | 21 269 → 21 761 |

## Riprodhimi i kontrolleve

Nga rrënja e projektit me Node 24 dhe varësitë e instaluara, ekzekuto këto komanda.

```sh
node webapp/scripts/tirana/auditCareerStorefronts.mjs --rows > /tmp/doors.json
npm --prefix webapp run test:navigation -- BakeryFittings BusinessInterior BusinessVisit ShopVisibility ShopCustomer ShopFinish TradeRooms CafeLight CafeFittings BusinessAttendant LocalShop ShopLettering BusinessDoorRuntime
node --test test/tiranaShopWindows.test.mjs test/tiranaCareerStorefrontAudit.test.mjs
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```

Për provën e xhamit, testet përdorin Pastiçeri Reka dhe Dolce Arbi me dhe pa detajet e Career. Për krahasimin e brendshëm, pikat e hyrjes në koordinata lokale X/Z janë afërsisht (-563,26 / 305,83) për Luara dhe (495,06 / 497,28) për Mon Amour.
