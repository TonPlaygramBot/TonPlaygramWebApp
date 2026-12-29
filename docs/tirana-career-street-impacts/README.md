# Tirana 27 · Rrugët dhe bizneset

Hap `/games/tiranastreets?mode=ai&activity=street-career`. Pamjet më poshtë janë prova të veçuara të shtresave të lojës në Chromium me WebGL dhe SwiftShader. Nuk matin shpejtësinë e lojës në telefon.

## Në këmbë

| Ulliri City Center, ora 21 | Bar Foster, ora 22 |
| --- | --- |
| ![Tabela mbi vitrinë](central-check.webp) | ![Tabela pas mbylljes](foster-closed-check.webp) |

Shkronjat e ndriçuara marrin dritë sipas muzgut dhe orarit të lojës. Nuk kemi verifikuar orarin real të çdo dege. Kontrollo tabelat edhe ditën dhe pas mbylljes, në dy nivele cilësie. Dritat e shtuara nuk përdorin llambë dinamike për çdo dyqan.

| Bujtinë | Hostel |
| --- | --- |
| ![Pritja dhe regjistri](guest_house-entry.webp) | ![Dollapët e bagazheve](hostel-side.webp) |

Në 9 hostele dhe 7 bujtina të hartës provo hyrjen në këmbë dhe daljen. Shiko veprimin e recepsionistit te regjistri. Dy ambientet janë interpretime origjinale të llojit të biznesit. Rezervimet nuk janë aktivizuar.

Për 33 segmentet e reja, burimet dhe pasiguritë shih [kontrollin e rrethimeve](../tirana-yard-enclosures.md). © OpenStreetMap contributors. Kapakët prej gize ndjekin rregullin e mëparshëm të vendosjes artistike në rrugët e lojës. Nuk janë koordinata të matura të rrjetit të kanalizimeve. Një grup i përbashkët përmban deri në 10 ose 24 kapakë pranë lojtarit dhe hiqet nga pamja me sektorin e vet.

## Me makinë në Career

| Stoli në parkun e hartës 1524779368 | Pas goditjes |
| --- | --- |
| ![Stol i paprekur](upright-check.webp) | ![Stol i thyer](broken-check.webp) |

- Provo një prekje të lehtë dhe një goditje ballore te tabela STOP pranë (39, 36.45). Pas rrëzimit, ec përmes vendit të shtyllës. Dy mbështetëset e një tabele të vetme duhet të bien bashkë.
- Në (8.43, 182.28) provo semaforin. Te (46.54, 44.75) godit një segment kangjellash. Kontrollo që segmenti fqinj dhe parmakët mbrojtës të urave mbeten të paprekur.
- Kalo me një rrotë mbi bordurë. Kontrollo animacionin nga jashtë dhe pamjen e drejtuesit me dridhjet të çaktivizuara. Përplasja me mur duhet të ketë pasojë më të fortë se përplasja me tabelë.
- Rrëzimet ruhen vetëm për sesionin lokal. Deformimi vizual prek deri në gjashtë pjesë të dukshme të karrocerive me deri në 48 000 kulme secila. Pjesët jo të përshtatshme mbajnë pamjen bazë. Modelet e përbashkëta mbeten të paprekura.

## Riprova nga rrënja

```sh
node --test --test-isolation=none webapp/src/games/tiranastreets-november/street-career/{StreetImpacts,CrashSimulation.contact}.test.mjs
node --test test/tiranaCareerStorefrontAudit.test.mjs
npm --prefix webapp run test:navigation -- CareerSurfaces StreetImpactVisuals MappedParkLife StreetOptics ParkEquipment.material --maxWorkers=1 --minWorkers=1
npm --prefix webapp run test:navigation -- BusinessDoorRuntime BusinessInterior businessSignLighting retailNight PetroShopFittings --maxWorkers=1 --minWorkers=1
```

## Provat shtesë në Career

- [Bashkia në Sheshin Skënderbej](../tirana-civic-frontages.md) ka xhama të futur në kornizë, grila të pjerrëta dhe kangjella te dritaret e poshtme. Fotografia referuese është e 21 shtatorit 2018.
- [Serviset e makinave dhe motorëve](workshops.md) përfshijnë nëntë hyrje nga harta e lojës.
- Në provën e kontaktit me parakolpët të zhvendosur anash me 1,08 m, shenjat e të dy mjeteve ishin brenda 6 mm nga kontakti i llogaritur. Karroceria reagon sipas anës së goditjes. Rrotat mbeten te sipërfaqja edhe gjatë rikthimit. Provo me dridhjet të çaktivizuara dhe pas pauzës.

Për të përsëritur provat e kontaktit dhe të fasadës nga rrënja e projektit përdor

```sh
node --test webapp/src/games/tiranastreets-november/street-career/{CrashSimulation.contact,StreetImpacts}.test.mjs
npm --prefix webapp run test:navigation -- StreetImpactVisuals BoulevardFronts --maxWorkers=1 --minWorkers=1
```
