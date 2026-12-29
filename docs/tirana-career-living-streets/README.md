# Tirana 27 · Career

Nisja për provat lokale bëhet nga `/games/tiranastreets?mode=ai&activity=street-career`. Dega nis nga `51d60e1e8449`. Pamjet këtu janë prova të veçuara WebGL në Chromium me renderuesit dhe asetet e lojës. Ato nuk matin FPS në telefon.

## Lavazhet

![Dy vende larjeje dhe dy punëtorë në ambientin e Tirona](wide.webp)

![Shkumë dhe shpëlarje me presion](rinse.webp)

Afrohu në këmbë te Lavazh në Todi Shkurti (1490.66, 418.81 në hartën e lojës) ose te Tirona (6.26, −813.11). Hyr, ndiq të dy punëtorët gjatë një cikli dhe dil. Provo përsëri me lëvizjen e reduktuar. Janë 15 hyrje të emërtuara të katalogut dhe një hyrje e punuar veçmas në Todi. Interieri është interpretim i përbashkët për lojën. Nuk kemi verifikim fotografik të ambienteve të secilit biznes. Makina dhe njerëzit përdorin modelet lokale. Vizita nuk ofron ende shërbim larjeje për makinën personale.

## Parku Rinia

![I njëjti kënd pa dhe me gjurmë në bar](rinia.webp)

Prova e barit përdor hartat e lojës mbi një sipërfaqe të sheshtë. Në (−45, 310) në profilin normal, 755 tufa me 147 fije secila japin 110 985 trekëndësha në një thirrje vizatimi për fijet. Shtypja ndjek katër kontaktet e fundit. Fijet ngrihen brenda 0.6 sekondash. Rrezja afër kamerës është 6.8 m ose 4.1 m në profilin ekonomik. Larg mbetet tekstura e skanuar. Në 120 kuadro pa zhvendosje të mjaftueshme nuk u rindërtua shpërndarja e tufave.

Për trungun `node/4545056442` provo drejtimin nga (−49.2, 393.53) drejt (−45.2, 393.53). I njëjti objekt duhet të ndalojë ecjen dhe rrezen. Në botën lokale të provës numërohen 13 975 identifikues trungjesh. Nuk janë kontrolluar vizualisht të gjithë.

## Rruga dhe reagimi në qytet

- Përballë Shard Lounge (OSM `node/7864214122`) tetë kontejnerë përdorin numrin e raportuar nga lojtari. Vendosja është përshtatur në anë të segmenteve 24 dhe 25 të rrugës `676776821`. Në një rrugë të qetë, ec drejt faqes së një koshi të madh. Kontrollo që lëviz bashkë me pengesën, që trafiku frenon dhe që një polic i lirë pranë tij e kthen kur vendi lirohet. Zhvendosja kufizohet në 10 m për secilin nga tetë koshat aktivë të sesionit.
- Jashtë protestës provo dorëzimin dhe shoqërimin. Vetëm mjetet e disponueshme me ekuipazh mund të nisen për marrjen. Kur rruga bllokohet, kufijtë e pritjes mbrojnë komandat nga bllokimi. Brenda turmës ndjekja e jashtme ndalet pranë të paktën tre protestuesve aktivë përpara prangosjes. FNSH ka reagim të veçantë kur lojtari afrohet te vija.
- Zjarrfikësja përdor pikat e aksesit pranë katër objekteve në arkivin ekzistues OSM, `way/1110880022`, `way/1170404062`, `way/1267975894` dhe `node/12079266478`. Loja pret 4.5 sekonda para nisjes, përdor rrjetin rrugor dhe kërkon pamje të lirë për shuarjen. Një mjet trajton një incident njëherësh. Një rrugë e bllokuar ose një objekt larg korsisë mund ta pengojë shuarjen. Zjarri është efekt lokal mbi kontaktet e mbështetura. Ndërtesat nuk shkatërrohen fizikisht.

Të dhëna harte © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Pozicionet e objekteve dhe rrugët janë nga arkivi i projektit. Këto prova nuk verifikojnë gjendjen e sotme në terren.

## Matja e CPU-së

Në një proces Node me 1 791 NPC, pesë seri pas ngrohjes, 256 drejtime dy herë për seri dhe një rreze testimi 60 m, mediana e kohës së CPU-së për pjesën e personazheve në `traceShot` ra nga 1.218 ms në 0.055 ms. Rezultatet përputheshin në të 256 drejtimet. Një test i veçantë krahason 360 drejtime. Matja përjashton kostot e hartës, GPU-së dhe pjesës tjetër të kuadrit.

## Riprodhimi i kontrolleve

```bash
node --test --test-isolation=none test/tirana{CareerPolicePursuit,UnarmedCustody,PatrolCustody,CareerNeighbourhoodWatch,CityInfrastructure,CustodyRecovery,CareerStreetResponse,TodiMappedWaste,CareerTrees}.test.mjs test/tirana27-career-{kit.node,visibility.test,line.test}.mjs webapp/src/games/tiranastreets-november/shared/trafficDiversions.test.mjs
npm --prefix webapp run test:navigation -- FireEngine.navigation CareerGrass BusinessDoorRuntime BusinessInterior BusinessVisit BusinessAttendant --maxWorkers=1 --minWorkers=1 --no-file-parallelism --testTimeout=90000
webapp/node_modules/.bin/tsc --noEmit -p webapp/tsconfig.street-career.json
```
