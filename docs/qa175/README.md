# Tirana 27 · Career dhe Revolucion

Hyrja në aplikacion është `/games/tiranastreets?mode=ai&activity=street-career`. Këto pamje vijnë nga prova të veçuara WebGL në Chromium me SwiftShader në Linux. U përdorën renderuesit, modelet dhe materialet e lojës. Skenat e provës kanë një plan të thjeshtë për tokën, pa qytetin e plotë dhe pa ndërfaqen e aplikacionit. Ngarkesa e matur këtu nuk parashikon FPS në telefon.

## Shtresa e protestës

Në `CareerMarchView` ngarkova modelet nga `webapp/public` me ngarkuesin e lojës. Përdora distriktin 1, 60 pjesëmarrës të konfiguruar dhe 12 hapa nga 1/60 s. Kamerën e vendosa te patrulla dhe pastaj përballë autobotit. Për pamjen e tretë vendosa një zonë prove Flaka me rreze 1,8 m në moshën 1,2 s, pranë turmës. Numrat janë për një kuadër të secilit kënd në këtë provë.

| Pamja 390 × 844 | Thirrje vizatimi | Trekëndësha |
| --- | ---: | ---: |
| [Patrulla me katër rrota](patrol.jpg) | 35 | 83 614 |
| [Autoboti dhe maska](line.jpg) | 72 | 349 012 |
| [Tymi dhe flaka te turma](street.jpg) | 125 | 564 587 |

## Efektet dhe personazhet

- [Prerja te asfalti në provën e parë](iteration1.jpg) dhe [korrigjimi me të njëjtën kamerë](fire.jpg) tregojnë dy iteracione të kandidatit në `createSurgeFX`. Pamja e parë përdor të njëjtin çast të simulimit si e dyta. [Ndriçimi i kontaktit](flare.jpg) dhe [tymi i fishekzjarrëve](nova.jpg) janë marrë pas 0,225 s.
- [Ergi, Arbëri dhe Noresti](front.jpg) dhe [xhupi me stemën e stilizuar](back.jpg) përdorin modelet ekzistuese. Grupi shfaqet kur zgjidhet vizita e Arbërit te fusha West dhe ka hapësirë për të gjithë. [Turi Media](media.jpg) mund të bashkohet në sekondat 44–62 të secilit cikël 70 sekondash, kur modeli dhe vendi janë të lirë. Përmasat e kërkuara janë synime për rigun. Fytyrat dhe stema janë interpretime artistike.
- Dy pamjet shtesë të Flakës janë kozmetike. Varianti ndërrohet me harxhimin e inventarit. Çakmaku ka animacion me kapak dhe numërimi 7 s nis te shkëndija. Lëshimi i butonit e hedh më herët. Në afat loja e lëshon një herë. Pauza anulon përgatitjen.
- Identifikimi vlen brenda ngjarjes për 12 s kur ka dëshmitar dhe fytyra është e zbuluar. Maskat dhe pajisjet përdorin inventarin e simulimit. Identifikimi nuk lidhet me identitetin e llogarisë.
- Për efektivët dhe mjetet, gjendja e tërheqjes mbahet në simulimin e distriktit gjatë seancës. Dronët kanë dy zëvendësime për ngjarje. Pas tërheqjes lëvizin grupe me deri në gjashtë vetë për secilën anë. Pozicionet me mburoja në destinacion janë paraqitje e grupit të zhvendosur.
- Kamera ndjek predhën në Career solo kur llogaritja e trajektores parashikon kontakt. Pamja speciale çaktivizohet me lëvizjen e reduktuar. Goditjet e bllokuara plotësisht dhe tymi nuk rritin numëruesit. Goditja e shtatë në trup ose e para në kokë shkakton rrëzim. Goditja e tretë direkte me kanaçe nis ecjen drejt ndihmës. Nëse rruga bllokohet, loja e kthen kontrollin pa regjistruar transport të rremë.

## Riprodhimi i provave

Nga rrënja me Bash dhe Node 24, pas instalimit të varësive të projektit, ekzekuto grupet më poshtë. Për provën në këtë kompjuter u zgjat kufiri i pritjes së Vitest dhe u përdor një punëtor për të shmangur ngarkesën e njëkohshme të hartës.

```bash
node --test --experimental-test-isolation=none \
  test/tirana27-career-{finite-rosters.test,flow.node,march.node,open-streets.node,vehicle-fire.test,smoke.test,officer-recovery.test,recognition.test,player-treatment.test}.mjs \
  test/tirana27-revolucion-{fnsh-run,support-kart,patrol-karts,support-line,arcade-physics,district-contest,officer-response,contact,fnsh-alert}.test.mjs \
  webapp/src/games/tiranastreets-november/{revolucion/{costumeFinish,rubberRound},street-career/{streetKitOnly,city/venueGuestPolicy},shared/trafficDiversions}.test.mjs
node --test --experimental-test-isolation=none test/tiranaCareer{Detour,Through}Traffic.test.mjs test/tiranaStoryReturnPreview.test.mjs
npm --prefix webapp run test:navigation -- CareerDistricts.navigation CareerMarchView.navigation supportKart.navigation cityKarts.navigation VenueMediaGroup.navigation surgeFX.navigation crowdWardrobe.navigation festivalIgnition.navigation officerRescue.navigation starMistView.navigation
(cd webapp && node node_modules/typescript/bin/tsc --noEmit -p tsconfig.street-career.json)
```

Mbeten prova e plotë përmes menusë në pajisje, tingulli dhe ndërveprimi me prekje në një ndeshje të gjatë. Të kontrollohen hyrja dhe dalja vullnetare, rikthimi te i njëjti distrikt, përdorimi i pajisjeve pas mjekimit dhe kalimi te Battle Royale.
