# Tirana 27 · Në servis

Në Career, hap `/games/tiranastreets?mode=ai&activity=street-career` dhe afrohu në këmbë nga ana e trotuarit, gjatë orarit të simuluar. Te vitrina duken rrotat. Hyr, ec deri te banaku dhe fol me mekanikun. Dora e majtë mban diskun e frenave, ndërsa e djathta lëviz çelësin rreth boshtit. Mekaniku bën një pushim dhe ngre kokën.

| Auto Servis Plus | Moto 24 |
| --- | --- |
| ![Pamja nga hyrja me raftet dhe banakun e punës](garage-entry.webp) | ![Kontakti i duarve me diskun dhe çelësin](garage-grip.webp) |

Pamjet vijnë nga renderuesi i brendshëm i lojës `BusinessInterior` në Chromium me SwiftShader. Për provën e izoluar zgjodhëm nga një model të ndryshëm të banorëve të qytetit. Loja e zgjedh mekanikun sipas hyrjes. Në kuadrin e hyrjes në 850 × 560, WebGL regjistroi 20 thirrje vizatimi dhe 27 235 trekëndësha për Auto Servis Plus, 19 thirrje dhe 26 087 trekëndësha për Moto 24. Pamjet nuk matin performancën në telefon.

Testi me dy modelet origjinale kontrollon 120 hapa në secilin. Devijimi i qendrës së pëllëmbës nga pika e kapjes duhet të qëndrojë nën 2 mm. Kjo mat kontaktin e skeletit. Nuk mat çdo pikë të lëkurës në gishta. Opsioni për lëvizje të reduktuar ndal animacionin.

## Mbulimi

Harta ekzistuese ka tetë autoservise me hyrje të përshtatshme dhe një servis motorësh. Prova me `StreetWorld` nisi 4 m përballë secilës derë. Në të nënta rastet personazhi arriti te zona e hyrjes. Kjo provë kontrollon përplasjet e hartës. Mbetet kalimi i plotë në pajisje fizike.

| Biznesi në hartë | Rruga e regjistruar |
| --- | --- |
| [Moto 24](https://www.openstreetmap.org/node/11966300892) | Rruga e Elbasanit |
| [Auto Servis Plus](https://www.openstreetmap.org/node/14006607470) | Nuk është shënuar |
| [Elektroauto Turi](https://www.openstreetmap.org/node/4540355390) | Rruga Ali Demi |
| [K & M](https://www.openstreetmap.org/node/12072422968) | Rruga Xhavit Shyqyri Demneri |
| [Servis Eni](https://www.openstreetmap.org/node/12207347044) | Rruga Fuat Toptani |
| [Kleo](https://www.openstreetmap.org/node/9124938929) | Rruga Ali Visha |
| [Dull Veshi - Elektroaut](https://www.openstreetmap.org/node/6977725830) | Rruga Besnik Sykja |
| [Edi](https://www.openstreetmap.org/node/7781949728) | Rruga e Barrikadave |
| [Unico's Garage](https://www.openstreetmap.org/node/11965088482) | Rruga Ullishtes |

© [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL 1.0. Ambientet dhe vendosja e dyerve janë interpretime për lojën. Nuk kemi verifikuar gjendjen aktuale të bizneseve, inventarin apo oraret reale. Veprimi i mekanikut është animacion. Nuk kryhen pagesa ose riparime të makinës së lojtarit.

## Riprova nga rrënja

```sh
node --test test/tiranaCareerStorefrontAudit.test.mjs
npm --prefix webapp run test:navigation -- BusinessDoorRuntime BusinessInterior BusinessAttendant BusinessVisit --maxWorkers=1 --minWorkers=1
```
